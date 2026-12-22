import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

export async function ensureAdminUser() {
  if (!env.adminEmail || !env.adminPassword) return null;

  const email = env.adminEmail.toLowerCase().trim();
  const existing = await User.findOne({ email });
  if (existing) return existing;

  const passwordHash = await bcrypt.hash(env.adminPassword, 10);
  return User.create({
    name: 'Match Admin',
    email,
    passwordHash,
    role: 'admin',
  });
}
