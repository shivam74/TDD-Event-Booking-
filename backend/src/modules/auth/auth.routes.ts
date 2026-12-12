import { Router, type RequestHandler } from 'express';
import { validate } from '../../middleware/validate.js';
import type { AuthController } from './auth.controller.js';
import { loginSchema, registerSchema } from './auth.schemas.js';

/**
 * Mounts public registration/login routes and authenticated profile route.
 */
export function createAuthRouter(controller: AuthController, authenticate: RequestHandler): Router {
  const router = Router();

  router.post('/register', validate({ body: registerSchema }), controller.register);
  router.post('/login', validate({ body: loginSchema }), controller.login);
  router.get('/me', authenticate, controller.me);

  return router;
}
