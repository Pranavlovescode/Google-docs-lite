import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Socket } from 'socket.io';
import { config } from '../config/env';
import { errors } from '../utils/httpErrors';

export interface JWTPayload {
  userId: string;
  email: string;
}

export interface AuthContext {
  userId: string;
  email: string;
}

/**
 * Express middleware to verify JWT token from Authorization header
 */
export function jwtMiddleware(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw errors.unauthorized('Missing or invalid authorization header');
  }

  const token = authHeader.substring(7);
  try {
    const decoded = jwt.verify(token, config.jwt.secret) as JWTPayload;
    (req as any).user = { userId: decoded.userId, email: decoded.email };
    next();
  } catch (err) {
    throw errors.unauthorized('Invalid or expired token');
  }
}

/**
 * WebSocket authentication middleware
 * Verifies JWT token from socket handshake auth
 */
export async function verifyWsAuth(
  token: string | undefined,
): Promise<AuthContext | { userId: null }> {
  if (!token) {
    return { userId: null };
  }

  try {
    const decoded = jwt.verify(token, config.jwt.secret) as JWTPayload;
    return { userId: decoded.userId, email: decoded.email };
  } catch (err) {
    return { userId: null };
  }
}

/**
 * Optional: Extract user from authenticated request
 */
export function getAuthContext(req: Request): AuthContext {
  const user = (req as any).user;
  if (!user) {
    throw errors.unauthorized();
  }
  return user;
}
