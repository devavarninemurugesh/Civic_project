import { Router } from 'express';
import { Role } from '@prisma/client';
import {
  clearAuthCookie,
  hashPassword,
  safeUserSelect,
  setAuthCookie,
  signAuthToken,
  toSafeUser,
  verifyPassword,
} from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from '../schemas/auth.schema.js';

export const authRouter = Router();

/**
 * POST /api/auth/register
 * Public signup is strictly restricted to CITIZEN accounts.
 */
authRouter.post('/register', validateBody(registerSchema), async (req, res, next) => {
  try {
    const { name, email, password, phone } = req.body as RegisterInput;

    const existing = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (existing) {
      throw new AppError(409, 'An account with this email already exists', 'EMAIL_TAKEN');
    }

    const passwordHash = await hashPassword(password);

    const user = await prisma.user.create({
      data: {
        name,
        email,
        phone: phone ?? null,
        passwordHash,
        role: Role.CITIZEN, // Strictly enforce CITIZEN role for public registration
      },
      select: safeUserSelect,
    });

    const token = signAuthToken({ sub: user.id, role: user.role, email: user.email });
    setAuthCookie(res, token);

    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/login
 * Authenticates any active user (Citizen, Worker, Admin) and issues an httpOnly JWT cookie.
 */
authRouter.post('/login', validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as LoginInput;

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const isPasswordValid = await verifyPassword(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    if (!user.isActive) {
      throw new AppError(403, 'Your account has been deactivated', 'ACCOUNT_DISABLED');
    }

    const token = signAuthToken({ sub: user.id, role: user.role, email: user.email });
    setAuthCookie(res, token);

    res.status(200).json({ user: toSafeUser(user) });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/logout
 * Clears the authentication cookie.
 */
authRouter.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.status(200).json({ message: 'Signed out successfully' });
});

/**
 * GET /api/auth/me
 * Returns the currently authenticated user.
 */
authRouter.get('/me', requireAuth, (req, res) => {
  res.status(200).json({ user: req.user });
});
