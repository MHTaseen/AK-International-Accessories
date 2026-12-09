import { Router } from 'express';
import mongoose from 'mongoose';
import { FooterSection, ALLOWED_FOOTER_KEYS } from '../models/FooterSection.js';
import { requireAdmin, adminWriteLimiter } from '../middleware/adminAuth.js';
import { loadDevData, saveDevData } from '../utils/devJsonStore.js';

const router = Router();

const DEFAULT_FOOTER_SECTIONS = [
  {
    key: 'contact',
    order: 0,
    title: 'Contact',
    items: [
      'Phone: 01600332120',
      'Email: aajmhtaseen@gmail.com',
      'Hours: Sat – Thu, 10:00 AM – 9:00 PM',
    ],
  },
  {
    key: 'location',
    order: 1,
    title: 'Location',
    items: [
      'AK international, 4th Floor',
      'Sattar Khan Complex, Cumilla 3500',
      'Bangladesh',
      'Nationwide Express Delivery',
    ],
  },
  {
    key: 'quick-links',
    order: 2,
    title: 'Quick Links',
    items: [
      'Home',
      'All Products',
      'New Arrivals',
      'Featured Accessories',
    ],
  },
  {
    key: 'customer-service',
    order: 3,
    title: 'Customer Service',
    items: [
      'Order Tracking',
      '7 Days Easy Return',
      'Warranty & Replacement',
      '24/7 Dedicated Support',
    ],
  },
  {
    key: 'privacy-policy',
    order: 4,
    title: 'Privacy & Policy',
    items: [
      'Privacy Policy',
      'Terms & Conditions',
      'Refund & Exchange Policy',
      '100% Secure Payment Guarantee',
    ],
  },
];

// Persistent local JSON fallback when MongoDB is not connected
const devMemorySections = loadDevData('footer.json', DEFAULT_FOOTER_SECTIONS);

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function sanitizeText(raw, maxLen = 160) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function serializeSection(doc) {
  return {
    key: doc.key,
    order: doc.order ?? 0,
    title: doc.title,
    items: Array.isArray(doc.items) ? doc.items : [],
  };
}

async function ensureDefaultDbSections() {
  const count = await FooterSection.countDocuments();
  if (count === 0) {
    await FooterSection.insertMany(DEFAULT_FOOTER_SECTIONS, { ordered: false }).catch(() => {});
  }
}

// Public: fetch the 5 footer sections
router.get('/', async (_req, res, next) => {
  try {
    if (isDbConnected()) {
      await ensureDefaultDbSections();
      const sections = await FooterSection.find({}).sort({ order: 1 }).lean();
      return res.status(200).json({ sections: sections.map(serializeSection) });
    }
    return res.status(200).json({ sections: devMemorySections.map(serializeSection) });
  } catch (err) {
    return next(err);
  }
});

// Admin-only: edit any footer section's title and items
router.put('/:key', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const key = String(req.params.key || '').trim();
    if (!ALLOWED_FOOTER_KEYS.includes(key)) {
      return res.status(400).json({ error: 'Invalid footer section key.' });
    }

    const title = sanitizeText(req.body?.title, 50);
    if (!title) {
      return res.status(400).json({ error: 'Section heading is required.' });
    }

    if (!Array.isArray(req.body?.items)) {
      return res.status(400).json({ error: 'Items must be a list of lines.' });
    }
    if (req.body.items.length > 15) {
      return res.status(400).json({ error: 'Maximum 15 lines per footer section.' });
    }

    const items = req.body.items
      .map((line) => sanitizeText(line, 160))
      .filter(Boolean);

    const order = ALLOWED_FOOTER_KEYS.indexOf(key);

    if (isDbConnected()) {
      const updated = await FooterSection.findOneAndUpdate(
        { key },
        { $set: { title, items, order } },
        { new: true, upsert: true, runValidators: true }
      ).lean();
      return res.status(200).json({ section: serializeSection(updated) });
    }

    const idx = devMemorySections.findIndex((s) => s.key === key);
    const updated = { key, order, title, items };
    if (idx === -1) {
      devMemorySections.push(updated);
    } else {
      devMemorySections[idx] = updated;
    }
    saveDevData('footer.json', devMemorySections);
    return res.status(200).json({ section: serializeSection(updated) });
  } catch (err) {
    return next(err);
  }
});

export default router;
