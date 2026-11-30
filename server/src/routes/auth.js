import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  clearSessionCookie,
  generateResetCode,
  hashPassword,
  hashResetCode,
  runDummyPasswordCheck,
  safeEqualHex,
  setSessionCookie,
  signSessionToken,
  verifyPassword,
} from '../utils/authCrypto.js';
import {
  createCustomerUser,
  findUserByEmailWithSecrets,
  serializePublicUser,
  updateUserSecurityFields,
} from '../services/userStore.js';
import { requireCsrfHeader, resolveSessionUser } from '../middleware/adminAuth.js';

const router = Router();

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes
const RESET_CODE_TTL_MS = 15 * 60 * 1000; // 15 minutes
const MAX_RESET_ATTEMPTS = 5;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[0-9+\-\s()]{7,20}$/;

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please wait 15 minutes.' },
});

const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many registration attempts. Please try again later.' },
});

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 8,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many password reset attempts. Please try again later.' },
});

function sanitizeField(raw) {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[\u0000-\u001F\u007F<>]/g, '').replace(/\s+/g, ' ').trim();
}

// Get current authenticated session user
router.get('/me', async (req, res, next) => {
  try {
    const user = await resolveSessionUser(req);
    if (!user) {
      return res.status(200).json({ user: null });
    }
    return res.status(200).json({ user: serializePublicUser(user) });
  } catch (err) {
    return next(err);
  }
});

// Register a new customer account (NEVER allows creating an admin account)
router.post('/register', registerLimiter, requireCsrfHeader, async (req, res, next) => {
  try {
    const name = sanitizeField(req.body?.name);
    const email = sanitizeField(req.body?.email).toLowerCase();
    const phone = sanitizeField(req.body?.phone);
    const address = sanitizeField(req.body?.address);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({ error: 'Name must be between 2 and 80 characters.' });
    }
    if (!EMAIL_REGEX.test(email) || email.length > 120) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!PHONE_REGEX.test(phone)) {
      return res.status(400).json({ error: 'Please enter a valid phone number (7-20 digits).' });
    }
    if (address.length < 4 || address.length > 250) {
      return res.status(400).json({ error: 'Address must be between 4 and 250 characters.' });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }

    const passwordHash = await hashPassword(password);
    const created = await createCustomerUser({
      name,
      email,
      phone,
      address,
      passwordHash,
    });

    const token = signSessionToken({
      userId: created._id || created.id,
      role: 'customer',
      tokenVersion: created.tokenVersion ?? 0,
    });
    setSessionCookie(res, token);

    return res.status(201).json({ user: serializePublicUser(created) });
  } catch (err) {
    if (err?.code === 11000) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }
    return next(err);
  }
});

// Sign In (customer or single admin)
router.post('/login', loginLimiter, requireCsrfHeader, async (req, res, next) => {
  try {
    const email = sanitizeField(req.body?.email).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!EMAIL_REGEX.test(email) || !password) {
      return res.status(400).json({ error: 'Please enter a valid email and password.' });
    }

    const user = await findUserByEmailWithSecrets(email);
    if (!user) {
      await runDummyPasswordCheck(password);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const userId = user._id || user.id;
    const now = Date.now();
    if (user.lockUntil && new Date(user.lockUntil).getTime() > now) {
      return res.status(423).json({
        error: 'Account temporarily locked due to failed sign-in attempts. Try again in 15 minutes.',
      });
    }

    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      const nextAttempts = (user.failedLoginAttempts || 0) + 1;
      const updates = { failedLoginAttempts: nextAttempts };
      if (nextAttempts >= MAX_FAILED_LOGINS) {
        updates.lockUntil = new Date(now + LOCKOUT_MS);
        updates.failedLoginAttempts = 0;
      }
      await updateUserSecurityFields(userId, updates);
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    // Reset failed login counter on successful sign-in
    if (user.failedLoginAttempts > 0 || user.lockUntil) {
      await updateUserSecurityFields(userId, {
        failedLoginAttempts: 0,
        lockUntil: null,
      });
    }

    const token = signSessionToken({
      userId,
      role: user.role === 'admin' ? 'admin' : 'customer',
      tokenVersion: user.tokenVersion ?? 0,
    });
    setSessionCookie(res, token);

    return res.status(200).json({ user: serializePublicUser(user) });
  } catch (err) {
    return next(err);
  }
});

// Sign Out
router.post('/logout', requireCsrfHeader, (_req, res) => {
  clearSessionCookie(res);
  return res.status(200).json({ ok: true });
});

// Forgot Password — Step 1: Request a 6-digit single-use reset code
router.post('/forgot-password', resetLimiter, requireCsrfHeader, async (req, res, next) => {
  try {
    const email = sanitizeField(req.body?.email).toLowerCase();
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    const user = await findUserByEmailWithSecrets(email);
    const genericMsg =
      'If an account exists for this email, a 6-digit password reset code has been generated.';

    if (!user) {
      return res.status(200).json({ message: genericMsg });
    }

    const code = generateResetCode();
    const codeHash = hashResetCode(code);
    const expiresAt = new Date(Date.now() + RESET_CODE_TTL_MS);

    await updateUserSecurityFields(user._id || user.id, {
      resetCodeHash: codeHash,
      resetCodeExpiresAt: expiresAt,
      resetCodeAttempts: 0,
    });

    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      console.info(`[Auth Dev] Password reset code for ${email}: ${code} (expires in 15m)`);
      return res.status(200).json({
        message: genericMsg,
        devResetCode: code,
      });
    }

    // In production, integrate an SMTP / transactional email provider here and never expose the code in HTTP responses.
    return res.status(200).json({ message: genericMsg });
  } catch (err) {
    return next(err);
  }
});

// Forgot Password — Step 2: Verify reset code, set new password, revoke all old sessions
router.post('/reset-password', resetLimiter, requireCsrfHeader, async (req, res, next) => {
  try {
    const email = sanitizeField(req.body?.email).toLowerCase();
    const code = sanitizeField(req.body?.code);
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Please enter the 6-digit reset code.' });
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }

    const user = await findUserByEmailWithSecrets(email);
    if (!user || !user.resetCodeHash || !user.resetCodeExpiresAt) {
      return res.status(400).json({ error: 'Invalid or expired reset code.' });
    }

    const userId = user._id || user.id;
    if (new Date(user.resetCodeExpiresAt).getTime() < Date.now()) {
      await updateUserSecurityFields(userId, {
        resetCodeHash: null,
        resetCodeExpiresAt: null,
        resetCodeAttempts: 0,
      });
      return res.status(400).json({ error: 'Reset code has expired. Please request a new one.' });
    }

    if ((user.resetCodeAttempts || 0) >= MAX_RESET_ATTEMPTS) {
      await updateUserSecurityFields(userId, {
        resetCodeHash: null,
        resetCodeExpiresAt: null,
        resetCodeAttempts: 0,
      });
      return res.status(400).json({ error: 'Too many invalid attempts. Request a new reset code.' });
    }

    const candidateHash = hashResetCode(code);
    if (!safeEqualHex(candidateHash, user.resetCodeHash)) {
      await updateUserSecurityFields(userId, {
        resetCodeAttempts: (user.resetCodeAttempts || 0) + 1,
      });
      return res.status(400).json({ error: 'Invalid or expired reset code.' });
    }

    const newHash = await hashPassword(newPassword);
    await updateUserSecurityFields(userId, {
      passwordHash: newHash,
      tokenVersion: (user.tokenVersion || 0) + 1,
      failedLoginAttempts: 0,
      lockUntil: null,
      resetCodeHash: null,
      resetCodeExpiresAt: null,
      resetCodeAttempts: 0,
    });

    clearSessionCookie(res);
    return res.status(200).json({
      message: 'Password has been reset successfully. Please sign in with your new password.',
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
