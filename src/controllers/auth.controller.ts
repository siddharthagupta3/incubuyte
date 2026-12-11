import type { Request, Response } from 'express';
import type { AuthService } from '../services/auth.service.js';

/**
 * HTTP handlers for authentication endpoints.
 */
export function createAuthController(authService: AuthService) {
  return {
    register: async (req: Request, res: Response): Promise<void> => {
      const { name, email, password } = req.body ?? {};
      const user = await authService.register({ name, email, password });
      res.status(201).json({ user });
    },
    login: async (req: Request, res: Response): Promise<void> => {
      const { email, password } = req.body ?? {};
      const result = await authService.login({ email, password });
      res.status(200).json(result);
    },
  };
}
