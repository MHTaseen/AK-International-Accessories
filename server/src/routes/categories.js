import { Router } from 'express';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { Category } from '../models/Category.js';
import {
  requireAdmin,
  adminWriteLimiter,
  resolveSessionUser,
} from '../middleware/adminAuth.js';
import { validateCategoryName, toSlug } from '../utils/validators.js';
import {
  countProductsByCategoryId,
  deleteProductsByCategoryId,
  listAllProductsRaw,
} from '../services/productStore.js';

const router = Router();

// Development-only in-memory fallback when MongoDB is not connected yet
const devMemoryStore = [];

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function serializeCategory(doc, attachedProducts = [], totalProductCount = 0) {
  return {
    id: String(doc._id || doc.id),
    name: doc.name,
    slug: doc.slug,
    order: doc.order ?? 0,
    visibleOnHome: doc.visibleOnHome !== false,
    productCount: totalProductCount,
    products: attachedProducts,
  };
}

function summarizeProductForCategory(p) {
  const firstField = Array.isArray(p.fields) && p.fields.length > 0 ? p.fields[0] : null;
  return {
    id: String(p._id || p.id),
    title: firstField?.value || firstField?.label || 'Product',
    fields: Array.isArray(p.fields) ? p.fields : [],
    media: Array.isArray(p.media) ? p.media : [],
    showOnHome: p.showOnHome !== false,
    hidden: Boolean(p.hidden),
  };
}

// Public: fetch visible categories on Home page with their non-hidden products
router.get('/', async (_req, res, next) => {
  try {
    const categories = isDbConnected()
      ? await Category.find({ visibleOnHome: { $ne: false } })
          .sort({ order: 1, createdAt: 1 })
          .lean()
      : devMemoryStore.filter((c) => c.visibleOnHome !== false);

    const allPublicProducts = await listAllProductsRaw({ includeHidden: false });
    const byCategory = new Map();
    for (const p of allPublicProducts) {
      const cid = String(p.categoryId);
      if (!byCategory.has(cid)) byCategory.set(cid, []);
      byCategory.get(cid).push(summarizeProductForCategory(p));
    }

    const serialized = categories.map((cat) => {
      const cid = String(cat._id || cat.id);
      const list = byCategory.get(cid) || [];
      return serializeCategory(cat, list, list.length);
    });

    return res.status(200).json({ categories: serialized });
  } catch (err) {
    return next(err);
  }
});

// Admin-only: fetch ALL categories (including hidden ones) with accurate product counts
router.get('/admin', async (req, res, next) => {
  try {
    const user = await resolveSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }
    if (user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin privilege required.' });
    }

    const categories = isDbConnected()
      ? await Category.find({}).sort({ order: 1, createdAt: 1 }).lean()
      : devMemoryStore;

    const allProducts = await listAllProductsRaw({ includeHidden: true });
    const counts = new Map();
    for (const p of allProducts) {
      const cid = String(p.categoryId);
      counts.set(cid, (counts.get(cid) || 0) + 1);
    }

    const serialized = categories.map((cat) => {
      const cid = String(cat._id || cat.id);
      return serializeCategory(cat, [], counts.get(cid) || 0);
    });

    return res.status(200).json({ categories: serialized });
  } catch (err) {
    return next(err);
  }
});

// Admin: create a new category
router.post('/', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const check = validateCategoryName(req.body?.name);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const slug = toSlug(check.name);
    if (!slug) {
      return res.status(400).json({ error: 'Category name must include letters or numbers.' });
    }

    const visibleOnHome =
      typeof req.body?.visibleOnHome === 'boolean' ? req.body.visibleOnHome : true;

    if (isDbConnected()) {
      const existing = await Category.findOne({ slug }).lean();
      if (existing) {
        return res.status(409).json({ error: 'A category with this name already exists.' });
      }
      const count = await Category.countDocuments();
      const created = await Category.create({
        name: check.name,
        slug,
        order: count,
        visibleOnHome,
        products: [],
      });
      return res.status(201).json({ category: serializeCategory(created, [], 0) });
    }

    if (devMemoryStore.some((c) => c.slug === slug)) {
      return res.status(409).json({ error: 'A category with this name already exists.' });
    }
    const created = {
      id: crypto.randomUUID(),
      name: check.name,
      slug,
      order: devMemoryStore.length,
      visibleOnHome,
      products: [],
    };
    devMemoryStore.push(created);
    return res.status(201).json({ category: serializeCategory(created, [], 0) });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'A category with this name already exists.' });
    }
    return next(err);
  }
});

// Admin: edit a category's name and/or Home page visibility (show/hide)
router.put('/:id', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const updates = {};

    if (req.body?.name !== undefined) {
      const check = validateCategoryName(req.body.name);
      if (!check.valid) {
        return res.status(400).json({ error: check.error });
      }
      const slug = toSlug(check.name);
      if (!slug) {
        return res.status(400).json({ error: 'Category name must include letters or numbers.' });
      }
      updates.name = check.name;
      updates.slug = slug;
    }

    if (typeof req.body?.visibleOnHome === 'boolean') {
      updates.visibleOnHome = req.body.visibleOnHome;
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: 'No valid update fields provided.' });
    }

    if (isDbConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ error: 'Invalid category identifier.' });
      }
      if (updates.slug) {
        const conflict = await Category.findOne({ slug: updates.slug, _id: { $ne: id } }).lean();
        if (conflict) {
          return res.status(409).json({ error: 'Another category with this name already exists.' });
        }
      }
      const updated = await Category.findByIdAndUpdate(
        id,
        { $set: updates },
        { new: true, runValidators: true }
      ).lean();
      if (!updated) {
        return res.status(404).json({ error: 'Category not found.' });
      }
      const count = await countProductsByCategoryId(id);
      return res.status(200).json({ category: serializeCategory(updated, [], count) });
    }

    const target = devMemoryStore.find((c) => c.id === id);
    if (!target) {
      return res.status(404).json({ error: 'Category not found.' });
    }
    if (updates.slug && devMemoryStore.some((c) => c.slug === updates.slug && c.id !== id)) {
      return res.status(409).json({ error: 'Another category with this name already exists.' });
    }
    Object.assign(target, updates);
    const count = await countProductsByCategoryId(id);
    return res.status(200).json({ category: serializeCategory(target, [], count) });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'Another category with this name already exists.' });
    }
    return next(err);
  }
});

// Admin: delete a category (requires ?confirm=true if products exist inside it, and cascades delete)
router.delete('/:id', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const confirmed = req.query.confirm === 'true';

    const existingProductCount = await countProductsByCategoryId(id);
    if (existingProductCount > 0 && !confirmed) {
      return res.status(409).json({
        error: `This category contains ${existingProductCount} product(s). Confirm deletion to remove the category and its products.`,
        requiresConfirm: true,
        productCount: existingProductCount,
      });
    }

    if (isDbConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ error: 'Invalid category identifier.' });
      }
      const deleted = await Category.findByIdAndDelete(id).lean();
      if (!deleted) {
        return res.status(404).json({ error: 'Category not found.' });
      }
      const deletedProducts = await deleteProductsByCategoryId(id);
      return res.status(200).json({ deletedId: String(deleted._id), deletedProducts });
    }

    const idx = devMemoryStore.findIndex((c) => c.id === id);
    if (idx === -1) {
      return res.status(404).json({ error: 'Category not found.' });
    }
    devMemoryStore.splice(idx, 1);
    const deletedProducts = await deleteProductsByCategoryId(id);
    return res.status(200).json({ deletedId: id, deletedProducts });
  } catch (err) {
    return next(err);
  }
});

// Helper to fetch all categories (used by /api/products)
export async function getAllCategoriesRaw() {
  if (isDbConnected()) {
    return Category.find({}).sort({ order: 1, createdAt: 1 }).lean();
  }
  return devMemoryStore;
}

export default router;
