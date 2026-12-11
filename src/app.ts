import express, { type Express, type Request, type Response } from 'express';
import bcrypt from 'bcryptjs';
import { UserModel } from './models/user.model.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createApp(): Express {
  const app = express();
  app.use(express.json());

  app.post('/api/auth/register', async (req: Request, res: Response) => {
    const { name, email, password } = req.body ?? {};

    const normalizedName = typeof name === 'string' ? name.trim() : '';
    const normalizedEmail =
      typeof email === 'string' ? email.trim().toLowerCase() : '';

    if (!normalizedName) {
      res.status(400).json({ error: 'Name is required' });
      return;
    }

    if (!EMAIL_REGEX.test(normalizedEmail)) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }

    if (typeof password !== 'string' || password.length < 6) {
      res
        .status(400)
        .json({ error: 'Password must be at least 6 characters long' });
      return;
    }

    const existingUser = await UserModel.findOne({ email: normalizedEmail });
    if (existingUser) {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    try {
      const user = await UserModel.create({
        name: normalizedName,
        email: normalizedEmail,
        passwordHash,
        role: 'user',
      });

      res.status(201).json({
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      });
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: number }).code === 11000
      ) {
        res.status(409).json({ error: 'Email already registered' });
        return;
      }
      throw error;
    }
  });

  return app;
}
