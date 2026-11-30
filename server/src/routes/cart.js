import { Router } from 'express';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import rateLimit from 'express-rate-limit';
import { CartEvent } from '../models/CartEvent.js';
import {
  requireAdmin,
  requireCsrfHeader,
  resolveSessionUser,
  adminWriteLimiter,
} from '../middleware/adminAuth.js';
import { loadDevData, saveDevData } from '../utils/devJsonStore.js';

const router = Router();

const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many cart actions. Please try again shortly.' },
});

const devMemoryEvents = loadDevData('cartEvents.json', []);
const persistEvents = () => saveDevData('cartEvents.json', devMemoryEvents);

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function sanitizeText(raw, maxLen = 150) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function serializeEvent(doc) {
  return {
    id: String(doc._id || doc.id),
    productId: doc.productId,
    productTitle: doc.productTitle,
    categoryName: doc.categoryName || '',
    userId: doc.userId || null,
    customerName: doc.customerName,
    customerEmail: doc.customerEmail || '',
    customerPhone: doc.customerPhone,
    customerAddress: doc.customerAddress || '',
    status: doc.status === 'contacted' ? 'contacted' : 'new',
    createdAt: doc.createdAt || new Date().toISOString(),
  };
}

// Public / Authenticated client: track when a user adds/books a product in Cart
router.post('/track', trackLimiter, requireCsrfHeader, async (req, res, next) => {
  try {
    const sessionUser = await resolveSessionUser(req);

    const productId = sanitizeText(req.body?.productId, 80);
    const productTitle = sanitizeText(req.body?.productTitle, 140) || 'Product';
    const categoryName = sanitizeText(req.body?.categoryName || '', 80);

    const customerName = sanitizeText(
      sessionUser?.name || req.body?.customerName || '',
      80
    );
    const customerEmail = sanitizeText(
      sessionUser?.email || req.body?.customerEmail || '',
      120
    );
    const customerPhone = sanitizeText(
      sessionUser?.phone || req.body?.customerPhone || '',
      25
    );
    const customerAddress = sanitizeText(
      sessionUser?.address || req.body?.customerAddress || '',
      250
    );

    if (!productId) {
      return res.status(400).json({ error: 'Product ID is required.' });
    }
    if (customerName.length < 2) {
      return res.status(400).json({ error: 'Please provide your name.' });
    }
    if (!/^[0-9+\-\s()]{7,20}$/.test(customerPhone)) {
      return res.status(400).json({ error: 'Please provide a valid phone/WhatsApp number.' });
    }

    const record = {
      productId,
      productTitle,
      categoryName,
      userId: sessionUser ? String(sessionUser._id || sessionUser.id) : null,
      customerName,
      customerEmail,
      customerPhone,
      customerAddress,
      status: 'new',
    };

    if (isDbConnected()) {
      const created = await CartEvent.create(record);
      return res.status(201).json({ event: serializeEvent(created) });
    }

    const created = {
      id: crypto.randomUUID(),
      ...record,
      createdAt: new Date().toISOString(),
    };
    devMemoryEvents.unshift(created);
    persistEvents();
    return res.status(201).json({ event: serializeEvent(created) });
  } catch (err) {
    return next(err);
  }
});

// Admin-only: view all cart/booking tracker events
router.get('/tracker', async (req, res, next) => {
  try {
    const user = await resolveSessionUser(req);
    if (!user) return res.status(401).json({ error: 'Authentication required.' });
    if (user.role !== 'admin') return res.status(403).json({ error: 'Admin privilege required.' });

    if (isDbConnected()) {
      const docs = await CartEvent.find({}).sort({ createdAt: -1 }).limit(200).lean();
      return res.status(200).json({ events: docs.map(serializeEvent) });
    }
    return res.status(200).json({ events: devMemoryEvents.map(serializeEvent) });
  } catch (err) {
    return next(err);
  }
});

// Admin-only: mark tracker item as contacted or new
router.patch('/tracker/:id', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    const status = req.body?.status === 'contacted' ? 'contacted' : 'new';

    if (isDbConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ error: 'Invalid event ID.' });
      }
      const updated = await CartEvent.findByIdAndUpdate(
        id,
        { $set: { status } },
        { new: true }
      ).lean();
      if (!updated) return res.status(404).json({ error: 'Tracker entry not found.' });
      return res.status(200).json({ event: serializeEvent(updated) });
    }

    const target = devMemoryEvents.find((e) => e.id === id);
    if (!target) return res.status(404).json({ error: 'Tracker entry not found.' });
    target.status = status;
    persistEvents();
    return res.status(200).json({ event: serializeEvent(target) });
  } catch (err) {
    return next(err);
  }
});

// Admin-only: delete tracker entry
router.delete('/tracker/:id', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const { id } = req.params;
    if (isDbConnected()) {
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return res.status(400).json({ error: 'Invalid event ID.' });
      }
      const deleted = await CartEvent.findByIdAndDelete(id).lean();
      if (!deleted) return res.status(404).json({ error: 'Tracker entry not found.' });
      return res.status(200).json({ deletedId: id });
    }

    const idx = devMemoryEvents.findIndex((e) => e.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Tracker entry not found.' });
    devMemoryEvents.splice(idx, 1);
    persistEvents();
    return res.status(200).json({ deletedId: id });
  } catch (err) {
    return next(err);
  }
});

export default router;
