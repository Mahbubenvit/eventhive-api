import type { Request, Response } from "express";
import { requireUser } from "../../middleware/auth.middleware.js";
import { getIdParam } from "../../utils/common.schema.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { bookingService } from "./booking.service.js";
import type { CreateBookingInput } from "./booking.validation.js";

export const bookingController = {
  async create(req: Request, res: Response) {
    const user = requireUser(req);
    const booking = await bookingService.createBooking(req.body as CreateBookingInput, user);
    sendResponse(res, 201, "Tickets booked successfully", booking);
  },

  async getMine(req: Request, res: Response) {
    const user = requireUser(req);
    const bookings = await bookingService.getMyBookings(user.id);
    sendResponse(res, 200, "Bookings retrieved successfully", bookings);
  },

  async cancel(req: Request, res: Response) {
    const user = requireUser(req);
    const booking = await bookingService.cancelBooking(getIdParam(req.params), user);
    sendResponse(res, 200, "Booking cancelled successfully", booking);
  },
};
