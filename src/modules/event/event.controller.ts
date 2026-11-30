import type { Request, Response } from "express";
import { requireUser } from "../../middleware/auth.middleware.js";
import { getIdParam } from "../../utils/common.schema.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { eventService } from "./event.service.js";
import type { CreateEventInput, UpdateEventInput } from "./event.validation.js";

export const eventController = {
  async create(req: Request, res: Response) {
    const user = requireUser(req);
    const event = await eventService.createEvent(req.body as CreateEventInput, user.id);
    sendResponse(res, 201, "Event created successfully", event);
  },

  async getAll(req: Request, res: Response) {
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const events = await eventService.getEvents(search);
    sendResponse(res, 200, "Events retrieved successfully", events);
  },

  async getById(req: Request, res: Response) {
    const event = await eventService.getEventById(getIdParam(req.params));
    sendResponse(res, 200, "Event retrieved successfully", event);
  },

  async update(req: Request, res: Response) {
    const user = requireUser(req);
    const event = await eventService.updateEvent(getIdParam(req.params), req.body as UpdateEventInput, user);
    sendResponse(res, 200, "Event updated successfully", event);
  },

  async remove(req: Request, res: Response) {
    const user = requireUser(req);
    await eventService.deleteEvent(getIdParam(req.params), user);
    sendResponse(res, 200, "Event deleted successfully", null);
  },
};
