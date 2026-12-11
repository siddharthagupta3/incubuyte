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
    listUpcoming: async (_req: Request, res: Response): Promise<void> => {
      const events = await eventService.listUpcomingEvents();
      res.status(200).json({ events });
    },
    search: async (req: Request, res: Response): Promise<void> => {
      const events = await eventService.searchEvents(req.query);
      res.status(200).json({ events });
    },
    update: async (req: Request, res: Response): Promise<void> => {
      const id = typeof req.params.id === 'string' ? req.params.id : '';
      const event = await eventService.updateEvent(id, req.body ?? {});
      res.status(200).json({ event });
    },
    remove: async (req: Request, res: Response): Promise<void> => {
      const id = typeof req.params.id === 'string' ? req.params.id : '';
      await eventService.deleteEvent(id);
      res.status(200).json({ message: 'Event deleted' });
    },
  };
}
