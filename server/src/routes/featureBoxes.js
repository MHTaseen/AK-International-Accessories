import express, { Router } from 'express';
import mongoose from 'mongoose';
import { FeatureBox, ALLOWED_FEATURE_ICONS } from '../models/FeatureBox.js';
import { requireAdmin, adminWriteLimiter } from '../middleware/adminAuth.js';
import { noSqlSanitizer } from '../middleware/security.js';
import { loadDevData, saveDevData } from '../utils/devJsonStore.js';

const router = Router();

const MAX_ICON_BYTES = 150 * 1024; // 150 KB decoded binary limit
const DATA_URL_REGEX = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/;

const DEFAULT_FEATURE_BOXES = [
  {
    slot: 0,
    icon: 'truck',
    customIcon: '',
    title: 'Fast Delivery',
    subtitle: 'INSIDE DHAKA ৳80 • OUTSIDE ৳120',
  },
  {
    slot: 1,
    icon: 'shield',
    customIcon: '',
    title: 'Secure Payment',
    subtitle: '100% SECURE TRANSACTION',
  },
  {
    slot: 2,
    icon: 'return',
    customIcon: '',
    title: '7 Days Return',
    subtitle: 'EASY RETURN POLICY',
  },
  {
    slot: 3,
    icon: 'headset',
    customIcon: '',
    title: '24/7 Support',
    subtitle: 'DEDICATED ASSISTANCE',
  },
];

// Persistent local JSON fallback when MongoDB is not connected
const devMemoryBoxes = loadDevData('featureBoxes.json', DEFAULT_FEATURE_BOXES);

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function sanitizeText(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Validates that an uploaded device icon is a genuine PNG, JPEG, or WebP raster image
 * via both MIME allowlist and binary magic-byte inspection (blocks SVG/HTML/script spoofing).
 */
function validateCustomIconDataUrl(raw) {
  if (!raw) return { valid: true, value: '' };
  if (typeof raw !== 'string') {
    return { valid: false, error: 'Invalid icon image format.' };
  }

  const trimmed = raw.trim();
  const match = DATA_URL_REGEX.exec(trimmed);
  if (!match) {
    return {
      valid: false,
      error: 'Only PNG, JPEG, or WebP image icons are allowed.',
    };
  }

  const mimeSubtype = match[1];
  const base64Body = match[2];
  const buf = Buffer.from(base64Body, 'base64');

  if (buf.length === 0 || buf.length > MAX_ICON_BYTES) {
    return {
      valid: false,
      error: 'Icon image must be smaller than 150 KB.',
    };
  }

  // Verify binary magic bytes
  const isPng =
    buf.length >= 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a;

  const isJpeg =
    buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;

  const isWebp =
    buf.length >= 12 &&
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP';

  if (
    (mimeSubtype === 'png' && !isPng) ||
    (mimeSubtype === 'jpeg' && !isJpeg) ||
    (mimeSubtype === 'webp' && !isWebp)
  ) {
    return {
      valid: false,
      error: 'Uploaded file signature does not match a valid image.',
    };
  }

  return { valid: true, value: trimmed };
}

function serializeBox(doc) {
  return {
    slot: doc.slot,
    icon: doc.icon,
    customIcon: doc.customIcon || '',
    title: doc.title,
    subtitle: doc.subtitle || '',
  };
}

async function ensureDefaultDbBoxes() {
  const count = await FeatureBox.countDocuments();
  if (count === 0) {
    await FeatureBox.insertMany(DEFAULT_FEATURE_BOXES, { ordered: false }).catch(() => {});
  }
}

// Public: fetch the 4 feature boxes
router.get('/', async (_req, res, next) => {
  try {
    if (isDbConnected()) {
      await ensureDefaultDbBoxes();
      const boxes = await FeatureBox.find({}).sort({ slot: 1 }).lean();
      return res.status(200).json({ boxes: boxes.map(serializeBox) });
    }
    return res.status(200).json({ boxes: devMemoryBoxes.map(serializeBox) });
  } catch (err) {
    return next(err);
  }
});

// Route-specific body limit (256kb) solely for admin icon uploads on this endpoint
const featureBoxJsonParser = express.json({ limit: '256kb' });

// Admin: edit a specific feature box's title, subtitle, built-in icon, or device-uploaded icon
router.put(
  '/:slot',
  adminWriteLimiter,
  requireAdmin,
  featureBoxJsonParser,
  noSqlSanitizer,
  async (req, res, next) => {
    try {
      const slot = Number(req.params.slot);
      if (!Number.isInteger(slot) || slot < 0 || slot > 3) {
        return res.status(400).json({ error: 'Invalid box slot (must be 0 to 3).' });
      }

      const title = sanitizeText(req.body?.title);
      const subtitle = sanitizeText(req.body?.subtitle ?? '');
      const icon = typeof req.body?.icon === 'string' ? req.body.icon.trim() : '';

      if (title.length < 1 || title.length > 40) {
        return res.status(400).json({ error: 'Title must be between 1 and 40 characters.' });
      }
      if (subtitle.length > 80) {
        return res.status(400).json({ error: 'Subtitle must be at most 80 characters.' });
      }
      if (!ALLOWED_FEATURE_ICONS.includes(icon)) {
        return res.status(400).json({ error: 'Selected icon is not allowed.' });
      }

      const iconCheck = validateCustomIconDataUrl(req.body?.customIcon || '');
      if (!iconCheck.valid) {
        return res.status(400).json({ error: iconCheck.error });
      }
      const customIcon = iconCheck.value;

      if (isDbConnected()) {
        const updated = await FeatureBox.findOneAndUpdate(
          { slot },
          { $set: { title, subtitle, icon, customIcon } },
          { new: true, upsert: true, runValidators: true }
        ).lean();
        return res.status(200).json({ box: serializeBox(updated) });
      }

      devMemoryBoxes[slot] = { slot, title, subtitle, icon, customIcon };
      saveDevData('featureBoxes.json', devMemoryBoxes);
      return res.status(200).json({ box: serializeBox(devMemoryBoxes[slot]) });
    } catch (err) {
      return next(err);
    }
  }
);

export default router;
