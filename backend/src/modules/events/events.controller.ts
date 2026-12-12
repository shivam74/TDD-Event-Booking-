import type { RequestHandler } from 'express';
import type {
  AddSeatsInput,
  CreateEventInput,
  ListEventsQuery,
  SearchEventsQuery,
  UpdateEventInput,
} from './events.schemas.js';
import type { EventsService } from './events.service.js';

/**
 * Thin HTTP controllers delegating event operations to EventsService.
 */
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  create: RequestHandler = async (req, res, next) => {
    try {
      const event = await this.eventsService.createEvent(req.body as CreateEventInput);
      res.status(201).json({ event });
    } catch (err) {
      next(err);
    }
  };

  list: RequestHandler = async (req, res, next) => {
    try {
      const result = await this.eventsService.listEvents(req.validatedQuery as ListEventsQuery);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  search: RequestHandler = async (req, res, next) => {
    try {
      const result = await this.eventsService.searchEvents(req.validatedQuery as SearchEventsQuery);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  getById: RequestHandler = async (req, res, next) => {
    try {
      const event = await this.eventsService.getEventById(req.params.id as string);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  };

  update: RequestHandler = async (req, res, next) => {
    try {
      const event = await this.eventsService.updateEvent(
        req.params.id as string,
        req.body as UpdateEventInput,
      );
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  };

  addSeats: RequestHandler = async (req, res, next) => {
    try {
      const { seatsToAdd } = req.body as AddSeatsInput;
      const event = await this.eventsService.addSeats(req.params.id as string, seatsToAdd);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  };

  cancel: RequestHandler = async (req, res, next) => {
    try {
      const event = await this.eventsService.cancelEvent(req.params.id as string);
      res.status(200).json({ event });
    } catch (err) {
      next(err);
    }
  };

  remove: RequestHandler = async (req, res, next) => {
    try {
      const result = await this.eventsService.deleteEvent(req.params.id as string);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}
