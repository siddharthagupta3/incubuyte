import cors from 'cors';
import express, { type Express } from 'express';
import { createAuthController } from './controllers/auth.controller.js';
import { createBookingController } from './controllers/booking.controller.js';
import { createEventController } from './controllers/event.controller.js';
import { errorHandler } from './middleware/error-handler.js';
import { MongooseBookingRepository } from './repositories/booking.repository.js';
import { MongooseEventRepository } from './repositories/event.repository.js';
import { MongooseOtpRepository } from './repositories/otp.repository.js';
import { MongooseUserRepository } from './repositories/user.repository.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createBookingRouter } from './routes/booking.routes.js';
import { createEventRouter } from './routes/event.routes.js';
import { AuthService } from './services/auth.service.js';
import { BookingService } from './services/booking.service.js';
import { BrevoEmailService, type EmailService } from './services/email.service.js';
import { EventService } from './services/event.service.js';
import { OtpService } from './services/otp.service.js';
import { JwtTokenService } from './services/token.service.js';

export interface AppOptions {
  emailService?: EmailService;
  otpEnabled?: boolean;
}

/**
 * Composes the Express application with its repositories, services, routes, and error handler.
 */
export function createApp(options: AppOptions = {}): Express {
  const app = express();
  const allowedOrigins = process.env.CLIENT_ORIGIN?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  app.use(
    cors(
      allowedOrigins && allowedOrigins.length > 0
        ? { origin: allowedOrigins }
        : undefined
    )
  );
  app.use(express.json());

  const userRepository = new MongooseUserRepository();
  const eventRepository = new MongooseEventRepository();
  const bookingRepository = new MongooseBookingRepository();
  const otpRepository = new MongooseOtpRepository();

  const tokenService = new JwtTokenService();
  const otpService = new OtpService(otpRepository);
  const emailService = options.emailService ?? new BrevoEmailService();

  const authService = new AuthService(userRepository, tokenService, {
    otpService,
    emailService,
    otpEnabled: options.otpEnabled,
  });
  const eventService = new EventService(eventRepository);
  const bookingService = new BookingService(bookingRepository, eventRepository);

  const authController = createAuthController(authService);
  const eventController = createEventController(eventService);
  const bookingController = createBookingController(bookingService);

  app.use('/api/auth', createAuthRouter(authController));
  app.use(
    '/api/events',
    createEventRouter(eventController, tokenService, bookingController)
  );
  app.use('/api/bookings', createBookingRouter(bookingController, tokenService));
  app.use(errorHandler);

  return app;
}
