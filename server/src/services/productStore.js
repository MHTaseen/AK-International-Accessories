import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { Product } from '../models/Product.js';
import { deleteUploadedFileByUrl } from '../routes/uploads.js';
import { loadDevData, saveDevData } from '../utils/devJsonStore.js';

// Persistent local JSON fallback when MongoDB is not connected
const devMemoryProducts = loadDevData('products.json', []);
const persistProducts = () => saveDevData('products.json', devMemoryProducts);

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export function serializeProduct(doc, categoryMap = new Map()) {
  const id = String(doc._id || doc.id);
  const categoryId = String(doc.categoryId);
  const category = categoryMap.get(categoryId);
  const fields = Array.isArray(doc.fields)
    ? doc.fields.map((f) => ({ label: f.label, value: f.value ?? '' }))
    : [];
  const media = Array.isArray(doc.media)
    ? doc.media.map((m) => ({
        url: m.url,
        originalName: m.originalName,
        mimeType: m.mimeType,
        kind: m.kind,
        size: m.size ?? 0,
      }))
    : [];

  return {
    id,
    categoryId,
    categoryName: category?.name || '',
    fields,
    media,
    showOnHome: doc.showOnHome !== false,
    hidden: Boolean(doc.hidden),
    createdAt: doc.createdAt || new Date().toISOString(),
  };
}

export async function listAllProductsRaw({ includeHidden = true, categoryId = null } = {}) {
  if (isDbConnected()) {
    const filter = {};
    if (!includeHidden) filter.hidden = false;
    if (categoryId) filter.categoryId = String(categoryId);
    return Product.find(filter).sort({ createdAt: -1 }).lean();
  }

  return devMemoryProducts
    .filter((p) => {
      if (!includeHidden && p.hidden) return false;
      if (categoryId && p.categoryId !== String(categoryId)) return false;
      return true;
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function countProductsByCategoryId(categoryId) {
  const cid = String(categoryId);
  if (isDbConnected()) {
    return Product.countDocuments({ categoryId: cid });
  }
  return devMemoryProducts.filter((p) => p.categoryId === cid).length;
}

export async function createProductRecord({ categoryId, fields, media, showOnHome, hidden }) {
  if (isDbConnected()) {
    const created = await Product.create({
      categoryId: String(categoryId),
      fields,
      media,
      showOnHome,
      hidden,
    });
    return created.toObject();
  }

  const created = {
    id: crypto.randomUUID(),
    categoryId: String(categoryId),
    fields,
    media,
    showOnHome,
    hidden,
    createdAt: new Date().toISOString(),
  };
  devMemoryProducts.unshift(created);
  persistProducts();
  return created;
}

export async function updateProductRecord(id, updates) {
  if (isDbConnected()) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return Product.findByIdAndUpdate(
      id,
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();
  }

  const target = devMemoryProducts.find((p) => p.id === id);
  if (!target) return null;
  Object.assign(target, updates);
  persistProducts();
  return target;
}

export async function deleteProductRecord(id) {
  if (isDbConnected()) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    const deleted = await Product.findByIdAndDelete(id).lean();
    if (deleted?.media) {
      for (const m of deleted.media) deleteUploadedFileByUrl(m.url);
    }
    return deleted;
  }

  const idx = devMemoryProducts.findIndex((p) => p.id === id);
  if (idx === -1) return null;
  const [removed] = devMemoryProducts.splice(idx, 1);
  persistProducts();
  if (removed?.media) {
    for (const m of removed.media) deleteUploadedFileByUrl(m.url);
  }
  return removed;
}

export async function deleteProductsByCategoryId(categoryId) {
  const cid = String(categoryId);
  if (isDbConnected()) {
    const docs = await Product.find({ categoryId: cid }).lean();
    for (const doc of docs) {
      if (doc.media) {
        for (const m of doc.media) deleteUploadedFileByUrl(m.url);
      }
    }
    await Product.deleteMany({ categoryId: cid });
    return docs.length;
  }

  let removedCount = 0;
  for (let i = devMemoryProducts.length - 1; i >= 0; i -= 1) {
    if (devMemoryProducts[i].categoryId === cid) {
      const [removed] = devMemoryProducts.splice(i, 1);
      if (removed?.media) {
        for (const m of removed.media) deleteUploadedFileByUrl(m.url);
      }
      removedCount += 1;
    }
  }
  if (removedCount > 0) persistProducts();
  return removedCount;
}
