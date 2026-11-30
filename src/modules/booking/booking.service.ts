import { withTransaction } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";
import type { AuthUser } from "../../types/index.js";
import { eventRepository } from "../event/event.repository.js";
import { bookingRepository } from "./booking.repository.js";
import type { CreateBookingInput } from "./booking.validation.js";

const hasStarted = (date: Date) => date.getTime() <= Date.now();

export const bookingService = {
  createBooking(input: CreateBookingInput, user: AuthUser) {
    return withTransaction(async (client) => {
      // Row lock: concurrent bookings for the same event queue up here,
      // so two requests can never both grab the last seat.
      const event = await eventRepository.findByIdForUpdate(input.event_id, client);

      if (!event) throw AppError.notFound("Event not found");
      if (event.organizer_id === user.id) {
        throw AppError.forbidden("Organizers cannot book tickets for their own events");
      }
      if (hasStarted(event.date)) {
        throw AppError.badRequest("Cannot book tickets for an event that has already passed");
      }
      if (event.available_seats < input.tickets_booked) {
        throw AppError.badRequest("Insufficient available seats for this event");
      }

      await bookingRepository.adjustAvailableSeats(event.id, -input.tickets_booked, client);

      return bookingRepository.create(
        {
          eventId: event.id,
          attendeeId: user.id,
          ticketsBooked: input.tickets_booked,
          unitPrice: event.price,
        },
        client,
      );
    });
  },

  async getMyBookings(userId: number) {
    const rows = await bookingRepository.findByAttendee(userId);
    return rows.map((r) => ({
      id: r.id,
      event: {
        id: r.event_id,
        title: r.event_title,
        date: r.event_date,
        location: r.event_location,
      },
      tickets_booked: r.tickets_booked,
      total_price: r.total_price,
      status: r.status,
      created_at: r.created_at,
    }));
  },

  async cancelBooking(bookingId: number, user: AuthUser) {
    // Quick unlocked read for the 404/403 checks and to learn the event id
    const existing = await bookingRepository.findById(bookingId);
    if (!existing) throw AppError.notFound("Booking not found");
    if (existing.attendee_id !== user.id) {
      throw AppError.forbidden("You can only cancel your own bookings");
    }

    return withTransaction(async (client) => {
      // Lock order is always event → booking (same as create/delete) to avoid deadlocks
      const event = await eventRepository.findByIdForUpdate(existing.event_id, client);
      const booking = await bookingRepository.findByIdForUpdate(bookingId, client);
      if (!booking || !event) throw AppError.notFound("Booking not found");

      if (booking.status === "cancelled") {
        throw AppError.conflict("Booking is already cancelled");
      }
      if (hasStarted(event.date)) {
        throw AppError.badRequest("Cannot cancel a booking after the event has started");
      }

      await bookingRepository.adjustAvailableSeats(event.id, booking.tickets_booked, client);
      return bookingRepository.markCancelled(booking.id, client);
    });
  },
};
