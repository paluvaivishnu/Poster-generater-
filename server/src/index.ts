import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'path';

import { ENV } from './config/env';
import generateRouter from './routes/generate';
import generateBgRouter from './routes/generate-background';
import postersRouter from './routes/posters';
import authRouter from './routes/auth';
import uploadRouter from './routes/upload';
import brandKitsRouter from './routes/brand-kits';
import refineRouter from './routes/refine';
import { seedDemoUser } from './utils/seed';

const app = express();

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || process.env.VERCEL || ENV.CLIENT_ORIGINS.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Not allowed by CORS'));
    },
  })
);
app.use(express.json({ limit: '15mb' }));

if (!process.env.VERCEL) {
  app.use(
    '/uploads',
    express.static(path.join(__dirname, '../public/uploads'), {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'"
        );
      },
    })
  );
}

let dbConnectPromise: Promise<void> | null = null;

async function ensureDbConnected(): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  if (!ENV.MONGODB_URI) {
    throw new Error('MONGODB_URI environment variable is not configured');
  }
  if (!dbConnectPromise) {
    dbConnectPromise = mongoose
      .connect(ENV.MONGODB_URI)
      .then(async () => {
        console.log('Connected to MongoDB');
        await seedDemoUser();
      })
      .catch((err) => {
        dbConnectPromise = null;
        throw err;
      });
  }
  return dbConnectPromise;
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    dbConfigured: Boolean(ENV.MONGODB_URI),
    dbConnected: mongoose.connection.readyState === 1,
  });
});

app.use('/api', async (_req, res, next) => {
  try {
    await ensureDbConnected();
    next();
  } catch (err: any) {
    console.error('Database connection error:', err?.message || err);
    res.status(503).json({
      error: 'Database unavailable. Ensure MONGODB_URI is configured and reachable.',
    });
  }
});

app.use('/api/generate', generateRouter);
app.use('/api/generate-background', generateBgRouter);
app.use('/api/posters', postersRouter);
app.use('/api/auth', authRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/brand-kits', brandKitsRouter);
app.use('/api/refine', refineRouter);

if (!process.env.VERCEL) {
  ensureDbConnected()
    .then(() => {
      app.listen(ENV.PORT, () => {
        console.log(`Server is running on port ${ENV.PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to connect to MongoDB', err);
      process.exit(1);
    });
}

export default app;
