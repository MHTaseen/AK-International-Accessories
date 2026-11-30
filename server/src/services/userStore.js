import mongoose from 'mongoose';
import crypto from 'node:crypto';
import { User } from '../models/User.js';
import { hashPassword } from '../utils/authCrypto.js';
import { loadDevData, saveDevData } from '../utils/devJsonStore.js';

// Persistent local JSON fallback when MongoDB is not connected
const devMemoryUsers = loadDevData('users.json', []);
const persistUsers = () => saveDevData('users.json', devMemoryUsers);

function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export function serializePublicUser(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id || doc.id),
    name: doc.name,
    email: doc.email,
    phone: doc.phone,
    address: doc.address,
    role: doc.role === 'admin' ? 'admin' : 'customer',
  };
}

/**
 * Seeds the SINGLE admin account on startup.
 * Enforces that no second admin can ever be created.
 */
export async function seedSingleAdmin() {
  const adminName = (process.env.ADMIN_NAME || 'Mahmudul Hassan Taseen').trim();
  const adminEmail = (process.env.ADMIN_EMAIL || 'aajmhtaseen@gmail.com').trim().toLowerCase();
  const adminPhone = (process.env.ADMIN_PHONE || '01600332120').trim();
  const adminAddress = (process.env.ADMIN_ADDRESS || '1126, Jhawtola, Cumilla').trim();
  const adminPassword = process.env.ADMIN_PASSWORD || '';

  if (!adminPassword) {
    console.warn('[Auth] ADMIN_PASSWORD not set in server/.env; skipping admin seed.');
    return;
  }

  const passwordHash = await hashPassword(adminPassword);

  if (isDbConnected()) {
    const existingAdmin = await User.findOne({ role: 'admin' }).lean();
    if (existingAdmin) {
      return;
    }
    try {
      await User.create({
        name: adminName,
        email: adminEmail,
        phone: adminPhone,
        address: adminAddress,
        passwordHash,
        role: 'admin',
        tokenVersion: 0,
      });
      console.info(`[Auth] Single admin account initialized (${adminEmail}).`);
    } catch (err) {
      if (err?.code !== 11000) {
        console.error('[Auth] Failed to seed admin account:', err.message);
      }
    }
    return;
  }

  if (devMemoryUsers.some((u) => u.role === 'admin')) {
    return;
  }

  devMemoryUsers.push({
    id: 'ak-primary-admin',
    name: adminName,
    email: adminEmail,
    phone: adminPhone,
    address: adminAddress,
    passwordHash,
    role: 'admin',
    tokenVersion: 0,
    failedLoginAttempts: 0,
    lockUntil: null,
    resetCodeHash: null,
    resetCodeExpiresAt: null,
    resetCodeAttempts: 0,
  });
  persistUsers();
  console.info(`[Auth] Single admin account initialized in dev memory (${adminEmail}).`);
}

export async function findUserByEmailWithSecrets(email) {
  const normalized = email.trim().toLowerCase();
  if (isDbConnected()) {
    return User.findOne({ email: normalized })
      .select('+passwordHash +failedLoginAttempts +lockUntil +resetCodeHash +resetCodeExpiresAt +resetCodeAttempts')
      .lean();
  }
  return devMemoryUsers.find((u) => u.email === normalized) || null;
}

export async function findUserById(id) {
  if (isDbConnected()) {
    if (!mongoose.Types.ObjectId.isValid(id)) return null;
    return User.findById(id).lean();
  }
  return devMemoryUsers.find((u) => u.id === id) || null;
}

/**
 * Creates a customer account ONLY. Role is hardcoded to 'customer' — never accepts admin.
 */
export async function createCustomerUser({ name, email, phone, address, passwordHash }) {
  const normalizedEmail = email.trim().toLowerCase();

  if (isDbConnected()) {
    const created = await User.create({
      name,
      email: normalizedEmail,
      phone,
      address,
      passwordHash,
      role: 'customer',
      tokenVersion: 0,
    });
    return created.toObject();
  }

  if (devMemoryUsers.some((u) => u.email === normalizedEmail)) {
    const err = new Error('Duplicate email');
    err.code = 11000;
    throw err;
  }

  const created = {
    id: crypto.randomUUID(),
    name,
    email: normalizedEmail,
    phone,
    address,
    passwordHash,
    role: 'customer',
    tokenVersion: 0,
    failedLoginAttempts: 0,
    lockUntil: null,
    resetCodeHash: null,
    resetCodeExpiresAt: null,
    resetCodeAttempts: 0,
  };
  devMemoryUsers.push(created);
  persistUsers();
  return created;
}

export async function updateUserSecurityFields(userId, fields) {
  if (isDbConnected()) {
    await User.updateOne({ _id: userId }, { $set: fields });
    return;
  }
  const user = devMemoryUsers.find((u) => u.id === userId);
  if (user) {
    Object.assign(user, fields);
    persistUsers();
  }
}
