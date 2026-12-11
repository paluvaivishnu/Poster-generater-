import crypto from 'crypto';
import path from 'path';
import dotenv from 'dotenv';

// Load server/.env first, then fall back to repo-root .env
dotenv.config();
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

function resolveJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production' && !process.env.VERCEL) {
    throw new Error('JWT_SECRET environment variable is required in production');
  }
  console.warn('[Config] JWT_SECRET is not set; using an ephemeral secret.');
  return crypto.randomBytes(32).toString('hex');
}

const defaultOrigins = [
  'http://localhost:5173',
  process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : '',
].filter(Boolean);

export const ENV = {
  PORT: Number(process.env.PORT) || 3001,
  MONGODB_URI: process.env.MONGODB_URI?.trim() || (process.env.VERCEL ? '' : 'mongodb://127.0.0.1:27017/brandforge'),
  CLIENT_ORIGINS: (process.env.CLIENT_ORIGIN || defaultOrigins.join(','))
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  JWT_SECRET: resolveJwtSecret(),
  GEMINI_MODEL: process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash',
};
