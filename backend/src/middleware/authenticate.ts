import type { RequestHandler } from 'express';
import { UnauthorizedError } from '../errors/app-error.js';
import { verifyAccessToken } from '../modules/auth/jwt.js';
import type { AuthenticatedUser } from '../types/express.js';

export interface AuthenticateDependencies {
  jwtSecret: string;
  findUserById: (id: string) => Promise<AuthenticatedUser | null>;
}

/**
 * Verifies the Bearer JWT and attaches the corresponding user record to `req.user`.
 */
export function createAuthenticateMiddleware({
  jwtSecret,
  findUserById,
}: AuthenticateDependencies): RequestHandler {
  return async (req, _res, next) => {
    try {
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith('Bearer ')) {
        throw new UnauthorizedError('Authentication required', 'UNAUTHORIZED');
      }

      const token = authHeader.slice('Bearer '.length).trim();
      if (!token) {
        throw new UnauthorizedError('Authentication required', 'UNAUTHORIZED');
      }

      const claims = verifyAccessToken(token, jwtSecret);
      const user = await findUserById(claims.sub);

      if (!user) {
        throw new UnauthorizedError('Authentication required', 'UNAUTHORIZED');
      }

      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}
