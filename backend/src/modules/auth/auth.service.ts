import { Prisma, UserRole, type PrismaClient, type User } from '@prisma/client';
import bcrypt from 'bcrypt';
import { ConflictError, UnauthorizedError } from '../../errors/app-error.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import { signAccessToken } from './jwt.js';
import { hashPassword, verifyPassword } from './password.js';

// Precomputed dummy hash used when an email is unknown to mitigate login timing enumeration.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('timing-side-channel-padding', 4);

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: Date;
}

export interface AuthResult {
  user: PublicUser;
  token: string;
}

export interface AuthServiceConfig {
  prisma: PrismaClient;
  jwtSecret: string;
  jwtExpiresIn: string;
  bcryptSaltRounds: number;
}

function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  };
}

/**
 * Encapsulates user registration, credential verification, and JWT issuance.
 */
export class AuthService {
  private readonly prisma: PrismaClient;
  private readonly jwtSecret: string;
  private readonly jwtExpiresIn: string;
  private readonly bcryptSaltRounds: number;

  constructor(config: AuthServiceConfig) {
    this.prisma = config.prisma;
    this.jwtSecret = config.jwtSecret;
    this.jwtExpiresIn = config.jwtExpiresIn;
    this.bcryptSaltRounds = config.bcryptSaltRounds;
  }

  /**
   * Registers a standard `USER` account and issues an access token.
   */
  async register(input: RegisterInput): Promise<AuthResult> {
    const passwordHash = await hashPassword(input.password, this.bcryptSaltRounds);

    try {
      const user = await this.prisma.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash,
          role: UserRole.USER,
        },
      });

      return this.buildAuthResult(user);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictError(
          'An account with this email already exists',
          'EMAIL_ALREADY_EXISTS',
        );
      }
      throw err;
    }
  }

  /**
   * Verifies email and password credentials and returns a signed JWT on success.
   */
  async login(input: LoginInput): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: input.email },
    });

    if (!user) {
      await verifyPassword(input.password, DUMMY_PASSWORD_HASH);
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const passwordMatches = await verifyPassword(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
    }

    return this.buildAuthResult(user);
  }

  private buildAuthResult(user: User): AuthResult {
    const token = signAccessToken(
      { userId: user.id, role: user.role },
      this.jwtSecret,
      this.jwtExpiresIn,
    );

    return {
      user: toPublicUser(user),
      token,
    };
  }
}
