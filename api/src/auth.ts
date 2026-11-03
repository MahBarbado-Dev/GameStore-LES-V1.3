import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from './env';
import { ApiError } from './errors';
import { prisma } from './prisma';

export const AUTH_COOKIE = 'gamestore_session';

export function signToken(userId: string): string {
  return jwt.sign({}, env.jwtSecret, { subject: userId, expiresIn: '8h' });
}

export function setAuthCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 8 * 60 * 60 * 1000,
  });
}

export function clearAuthCookie(res: Response) {
  res.clearCookie(AUTH_COOKIE, { path: '/' });
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
  try {
    const token = req.cookies?.[AUTH_COOKIE];
    if (!token) throw new ApiError(401, 'Autenticação necessária.');

    const payload = jwt.verify(token, env.jwtSecret) as jwt.JwtPayload;
    if (!payload.sub) throw new ApiError(401, 'Sessão inválida.');

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user || !user.active) throw new ApiError(401, 'Usuário inativo ou inexistente.');

    req.user = {
      id: user.id,
      code: user.code,
      name: user.name,
      email: user.email,
      role: user.role,
      ranking: user.ranking,
    };
    next();
  } catch (error) {
    if (error instanceof ApiError) {
      next(error);
      return;
    }
    next(new ApiError(401, 'Sessão expirada ou inválida.'));
  }
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== 'ADMIN') {
    next(new ApiError(403, 'Acesso restrito ao administrador.'));
    return;
  }
  next();
}

export function requireClient(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== 'CLIENT') {
    next(new ApiError(403, 'Recurso disponível apenas para clientes.'));
    return;
  }
  next();
}

export function publicUser(user: {
  id: string;
  code: string;
  name: string;
  email: string;
  role: string;
  ranking: number;
}) {
  return {
    id: user.id,
    code: user.code,
    name: user.name,
    email: user.email,
    role: user.role,
    ranking: user.ranking,
  };
}
