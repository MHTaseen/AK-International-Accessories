import { Router } from 'express';
import {
  requireAdmin,
  adminWriteLimiter,
  resolveSessionUser,
} from '../middleware/adminAuth.js';
import { getAllCategoriesRaw } from './categories.js';
import {
  createProductRecord,
  deleteProductRecord,
  listAllProductsRaw,
  serializeProduct,
  updateProductRecord,
} from '../services/productStore.js';

const router = Router();

const SAFE_UPLOAD_URL_REGEX = /^\/api\/uploads\/[a-f0-9-]{36}\.[a-z0-9]{1,8}$/;
const ALLOWED_MEDIA_KINDS = new Set(['image', 'video', 'pdf', 'file']);

function sanitizeText(raw, maxLen = 500) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function validateFields(rawFields) {
  if (!Array.isArray(rawFields)) {
    return { valid: false, error: 'Fields must be a list.' };
  }
  if (rawFields.length > 30) {
    return { valid: false, error: 'Maximum 30 custom fields per product.' };
  }

  const cleaned = [];
  for (const item of rawFields) {
    const label = sanitizeText(item?.label, 60);
    const value = sanitizeText(item?.value ?? '', 500);
    if (!label) {
      return { valid: false, error: 'Every added field must have a field name.' };
    }
    cleaned.push({ label, value });
  }
  return { valid: true, fields: cleaned };
}

function validateMedia(rawMedia) {
  if (rawMedia === undefined) return { valid: true, media: [] };
  if (!Array.isArray(rawMedia)) {
    return { valid: false, error: 'Media must be a list.' };
  }
  if (rawMedia.length > 20) {
    return { valid: false, error: 'Maximum 20 files per product.' };
  }

  const cleaned = [];
  for (const m of rawMedia) {
    const url = typeof m?.url === 'string' ? m.url.trim() : '';
    if (!SAFE_UPLOAD_URL_REGEX.test(url)) {
      return { valid: false, error: 'Invalid uploaded file reference.' };
    }
    const kind = ALLOWED_MEDIA_KINDS.has(m?.kind) ? m.kind : 'file';
    cleaned.push({
      url,
      originalName: sanitizeText(m?.originalName || 'file', 180) || 'file',
      mimeType: sanitizeText(m?.mimeType || 'application/octet-stream', 120),
      kind,
      size: Number.isFinite(Number(m?.size)) ? Math.max(0, Number(m.size)) : 0,
    });
  }
  return { valid: true, media: cleaned };
}

async function buildCategoryMap() {
  const categories = await getAllCategoriesRaw();
  const map = new Map();
  for (const c of categories) {
    map.set(String(c._id || c.id), c);
  }
  return map;
}

// Helper to combine direct products of a category + its linked products
async function listProductsWithCategoryLinks({ includeHidden, categoryId }) {
  const categoryMap = await buildCategoryMap();
  if (!categoryId) {
    const raw = await listAllProductsRaw({ includeHidden, categoryId: null });
    return raw.map((p) => serializeProduct(p, categoryMap));
  }

  const allRaw = await listAllProductsRaw({ includeHidden, categoryId: null });
  const rawById = new Map(allRaw.map((p) => [String(p._id || p.id), p]));

  const direct = allRaw
    .filter((p) => String(p.categoryId) === String(categoryId))
    .map((p) => ({
      ...serializeProduct(p, categoryMap),
      isLinked: false,
      linkedHidden: false,
    }));

  const seen = new Set(direct.map((p) => p.id));
  const targetCat = categoryMap.get(String(categoryId));
  const linked = [];

  for (const lp of targetCat?.linkedProducts || []) {
    if (!includeHidden && lp.hidden) continue;
    const pid = String(lp.productId);
    if (seen.has(pid)) continue;
    const found = rawById.get(pid);
    if (found) {
      seen.add(pid);
      linked.push({
        ...serializeProduct(found, categoryMap),
        isLinked: true,
        linkedHidden: Boolean(lp.hidden),
      });
    }
  }

  return [...direct, ...linked];
}

// Public: returns all non-hidden products across every category (or direct + visible linked for a categoryId)
router.get('/', async (req, res, next) => {
  try {
    const categoryId = req.query.categoryId ? String(req.query.categoryId) : null;
    const products = await listProductsWithCategoryLinks({
      includeHidden: false,
      categoryId,
    });
    return res.status(200).json({ products });
  } catch (err) {
    return next(err);
  }
});

// Admin-only: returns ALL products (including hidden & linked-hidden ones)
router.get('/admin', async (req, res, next) => {
  try {
    const user = await resolveSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });
    if (user.role !== 'admin') return res.status(403).json({ error: 'Admin privilege required.' });

    const categoryId = req.query.categoryId ? String(req.query.categoryId) : null;
    const products = await listProductsWithCategoryLinks({
      includeHidden: true,
      categoryId,
    });
    return res.status(200).json({ products });
  } catch (err) {
    return next(err);
  }
});

// Public / Admin: get a single product and other products in the same category
router.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const sessionUser = await resolveSessionUser(req);
    const isAdmin = sessionUser?.role === 'admin';

    const [categoryMap, allRaw] = await Promise.all([
      buildCategoryMap(),
      listAllProductsRaw({ includeHidden: isAdmin }),
    ]);

    const target = allRaw.find((p) => String(p._id || p.id) === id);
    if (!target) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    const related = allRaw
      .filter(
        (p) =>
          String(p.categoryId) === String(target.categoryId) &&
          String(p._id || p.id) !== id
      )
      .map((p) => serializeProduct(p, categoryMap));

    return res.status(200).json({
      product: serializeProduct(target, categoryMap),
      relatedProducts: related,
    });
  } catch (err) {
    return next(err);
  }
});

// Admin-only: create a product (must belong to a valid category; dynamic custom fields + media)
router.post('/', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const categoryId = typeof req.body?.categoryId === 'string' ? req.body.categoryId.trim() : '';
    if (!categoryId) {
      return res.status(400).json({ error: 'Please select or create a category first.' });
    }

    const categoryMap = await buildCategoryMap();
    if (!categoryMap.has(categoryId)) {
      return res.status(400).json({ error: 'Selected category does not exist.' });
    }

    const fieldsCheck = validateFields(req.body?.fields || []);
    if (!fieldsCheck.valid) {
      return res.status(400).json({ error: fieldsCheck.error });
    }

    const mediaCheck = validateMedia(req.body?.media || []);
    if (!mediaCheck.valid) {
      return res.status(400).json({ error: mediaCheck.error });
    }

    if (fieldsCheck.fields.length === 0 && mediaCheck.media.length === 0) {
      return res.status(400).json({
        error: 'Add at least one custom field or upload at least one file for this product.',
      });
    }

    const showOnHome =
      typeof req.body?.showOnHome === 'boolean' ? req.body.showOnHome : true;
    const hidden =
      typeof req.body?.hidden === 'boolean' ? req.body.hidden : false;

    const created = await createProductRecord({
      categoryId,
      fields: fieldsCheck.fields,
      media: mediaCheck.media,
      showOnHome,
      hidden,
    });

    return res.status(201).json({ product: serializeProduct(created, categoryMap) });
  } catch (err) {
    return next(err);
  }
});

// Admin-only: edit any product details (category, custom fields, media, showOnHome, hidden)
router.put('/:id', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const categoryMap = await buildCategoryMap();
    const updates = {};

    if (req.body?.categoryId !== undefined) {
      const categoryId = typeof req.body.categoryId === 'string' ? req.body.categoryId.trim() : '';
      if (!categoryId || !categoryMap.has(categoryId)) {
        return res.status(400).json({ error: 'Selected category does not exist.' });
      }
      updates.categoryId = categoryId;
    }

    if (req.body?.fields !== undefined) {
      const fieldsCheck = validateFields(req.body.fields);
      if (!fieldsCheck.valid) {
        return res.status(400).json({ error: fieldsCheck.error });
      }
      updates.fields = fieldsCheck.fields;
    }

    if (req.body?.media !== undefined) {
      const mediaCheck = validateMedia(req.body.media);
      if (!mediaCheck.valid) {
        return res.status(400).json({ error: mediaCheck.error });
      }
      updates.media = mediaCheck.media;
    }

    if (typeof req.body?.showOnHome === 'boolean') {
      updates.showOnHome = req.body.showOnHome;
    }

    if (typeof req.body?.hidden === 'boolean') {
      updates.hidden = req.body.hidden;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid update fields provided.' });
    }

    const updated = await updateProductRecord(id, updates);
    if (!updated) {
      return res.status(404).json({ error: 'Product not found.' });
    }

    return res.status(200).json({ product: serializeProduct(updated, categoryMap) });
  } catch (err) {
    return next(err);
  }
});

// Admin-only: delete a product and its uploaded media
router.delete('/:id', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const deleted = await deleteProductRecord(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Product not found.' });
    }
    return res.status(200).json({ deletedId: String(deleted._id || deleted.id) });
  } catch (err) {
    return next(err);
  }
});

export default router;
