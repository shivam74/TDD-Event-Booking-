import type { RequestHandler } from 'express';
import { UnauthorizedError } from '../../errors/app-error.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

/**
 * Thin HTTP controllers delegating authentication workflows to AuthService.
 */
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register: RequestHandler = async (req, res, next) => {
    try {
      const result = await this.authService.register(req.body as RegisterInput);
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  };

  login: RequestHandler = async (req, res, next) => {
    try {
      const result = await this.authService.login(req.body as LoginInput);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  me: RequestHandler = (req, res, next) => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required', 'UNAUTHORIZED'));
      return;
    }
    res.status(200).json({ user: req.user });
  };
}
