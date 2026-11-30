import { pool, type Queryable } from "../../config/db.js";
import type { BookingStatus } from "../../types/index.js";

export interface BookingRow {
  id: number;
  event_id: number;
  attendee_id: number;
  tickets_booked: number;
  total_price: string;
  status: BookingStatus;
  created_at: Date;
  updated_at: Date;
}

const BOOKING_COLUMNS =
  "id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at";

export const bookingRepository = {
  /** total_price is computed in SQL with NUMERIC math, so 0.1 * 3 is exactly 0.30 */
  async create(
    data: { eventId: number; attendeeId: number; ticketsBooked: number; unitPrice: string },
    db: Queryable = pool,
  ) {
    const { rows } = await db.query<BookingRow>(
      `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
       VALUES ($1, $2, $3::int, $4::numeric * $3::int, 'confirmed')
       RETURNING ${BOOKING_COLUMNS}`,
      [data.eventId, data.attendeeId, data.ticketsBooked, data.unitPrice],
    );
    return rows[0]!;
  },

  async findById(id: number, db: Queryable = pool) {
    const { rows } = await db.query<BookingRow>(`SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1`, [id]);
    return rows[0] ?? null;
  },

  async findByIdForUpdate(id: number, db: Queryable) {
    const { rows } = await db.query<BookingRow>(
      `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1 FOR UPDATE`,
      [id],
    );
    return rows[0] ?? null;
  },

  async findByAttendee(attendeeId: number, db: Queryable = pool) {
    const { rows } = await db.query<{
      id: number;
      tickets_booked: number;
      total_price: string;
      status: BookingStatus;
      created_at: Date;
      event_id: number;
      event_title: string;
      event_date: Date;
      event_location: string;
    }>(
      `SELECT b.id, b.tickets_booked, b.total_price, b.status, b.created_at,
              e.id AS event_id, e.title AS event_title, e.date AS event_date, e.location AS event_location
       FROM bookings b
       JOIN events e ON e.id = b.event_id
       WHERE b.attendee_id = $1
       ORDER BY b.created_at DESC, b.id DESC`,
      [attendeeId],
    );
    return rows;
  },

  async markCancelled(id: number, db: Queryable = pool) {
    const { rows } = await db.query<BookingRow>(
      `UPDATE bookings SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1
       RETURNING ${BOOKING_COLUMNS}`,
      [id],
    );
    return rows[0]!;
  },

  /** delta < 0 takes seats, delta > 0 gives them back. CHECK constraint guards the range. */
  async adjustAvailableSeats(eventId: number, delta: number, db: Queryable = pool) {
    await db.query(
      `UPDATE events SET available_seats = available_seats + $1, updated_at = NOW() WHERE id = $2`,
      [delta, eventId],
    );
  },
};
