import type { UserRole } from '@prisma/client';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { UnauthorizedError } from '../../errors/app-error.js';

export interface AccessTokenPayload {
  userId: string;
  role: UserRole;
}

export interface VerifiedAccessClaims {
  sub: string;
  role: UserRole;
}

function isValidRole(value: unknown): value is UserRole {
  return value === 'USER' || value === 'ADMIN';
}

/**
 * Signs an HS256 JWT containing user ID (`sub`) and role claims.
 */
export function signAccessToken(
  payload: AccessTokenPayload,
  secret: string,
  expiresIn: string,
): string {
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: expiresIn as NonNullable<SignOptions['expiresIn']>,
  };

  return jwt.sign({ sub: payload.userId, role: payload.role }, secret, options);
}

/**
 * Verifies an access JWT and maps expiration or signature errors to typed 401 errors.
 */
export function verifyAccessToken(token: string, secret: string): VerifiedAccessClaims {
  try {
    const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });

    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.sub !== 'string' ||
      !isValidRole(decoded.role)
    ) {
      throw new UnauthorizedError('Invalid authentication token', 'INVALID_TOKEN');
    }

    return {
      sub: decoded.sub,
      role: decoded.role,
    };
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    if (err instanceof jwt.TokenExpiredError) {
      throw new UnauthorizedError('Authentication token has expired', 'TOKEN_EXPIRED');
    }
    throw new UnauthorizedError('Invalid authentication token', 'INVALID_TOKEN');
  }
}
