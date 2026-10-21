import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { ApiError } from '../errors';
import { prisma } from '../prisma';
import { publicUser, setAuthCookie, signToken, clearAuthCookie, requireAuth } from '../auth';

export const authRouter = Router();

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('E-mail inválido.'),
  password: z.string().min(1, 'Informe a senha.'),
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new ApiError(401, 'E-mail ou senha inválidos.');
  }
  setAuthCookie(res, signToken(user.id));
  res.json({ user: publicUser(user) });
});

authRouter.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.status(204).end();
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});
