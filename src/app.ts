import express, { type Express } from 'express';
import { createAuthController } from './controllers/auth.controller.js';
import { errorHandler } from './middleware/error-handler.js';
import { MongooseUserRepository } from './repositories/user.repository.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { AuthService } from './services/auth.service.js';
import { JwtTokenService } from './services/token.service.js';

/**
 * Composes the Express application with its repositories, services, routes, and error handler.
 */
export function createApp(): Express {
  const app = express();
  app.use(express.json());

  const userRepository = new MongooseUserRepository();
  const tokenService = new JwtTokenService();
  const authService = new AuthService(userRepository, tokenService);
  const authController = createAuthController(authService);

  app.use('/api/auth', createAuthRouter(authController));
  app.use(errorHandler);

  return app;
}
