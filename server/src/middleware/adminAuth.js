import rateLimit from 'express-rate-limit';
import {
  SESSION_COOKIE_NAME,
  parseCookies,
  verifySessionToken,
} from '../utils/authCrypto.js';
import { findUserById, serializePublicUser } from '../services/userStore.js';

/**
 * Verifies the HttpOnly signed session cookie and attaches `req.user` if valid.
 * Validates `tokenVersion` against the stored user so revoked sessions fail immediately.
 */
export async function resolveSessionUser(req) {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (!token) return null;

  const payload = verifySessionToken(token);
  if (!payload) return null;

  const user = await findUserById(payload.sub);
  if (!user) return null;

  if ((user.tokenVersion ?? 0) !== (payload.tv ?? 0)) {
    return null;
  }

  return user;
}

/**
 * Defense-in-depth CSRF check for state-changing requests (paired with SameSite=Strict cookie).
 */
export function requireCsrfHeader(req, res, next) {
  const xrw = req.get('X-Requested-With');
  if (xrw !== 'XMLHttpRequest') {
    return res.status(403).json({ error: 'Invalid request origin header.' });
  }
  return next();
}

/**
 * Requires an authenticated session belonging strictly to the SINGLE admin account.
 */
export async function requireAdmin(req, res, next) {
  try {
    if (req.get('X-Requested-With') !== 'XMLHttpRequest') {
      return res.status(403).json({ error: 'Invalid request origin header.' });
    }

    const user = await resolveSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: 'Authentication required.' });
    }

    if (user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin privilege required.' });
    }

    req.user = serializePublicUser(user);
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Rate limiter for authenticated admin write endpoints (generous for bulk catalog setup while still preventing abuse).
 */
export const adminWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 500 : 1500,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many admin requests. Please try again later.' },
});
