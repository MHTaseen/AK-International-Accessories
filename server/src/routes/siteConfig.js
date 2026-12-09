import { Router } from 'express';
import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { SiteConfig, DEFAULT_SECTION_ORDER } from '../models/SiteConfig.js';
import { requireAdmin, adminWriteLimiter } from '../middleware/adminAuth.js';
import { loadDevData, saveDevData } from '../utils/devJsonStore.js';

const router = Router();

const SAFE_UPLOAD_URL_REGEX = /^\/api\/uploads\/[a-f0-9-]{36}\.[a-z0-9]{1,8}$/;
const VALID_SECTIONS = new Set(DEFAULT_SECTION_ORDER);

const DEFAULT_DEV_CONFIG = {
  homeSectionOrder: [...DEFAULT_SECTION_ORDER],
  imageTrain: [],
  showcaseSlots: [
    { slot: 0, slides: [], imageUrl: '', title: '', productId: '', categoryId: '' },
    { slot: 1, slides: [], imageUrl: '', title: '', productId: '', categoryId: '' },
    { slot: 2, slides: [], imageUrl: '', title: '', productId: '', categoryId: '' },
  ],
  mapLocation: 'AK international, 4th Floor, Sattar Khan Complex, Cumilla 3500',
  whatsappNumber: '',
};

let devSiteConfig = loadDevData('siteConfig.json', DEFAULT_DEV_CONFIG);

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

function sanitizeText(raw, maxLen = 120) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

async function getOrCreateConfig() {
  if (!isDbConnected()) return devSiteConfig;
  let doc = await SiteConfig.findOne({ key: 'main' }).lean();
  if (!doc) {
    const created = await SiteConfig.create({ key: 'main' });
    doc = created.toObject();
  }
  return doc;
}

async function saveConfigPatch(patch) {
  if (!isDbConnected()) {
    devSiteConfig = { ...devSiteConfig, ...patch };
    saveDevData('siteConfig.json', devSiteConfig);
    return devSiteConfig;
  }
  return SiteConfig.findOneAndUpdate(
    { key: 'main' },
    { $set: patch },
    { new: true, upsert: true, runValidators: true }
  ).lean();
}

function serializeConfig(doc) {
  const order = Array.isArray(doc.homeSectionOrder) && doc.homeSectionOrder.length === DEFAULT_SECTION_ORDER.length
    ? doc.homeSectionOrder
    : [...DEFAULT_SECTION_ORDER];

  const slots = [0, 1, 2].map((idx) => {
    const found = (doc.showcaseSlots || []).find((s) => s.slot === idx);
    const slides = Array.isArray(found?.slides)
      ? found.slides.map((sl) => ({
          id: sl.id || crypto.randomUUID(),
          imageUrl: sl.imageUrl || '',
          title: sl.title || '',
          categoryId: sl.categoryId || '',
          productId: sl.productId || '',
        }))
      : [];
    return {
      slot: idx,
      slides,
      imageUrl: found?.imageUrl || '',
      title: found?.title || '',
      productId: found?.productId || '',
      categoryId: found?.categoryId || '',
    };
  });

  return {
    homeSectionOrder: order,
    imageTrain: Array.isArray(doc.imageTrain) ? doc.imageTrain : [],
    showcaseSlots: slots,
    mapLocation: doc.mapLocation || 'AK international, 4th Floor, Sattar Khan Complex, Cumilla 3500',
    whatsappNumber: doc.whatsappNumber || '',
  };
}

// Public: read site layout, image train, showcase slots, and Google Maps location
router.get('/', async (_req, res, next) => {
  try {
    const doc = await getOrCreateConfig();
    return res.status(200).json({ config: serializeConfig(doc) });
  } catch (err) {
    return next(err);
  }
});

// Admin: reorder Home page sections
router.put('/layout', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const order = req.body?.homeSectionOrder;
    if (
      !Array.isArray(order) ||
      order.length !== DEFAULT_SECTION_ORDER.length ||
      new Set(order).size !== DEFAULT_SECTION_ORDER.length ||
      !order.every((id) => VALID_SECTIONS.has(id))
    ) {
      return res.status(400).json({ error: 'Invalid section order.' });
    }
    const updated = await saveConfigPatch({ homeSectionOrder: order });
    return res.status(200).json({ config: serializeConfig(updated) });
  } catch (err) {
    return next(err);
  }
});

// Admin: add an image to the moving Image Train
router.post('/image-train', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    if (!SAFE_UPLOAD_URL_REGEX.test(imageUrl)) {
      return res.status(400).json({ error: 'Please upload a valid image first.' });
    }
    const productId = sanitizeText(req.body?.productId || '', 80);
    const caption = sanitizeText(req.body?.caption || '', 100);

    const doc = await getOrCreateConfig();
    const current = Array.isArray(doc.imageTrain) ? [...doc.imageTrain] : [];
    current.push({
      id: crypto.randomUUID(),
      imageUrl,
      productId,
      caption,
    });

    const updated = await saveConfigPatch({ imageTrain: current });
    return res.status(201).json({ config: serializeConfig(updated) });
  } catch (err) {
    return next(err);
  }
});

// Admin: edit an existing image train item (image, linked product, caption)
router.put('/image-train/:itemId', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const itemId = String(req.params.itemId || '').trim();
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl.trim() : '';
    if (!SAFE_UPLOAD_URL_REGEX.test(imageUrl)) {
      return res.status(400).json({ error: 'Please provide a valid uploaded image.' });
    }
    const productId = sanitizeText(req.body?.productId || '', 80);
    const caption = sanitizeText(req.body?.caption || '', 100);

    const doc = await getOrCreateConfig();
    const current = Array.isArray(doc.imageTrain) ? [...doc.imageTrain] : [];
    const idx = current.findIndex((item) => item.id === itemId);
    if (idx === -1) {
      return res.status(404).json({ error: 'Image train item not found.' });
    }

    current[idx] = {
      ...current[idx],
      imageUrl,
      productId,
      caption,
    };

    const updated = await saveConfigPatch({ imageTrain: current });
    return res.status(200).json({ config: serializeConfig(updated) });
  } catch (err) {
    return next(err);
  }
});

// Admin: remove an image from the moving Image Train
router.delete('/image-train/:itemId', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const itemId = String(req.params.itemId || '').trim();
    const doc = await getOrCreateConfig();
    const current = Array.isArray(doc.imageTrain) ? doc.imageTrain : [];
    const nextList = current.filter((item) => item.id !== itemId);

    const updated = await saveConfigPatch({ imageTrain: nextList });
    return res.status(200).json({ config: serializeConfig(updated) });
  } catch (err) {
    return next(err);
  }
});

// Admin: update one of the 3 Glass Showcase boxes with an unlimited list of slider items
router.put('/showcase/:slot', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const slot = Number(req.params.slot);
    if (!Number.isInteger(slot) || slot < 0 || slot > 2) {
      return res.status(400).json({ error: 'Invalid showcase slot (must be 0, 1, or 2).' });
    }

    const rawSlides = Array.isArray(req.body?.slides) ? req.body.slides : [];
    if (rawSlides.length > 50) {
      return res.status(400).json({ error: 'Maximum 50 slides per showcase box.' });
    }

    const cleanedSlides = [];
    for (const item of rawSlides) {
      const imageUrl = typeof item?.imageUrl === 'string' ? item.imageUrl.trim() : '';
      if (!SAFE_UPLOAD_URL_REGEX.test(imageUrl)) {
        return res.status(400).json({ error: 'Each slide must have a valid uploaded image.' });
      }
      cleanedSlides.push({
        id: sanitizeText(item?.id || '', 60) || crypto.randomUUID(),
        imageUrl,
        title: sanitizeText(item?.title || '', 80),
        categoryId: sanitizeText(item?.categoryId || '', 80),
        productId: sanitizeText(item?.productId || '', 80),
      });
    }

    const doc = await getOrCreateConfig();
    const current = serializeConfig(doc).showcaseSlots;
    current[slot] = {
      slot,
      slides: cleanedSlides,
      imageUrl: cleanedSlides[0]?.imageUrl || '',
      title: cleanedSlides[0]?.title || '',
      categoryId: cleanedSlides[0]?.categoryId || '',
      productId: cleanedSlides[0]?.productId || '',
    };

    const updated = await saveConfigPatch({ showcaseSlots: current });
    return res.status(200).json({ config: serializeConfig(updated) });
  } catch (err) {
    return next(err);
  }
});

// Admin: update Google Maps shop location (accepts address, coordinates, Google Maps URL, or iframe embed snippet)
router.put('/location', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    let rawLoc = typeof req.body?.mapLocation === 'string' ? req.body.mapLocation.trim() : '';
    const iframeMatch = rawLoc.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (iframeMatch?.[1]) {
      rawLoc = iframeMatch[1].trim();
    }
    const mapLocation = sanitizeText(rawLoc, 1000);
    if (mapLocation.length < 3) {
      return res.status(400).json({ error: 'Please enter a valid shop location, address, or Google Maps link.' });
    }
    const updated = await saveConfigPatch({ mapLocation });
    return res.status(200).json({ config: serializeConfig(updated) });
  } catch (err) {
    return next(err);
  }
});

// Admin: update Admin WhatsApp number used across the site
router.put('/whatsapp', adminWriteLimiter, requireAdmin, async (req, res, next) => {
  try {
    const raw = sanitizeText(req.body?.whatsappNumber || '', 25);
    if (raw && !/^[0-9+\-\s()]{7,20}$/.test(raw)) {
      return res.status(400).json({ error: 'Please enter a valid WhatsApp phone number (7-20 digits).' });
    }
    const updated = await saveConfigPatch({ whatsappNumber: raw });
    return res.status(200).json({ config: serializeConfig(updated) });
  } catch (err) {
    return next(err);
  }
});

export default router;
