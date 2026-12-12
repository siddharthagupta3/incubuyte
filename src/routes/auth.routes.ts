import { Router } from 'express';
import type { createAuthController } from '../controllers/auth.controller.js';

/**
 * Express router mounting /api/auth endpoints.
 */
export function createAuthRouter(
  authController: ReturnType<typeof createAuthController>
): Router {
  const router = Router();
  router.post('/register', authController.register);
  router.post('/verify-email', authController.verifyEmail);
  router.post('/resend-otp', authController.resendOtp);
  router.post('/login', authController.login);
  return router;
}
