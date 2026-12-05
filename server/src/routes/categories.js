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
import { loadDevData, saveDevData } from '../utils/devJsonStore.js';

const router = Router();

// Persistent local JSON fallback when MongoDB is not connected yet
const devMemoryStore = loadDevData('categories.json', []);
const persistCategories = () => saveDevData('categories.json', devMemoryStore);

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function serializeCategory(doc, attachedProducts = [], totalProductCount = 0, subcategories = []) {
  return {
    id: String(doc._id || doc.id),
    name: doc.name,
    slug: doc.slug,
    order: doc.order ?? 0,
    parentId: doc.parentId ? String(doc.parentId) : null,
    visibleInNavbar: doc.visibleInNavbar !== false,
    visibleOnHome: doc.visibleOnHome !== false,
    linkedProducts: Array.isArray(doc.linkedProducts)
      ? doc.linkedProducts.map((lp) => ({
          productId: String(lp.productId),
          hidden: Boolean(lp.hidden),
        }))
      : [],
    productCount: totalProductCount,
    products: attachedProducts,
    subcategories,
  };
}

function summarizeProductForCategory(p) {
  const firstField = Array.isArray(p.fields) && p.fields.length > 0 ? p.fields[0] : null;
  return {
    id: String(p._id || p.id),
    categoryId: String(p.categoryId),
    title: firstField?.value || firstField?.label || 'Product',
    fields: Array.isArray(p.fields) ? p.fields : [],
    media: Array.isArray(p.media) ? p.media : [],
    showOnHome: p.showOnHome !== false,
    hidden: Boolean(p.hidden),
  };
}

// Public: fetch visible categories (for navbar and home page) with nested subcategories & public products
router.get('/', async (_req, res, next) => {
  try {
    const allCats = isDbConnected()
      ? await Category.find({}).sort({ order: 1, createdAt: 1 }).lean()
      : devMemoryStore;

    const allPublicProducts = await listAllProductsRaw({ includeHidden: false });
    const productById = new Map();
    const byCategory = new Map();
    for (const p of allPublicProducts) {
      const pid = String(p._id || p.id);
      const summary = summarizeProductForCategory(p);
      productById.set(pid, summary);
      const cid = String(p.categoryId);
      if (!byCategory.has(cid)) byCategory.set(cid, []);
      byCategory.get(cid).push(summary);
    }

    const getCategoryProductsWithLinks = (cat) => {
      const cid = String(cat._id || cat.id);
      const direct = byCategory.get(cid) || [];
      const seen = new Set(direct.map((p) => p.id));
      const linked = [];
      for (const lp of cat.linkedProducts || []) {
        if (lp.hidden) continue;
        const pid = String(lp.productId);
        if (seen.has(pid)) continue;
        const found = productById.get(pid);
        if (found) {
          seen.add(pid);
          linked.push({ ...found, isLinked: true });
        }
      }
      return [...direct, ...linked];
    };

    // Group ALL child categories by parentId (each keeps its own visibleInNavbar & visibleOnHome flags)
    const childrenMap = new Map();
    for (const cat of allCats) {
      if (cat.parentId) {
        const pid = String(cat.parentId);
        if (!childrenMap.has(pid)) childrenMap.set(pid, []);
        const prods = getCategoryProductsWithLinks(cat);
        childrenMap.get(pid).push(serializeCategory(cat, prods, prods.length, []));
      }
    }

    const serialized = allCats
      .filter((cat) => cat.visibleOnHome !== false || cat.visibleInNavbar !== false)
      .map((cat) => {
        const cid = String(cat._id || cat.id);
        const list = getCategoryProductsWithLinks(cat);
        const subs = childrenMap.get(cid) || [];
        return serializeCategory(cat, list, list.length, subs);
      });

    return res.status(200).json({ categories: serialized });
  } catch (err) {
    return next(err);
  }
});

// Admin-only: fetch ALL categories (including hidden ones & subcategories) with product counts
router.get('/admin', async (req, res, next) => {
  try {
    const user = await resolveSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });
    if (user.role !== 'admin') return res.status(403).json({ error: 'Admin privilege required.' });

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
      return serializeCategory(cat, [], counts.get(cid) || 0, []);
    });

    return res.status(200).json({ categories: serialized });
  } catch (err) {
    return next(err);
  }
});

// Admin: create a new category (warns on duplicate name, allows creating if allowDuplicate: true)
router.post('/', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const check = validateCategoryName(req.body?.name);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const baseSlug = toSlug(check.name);
    if (!baseSlug) {
      return res.status(400).json({ error: 'Category name must include letters or numbers.' });
    }

    const rawParentId =
      typeof req.body?.parentId === 'string' && req.body.parentId.trim()
        ? req.body.parentId.trim()
        : null;
    const visibleInNavbar =
      typeof req.body?.visibleInNavbar === 'boolean' ? req.body.visibleInNavbar : true;
    const visibleOnHome =
      typeof req.body?.visibleOnHome === 'boolean' ? req.body.visibleOnHome : true;
    const allowDuplicate = req.body?.allowDuplicate === true;

    const normalizedLower = check.name.toLowerCase();

    if (isDbConnected()) {
      const allDocs = await Category.find({}, { name: 1, slug: 1 }).lean();
      const duplicateExists = allDocs.some(
        (d) =>
          String(d.name || '').trim().toLowerCase() === normalizedLower ||
          d.slug === baseSlug
      );

      if (duplicateExists && !allowDuplicate) {
        return res.status(409).json({
          error: `A category named "${check.name}" already exists. Do you still want to create it?`,
          duplicateWarning: true,
        });
      }

      const existingSlugs = new Set(allDocs.map((d) => d.slug));
      let uniqueSlug = baseSlug;
      let suffix = 2;
      while (existingSlugs.has(uniqueSlug)) {
        uniqueSlug = `${baseSlug}-${suffix}`;
        suffix += 1;
      }

      const created = await Category.create({
        name: check.name,
        slug: uniqueSlug,
        order: allDocs.length,
        parentId: rawParentId,
        visibleInNavbar,
        visibleOnHome,
        products: [],
      });
      return res.status(201).json({ category: serializeCategory(created, [], 0, []) });
    }

    const duplicateExists = devMemoryStore.some(
      (c) =>
        String(c.name || '').trim().toLowerCase() === normalizedLower ||
        c.slug === baseSlug
    );
    if (duplicateExists && !allowDuplicate) {
      return res.status(409).json({
        error: `A category named "${check.name}" already exists. Do you still want to create it?`,
        duplicateWarning: true,
      });
    }

    const existingSlugs = new Set(devMemoryStore.map((c) => c.slug));
    let uniqueSlug = baseSlug;
    let suffix = 2;
    while (existingSlugs.has(uniqueSlug)) {
      uniqueSlug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }

    const created = {
      id: crypto.randomUUID(),
      name: check.name,
      slug: uniqueSlug,
      order: devMemoryStore.length,
      parentId: rawParentId,
      visibleInNavbar,
      visibleOnHome,
      products: [],
    };
    devMemoryStore.push(created);
    persistCategories();
    return res.status(201).json({ category: serializeCategory(created, [], 0, []) });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({
        error: 'A category with this name already exists.',
        duplicateWarning: true,
      });
    }
    return next(err);
  }
});

// Admin: edit category name, parentId, visibleInNavbar, and/or visibleOnHome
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

    if (typeof req.body?.visibleInNavbar === 'boolean') {
      updates.visibleInNavbar = req.body.visibleInNavbar;
    }

    if (typeof req.body?.visibleOnHome === 'boolean') {
      updates.visibleOnHome = req.body.visibleOnHome;
    }

    if (req.body?.parentId !== undefined) {
      const pid =
        typeof req.body.parentId === 'string' && req.body.parentId.trim()
          ? req.body.parentId.trim()
          : null;
      if (pid === id) {
        return res.status(400).json({ error: 'A category cannot be its own parent.' });
      }
      updates.parentId = pid;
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
      if (!updated) return res.status(404).json({ error: 'Category not found.' });
      const count = await countProductsByCategoryId(id);
      return res.status(200).json({ category: serializeCategory(updated, [], count, []) });
    }

    const target = devMemoryStore.find((c) => c.id === id);
    if (!target) return res.status(404).json({ error: 'Category not found.' });
    if (updates.slug && devMemoryStore.some((c) => c.slug === updates.slug && c.id !== id)) {
      return res.status(409).json({ error: 'Another category with this name already exists.' });
    }
    Object.assign(target, updates);
    persistCategories();
    const count = await countProductsByCategoryId(id);
    return res.status(200).json({ category: serializeCategory(target, [], count, []) });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'Another category with this name already exists.' });
    }
    return next(err);
  }
});

// Admin: manage linked products from matched/other categories (select & independently hide)
router.put('/:id/linked-products', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const rawList = Array.isArray(req.body?.linkedProducts) ? req.body.linkedProducts : null;
    if (!rawList) {
      return res.status(400).json({ error: 'linkedProducts must be an array.' });
    }
    if (rawList.length > 200) {
      return res.status(400).json({ error: 'Maximum 200 linked products per category.' });
    }

    const seen = new Set();
    const cleaned = [];
    for (const item of rawList) {
      const pid = typeof item?.productId === 'string' ? item.productId.trim() : '';
      if (!pid || seen.has(pid)) continue;
      seen.add(pid);
      cleaned.push({ productId: pid, hidden: Boolean(item?.hidden) });
    }

    if (isDbConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ error: 'Invalid category identifier.' });
      }
      const updated = await Category.findByIdAndUpdate(
        id,
        { $set: { linkedProducts: cleaned } },
        { new: true, runValidators: true }
      ).lean();
      if (!updated) return res.status(404).json({ error: 'Category not found.' });
      const count = await countProductsByCategoryId(id);
      return res.status(200).json({ category: serializeCategory(updated, [], count, []) });
    }

    const target = devMemoryStore.find((c) => c.id === id);
    if (!target) return res.status(404).json({ error: 'Category not found.' });
    target.linkedProducts = cleaned;
    persistCategories();
    const count = await countProductsByCategoryId(id);
    return res.status(200).json({ category: serializeCategory(target, [], count, []) });
  } catch (err) {
    return next(err);
  }
});

// Admin: delete category (requires ?confirm=true if products or subcategories exist inside it)
router.delete('/:id', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const confirmed = req.query.confirm === 'true';

    const existingProductCount = await countProductsByCategoryId(id);
    const subCount = isDbConnected()
      ? await Category.countDocuments({ parentId: id })
      : devMemoryStore.filter((c) => c.parentId === id).length;

    if ((existingProductCount > 0 || subCount > 0) && !confirmed) {
      return res.status(409).json({
        error: `This category contains ${existingProductCount} product(s) and ${subCount} subcategory(ies). Confirm deletion to remove them.`,
        requiresConfirm: true,
        productCount: existingProductCount,
        subcategoryCount: subCount,
      });
    }

    if (isDbConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ error: 'Invalid category identifier.' });
      }
      const deleted = await Category.findByIdAndDelete(id).lean();
      if (!deleted) return res.status(404).json({ error: 'Category not found.' });
      // Cascade delete direct subcategories and their products
      const subs = await Category.find({ parentId: id }).lean();
      let deletedProducts = await deleteProductsByCategoryId(id);
      for (const s of subs) {
        deletedProducts += await deleteProductsByCategoryId(String(s._id));
      }
      await Category.deleteMany({ parentId: id });
      return res.status(200).json({ deletedId: String(deleted._id), deletedProducts });
    }

    const idx = devMemoryStore.findIndex((c) => c.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Category not found.' });
    devMemoryStore.splice(idx, 1);
    let deletedProducts = await deleteProductsByCategoryId(id);
    for (let i = devMemoryStore.length - 1; i >= 0; i -= 1) {
      if (devMemoryStore[i].parentId === id) {
        const [sub] = devMemoryStore.splice(i, 1);
        deletedProducts += await deleteProductsByCategoryId(sub.id);
      }
    }
    persistCategories();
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
