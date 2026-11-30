import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAdmin, adminWriteLimiter } from '../middleware/adminAuth.js';

const router = Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB per file
const MAX_FILES_PER_REQUEST = 10;

// Block executable / server-side script extensions
const BLOCKED_EXTENSIONS = new Set([
  'exe', 'bat', 'cmd', 'com', 'msi', 'ps1', 'psm1', 'sh', 'bash',
  'dll', 'so', 'dylib', 'scr', 'vbs', 'vbe', 'jar', 'php', 'phtml',
  'asp', 'aspx', 'jsp', 'jspx', 'cgi', 'pl', 'py', 'rb', 'cjs', 'mjs',
]);

const INLINE_IMAGE_EXTS = new Map([
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'],
  ['gif', 'image/gif'],
  ['avif', 'image/avif'],
]);

const INLINE_VIDEO_EXTS = new Map([
  ['mp4', 'video/mp4'],
  ['webm', 'video/webm'],
  ['mov', 'video/quicktime'],
  ['ogg', 'video/ogg'],
]);

const SAFE_FILENAME_REGEX = /^[a-f0-9-]{36}\.[a-z0-9]{1,8}$/;

function extractSafeExt(originalName) {
  const ext = path.extname(String(originalName || '')).replace(/^\./, '').toLowerCase();
  if (!ext || !/^[a-z0-9]{1,8}$/.test(ext)) return 'bin';
  return ext;
}

function classifyKind(ext) {
  if (INLINE_IMAGE_EXTS.has(ext)) return 'image';
  if (INLINE_VIDEO_EXTS.has(ext)) return 'video';
  if (ext === 'pdf') return 'pdf';
  return 'file';
}

function sanitizeOriginalName(raw) {
  return String(raw || 'file')
    .replace(/[\u0000-\u001F\u007F<>\\/:*?"|]/g, '_')
    .trim()
    .slice(0, 180) || 'file';
}

const storage = multer.diskStorage({
  destination(_req, _file, cb) {
    cb(null, UPLOADS_DIR);
  },
  filename(_req, file, cb) {
    const ext = extractSafeExt(file.originalname);
    cb(null, `${crypto.randomUUID()}.${ext}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_FILES_PER_REQUEST,
  },
  fileFilter(_req, file, cb) {
    const ext = extractSafeExt(file.originalname);
    if (BLOCKED_EXTENSIONS.has(ext)) {
      return cb(new Error(`File type .${ext} is not permitted for security reasons.`));
    }
    return cb(null, true);
  },
});

// Admin-only: upload product images, videos, PDFs, or web/document files
router.post('/', adminWriteLimiter, requireAdmin, (req, res) => {
  upload.array('files', MAX_FILES_PER_REQUEST)(req, res, (err) => {
    if (err) {
      const msg =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'Each file must be 25 MB or smaller.'
          : err.message || 'File upload failed.';
      return res.status(400).json({ error: msg });
    }

    const uploaded = Array.isArray(req.files) ? req.files : [];
    if (uploaded.length === 0) {
      return res.status(400).json({ error: 'No files were uploaded.' });
    }

    const files = uploaded.map((f) => {
      const ext = extractSafeExt(f.filename);
      return {
        url: `/api/uploads/${f.filename}`,
        originalName: sanitizeOriginalName(f.originalname),
        mimeType: f.mimetype || 'application/octet-stream',
        kind: classifyKind(ext),
        size: f.size || 0,
      };
    });

    return res.status(201).json({ files });
  });
});

// Public: serve uploaded media/files with strict anti-XSS & anti-traversal headers
router.get('/:filename', (req, res) => {
  const { filename } = req.params;
  if (!SAFE_FILENAME_REGEX.test(filename)) {
    return res.status(400).json({ error: 'Invalid file identifier.' });
  }

  const fullPath = path.join(UPLOADS_DIR, filename);
  if (!fullPath.startsWith(UPLOADS_DIR) || !fs.existsSync(fullPath)) {
    return res.status(404).json({ error: 'File not found.' });
  }

  const ext = extractSafeExt(filename);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');

  if (INLINE_IMAGE_EXTS.has(ext)) {
    res.setHeader('Content-Type', INLINE_IMAGE_EXTS.get(ext));
    res.setHeader('Content-Disposition', 'inline');
    return res.sendFile(fullPath);
  }

  if (INLINE_VIDEO_EXTS.has(ext)) {
    res.setHeader('Content-Type', INLINE_VIDEO_EXTS.get(ext));
    res.setHeader('Content-Disposition', 'inline');
    return res.sendFile(fullPath);
  }

  if (ext === 'pdf') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    return res.sendFile(fullPath);
  }

  // All web/document files (HTML, SVG, JS, JSON, TXT, ZIP, etc.) are served strictly as sandboxed downloads
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  return res.sendFile(fullPath);
});

export function deleteUploadedFileByUrl(url) {
  if (!url || typeof url !== 'string') return;
  const prefix = '/api/uploads/';
  if (!url.startsWith(prefix)) return;
  const filename = url.slice(prefix.length);
  if (!SAFE_FILENAME_REGEX.test(filename)) return;
  const fullPath = path.join(UPLOADS_DIR, filename);
  if (fullPath.startsWith(UPLOADS_DIR)) {
    fs.unlink(fullPath, () => {});
  }
}

export default router;
