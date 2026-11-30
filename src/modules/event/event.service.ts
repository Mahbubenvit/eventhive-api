import { withTransaction } from "../../config/db.js";
import { AppError } from "../../utils/AppError.js";
import type { AuthUser } from "../../types/index.js";
import { eventRepository, type EventRow } from "./event.repository.js";
import type { CreateEventInput, UpdateEventInput } from "./event.validation.js";

const EVENT_NOT_FOUND = "Event not found";
const NOT_OWNER = "You can only modify events that you organize";

/** Rule order for :id endpoints: exists (404) → owns it (403). */
function assertOwner(event: EventRow | null, user: AuthUser): asserts event is EventRow {
  if (!event) throw AppError.notFound(EVENT_NOT_FOUND);
  if (user.role !== "organizer" || event.organizer_id !== user.id) {
    throw AppError.forbidden(NOT_OWNER);
  }
}

export const eventService = {
  createEvent(input: CreateEventInput, organizerId: number) {
    // organizer_id comes from the verified JWT, never from the request body
    return eventRepository.create(input, organizerId);
  },

  getEvents(search?: string) {
    const term = search?.trim();
    return eventRepository.findAll(term || undefined);
  },

  async getEventById(id: number) {
    const row = await eventRepository.findByIdWithOrganizer(id);
    if (!row) throw AppError.notFound(EVENT_NOT_FOUND);

    const { organizer_name, organizer_email, ...event } = row;
    return {
      id: event.id,
      title: event.title,
      description: event.description,
      category: event.category,
      date: event.date,
      location: event.location,
      total_seats: event.total_seats,
      available_seats: event.available_seats,
      price: event.price,
      organizer_id: event.organizer_id,
      organizer: { id: event.organizer_id, name: organizer_name, email: organizer_email },
      created_at: event.created_at,
      updated_at: event.updated_at,
    };
  },

  updateEvent(id: number, input: UpdateEventInput, user: AuthUser) {
    return withTransaction(async (client) => {
      // FOR UPDATE: no booking can change the seat count while we recalculate it
      const event = await eventRepository.findByIdForUpdate(id, client);
      assertOwner(event, user);

      let availableSeats: number | undefined;
      if (input.total_seats !== undefined) {
        const sold = await eventRepository.countTicketsSold(id, client);
        availableSeats = input.total_seats - sold;
        if (availableSeats < 0) {
          throw AppError.badRequest(
            `total_seats cannot be lower than the ${sold} ticket(s) already sold for this event`,
          );
        }
      }

      return eventRepository.update(id, input, availableSeats, client);
    });
  },

  deleteEvent(id: number, user: AuthUser) {
    return withTransaction(async (client) => {
      // Lock so a booking can't sneak in between the check and the delete
      const event = await eventRepository.findByIdForUpdate(id, client);
      assertOwner(event, user);

      if (await eventRepository.hasConfirmedBookings(id, client)) {
        throw AppError.badRequest("Cannot delete an event that has confirmed bookings");
      }

      // Cancelled bookings go with it via ON DELETE CASCADE
      await eventRepository.delete(id, client);
    });
  },
};
