import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import { authenticate, AuthRequest } from '../middleware/auth';
import { ENV } from '../config/env';

const router = express.Router();

function formatUser(user: { _id: any; email: string; full_name?: string }) {
  return {
    id: user._id.toString(),
    email: user.email,
    full_name: user.full_name || '',
  };
}

router.post('/signup', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const fullName =
    typeof req.body?.fullName === 'string'
      ? req.body.fullName.trim()
      : typeof req.body?.full_name === 'string'
        ? req.body.full_name.trim()
        : '';

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  try {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'User already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({ email, full_name: fullName, passwordHash });

    const token = jwt.sign({ id: user._id.toString(), email: user.email }, ENV.JWT_SECRET, {
      expiresIn: '7d',
    });

    res.status(201).json({ token, user: formatUser(user) });
  } catch {
    res.status(500).json({ error: 'Failed to create user' });
  }
});

router.post('/login', async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign({ id: user._id.toString(), email: user.email }, ENV.JWT_SECRET, {
      expiresIn: '7d',
    });

    res.json({ token, user: formatUser(user) });
  } catch {
    res.status(500).json({ error: 'Failed to login' });
  }
});

router.get('/me', authenticate, async (req: AuthRequest, res) => {
  try {
    const user = await User.findById(req.user?.id).select('-passwordHash');
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json({ user: formatUser(user) });
  } catch {
    res.status(500).json({ error: 'Failed to fetch user' });
  }
});

export default router;
