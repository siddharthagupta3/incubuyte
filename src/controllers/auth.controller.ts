import type { Request, Response } from 'express';
import type { AuthService } from '../services/auth.service.js';

/**
 * HTTP handlers for authentication endpoints.
 */
export function createAuthController(authService: AuthService) {
  return {
    register: async (req: Request, res: Response): Promise<void> => {
      const { name, email, password } = req.body ?? {};
      const result = await authService.register({ name, email, password });
      res.status(201).json(result);
    },
    verifyEmail: async (req: Request, res: Response): Promise<void> => {
      const { email, otp } = req.body ?? {};
      const result = await authService.verifyEmail({ email, otp });
      res.status(200).json(result);
    },
    resendOtp: async (req: Request, res: Response): Promise<void> => {
      const { email, purpose } = req.body ?? {};
      const result = await authService.resendOtp({ email, purpose });
      res.status(200).json(result);
    },
    login: async (req: Request, res: Response): Promise<void> => {
      const { email, password } = req.body ?? {};
      const result = await authService.login({ email, password });
      res.status(200).json(result);
    },
    verifyLogin: async (req: Request, res: Response): Promise<void> => {
      const { email, otp } = req.body ?? {};
      const result = await authService.verifyLogin({ email, otp });
      res.status(200).json(result);
    },
    forgotPassword: async (req: Request, res: Response): Promise<void> => {
      const { email } = req.body ?? {};
      const result = await authService.forgotPassword({ email });
      res.status(200).json(result);
    },
    resetPassword: async (req: Request, res: Response): Promise<void> => {
      const { email, otp, newPassword } = req.body ?? {};
      const result = await authService.resetPassword({ email, otp, newPassword });
      res.status(200).json(result);
    },
  };
}
