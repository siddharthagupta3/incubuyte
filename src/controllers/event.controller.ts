import type { Request, Response } from 'express';
import type { EventService } from '../services/event.service.js';

/**
 * HTTP handlers for event management endpoints.
 */
export function createEventController(eventService: EventService) {
  return {
    create: async (req: Request, res: Response): Promise<void> => {
      const event = await eventService.createEvent(req.body ?? {});
      res.status(201).json({ event });
    },
  };
}
