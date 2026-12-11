import express, { type Express } from 'express';
import { createAuthController } from './controllers/auth.controller.js';
import { createEventController } from './controllers/event.controller.js';
import { errorHandler } from './middleware/error-handler.js';
import { MongooseEventRepository } from './repositories/event.repository.js';
import { MongooseUserRepository } from './repositories/user.repository.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createEventRouter } from './routes/event.routes.js';
import { AuthService } from './services/auth.service.js';
import { EventService } from './services/event.service.js';
import { JwtTokenService } from './services/token.service.js';

/**
 * Composes the Express application with its repositories, services, routes, and error handler.
 */
export function createApp(): Express {
  const app = express();
  app.use(express.json());

  const userRepository = new MongooseUserRepository();
  const eventRepository = new MongooseEventRepository();
  const tokenService = new JwtTokenService();

  const authService = new AuthService(userRepository, tokenService);
  const eventService = new EventService(eventRepository);

  const authController = createAuthController(authService);
  const eventController = createEventController(eventService);

  app.use('/api/auth', createAuthRouter(authController));
  app.use('/api/events', createEventRouter(eventController, tokenService));
  app.use(errorHandler);

  return app;
}
