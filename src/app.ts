import express, { type Express, type Request, type Response } from 'express';
import { createAuthController } from './controllers/auth.controller.js';
import { BadRequestError, ConflictError } from './errors/app-error.js';
import { requireAdmin, requireAuth } from './middleware/auth.middleware.js';
import { errorHandler } from './middleware/error-handler.js';
import { EventModel } from './models/event.model.js';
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

  app.post(
    '/api/events',
    requireAuth(tokenService),
    requireAdmin,
    async (req: Request, res: Response) => {
      const { code, title, description, venue, startTime, totalSeats, price } =
        req.body ?? {};

      const normalizedCode =
        typeof code === 'string' ? code.trim().toUpperCase() : '';
      const normalizedTitle = typeof title === 'string' ? title.trim() : '';
      const normalizedVenue = typeof venue === 'string' ? venue.trim() : '';
      const normalizedDescription =
        typeof description === 'string' ? description.trim() : '';

      if (!normalizedCode || !normalizedTitle || !normalizedVenue) {
        throw new BadRequestError('Code, title, and venue are required');
      }

      const parsedStartTime =
        typeof startTime === 'string' || startTime instanceof Date
          ? new Date(startTime)
          : new Date(NaN);
      if (
        Number.isNaN(parsedStartTime.getTime()) ||
        parsedStartTime.getTime() <= Date.now()
      ) {
        throw new BadRequestError('Start time must be a valid future date');
      }

      if (
        typeof totalSeats !== 'number' ||
        !Number.isInteger(totalSeats) ||
        totalSeats < 1
      ) {
        throw new BadRequestError('totalSeats must be an integer of at least 1');
      }

      if (typeof price !== 'number' || !Number.isFinite(price) || price < 0) {
        throw new BadRequestError('price must be a non-negative number');
      }

      const existing = await EventModel.findOne({ code: normalizedCode });
      if (existing) {
        throw new ConflictError('Event code already exists');
      }

      try {
        const event = await EventModel.create({
          code: normalizedCode,
          title: normalizedTitle,
          description: normalizedDescription,
          venue: normalizedVenue,
          startTime: parsedStartTime,
          totalSeats,
          availableSeats: totalSeats,
          price,
        });

        res.status(201).json({
          event: {
            id: event._id.toString(),
            code: event.code,
            title: event.title,
            description: event.description,
            venue: event.venue,
            startTime: event.startTime.toISOString(),
            totalSeats: event.totalSeats,
            availableSeats: event.availableSeats,
            price: event.price,
          },
        });
      } catch (error: unknown) {
        if (
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          (error as { code?: number }).code === 11000
        ) {
          throw new ConflictError('Event code already exists');
        }
        throw error;
      }
    }
  );

  app.use(errorHandler);

  return app;
}
