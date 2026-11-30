import { pool, type Queryable } from "../../config/db.js";
import type { CreateEventInput, UpdateEventInput } from "./event.validation.js";

export interface EventRow {
  id: number;
  title: string;
  description: string;
  category: string;
  date: Date;
  location: string;
  total_seats: number;
  available_seats: number;
  price: string; // pg returns NUMERIC as string → "1500.00" (exact, no float rounding)
  organizer_id: number;
  created_at: Date;
  updated_at: Date;
}

const EVENT_COLUMNS = `id, title, description, category, date, location,
  total_seats, available_seats, price, organizer_id, created_at, updated_at`;

/**
 * Whitelist of columns PATCH may touch. Column names come from THIS map,
 * never from the request, so only values (as $n params) carry user input.
 */
const UPDATABLE_COLUMNS = {
  title: "title",
  description: "description",
  category: "category",
  date: "date",
  location: "location",
  total_seats: "total_seats",
  price: "price",
} as const satisfies Record<keyof UpdateEventInput, string>;

/** Escape LIKE wildcards so a search for "100%" matches literally. */
function escapeLike(term: string): string {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export const eventRepository = {
  async create(data: CreateEventInput, organizerId: number, db: Queryable = pool) {
    const { rows } = await db.query<EventRow>(
      `INSERT INTO events
         (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
       VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $8)
       RETURNING ${EVENT_COLUMNS}`,
      [
        data.title,
        data.description,
        data.category,
        data.date,
        data.location,
        data.total_seats,
        data.price,
        organizerId,
      ],
    );
    return rows[0]!;
  },

  async findAll(search?: string, db: Queryable = pool) {
    if (search) {
      const pattern = `%${escapeLike(search)}%`;
      const { rows } = await db.query<EventRow>(
        `SELECT ${EVENT_COLUMNS} FROM events
         WHERE title ILIKE $1 ESCAPE '\\' OR description ILIKE $1 ESCAPE '\\'
         ORDER BY created_at DESC, id DESC`,
        [pattern],
      );
      return rows;
    }
    const { rows } = await db.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events ORDER BY created_at DESC, id DESC`,
    );
    return rows;
  },

  async findById(id: number, db: Queryable = pool) {
    const { rows } = await db.query<EventRow>(`SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1`, [id]);
    return rows[0] ?? null;
  },

  /** Locks the event row until the transaction ends. Serializes seat changes. */
  async findByIdForUpdate(id: number, db: Queryable) {
    const { rows } = await db.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
      [id],
    );
    return rows[0] ?? null;
  },

  async findByIdWithOrganizer(id: number, db: Queryable = pool) {
    const { rows } = await db.query<
      EventRow & { organizer_name: string; organizer_email: string }
    >(
      `SELECT e.id, e.title, e.description, e.category, e.date, e.location,
              e.total_seats, e.available_seats, e.price, e.organizer_id,
              e.created_at, e.updated_at,
              u.name  AS organizer_name,
              u.email AS organizer_email
       FROM events e
       JOIN users u ON u.id = e.organizer_id
       WHERE e.id = $1`,
      [id],
    );
    return rows[0] ?? null;
  },

  /** Sum of tickets in CONFIRMED bookings (cancelled ones gave their seats back). */
  async countTicketsSold(eventId: number, db: Queryable = pool) {
    const { rows } = await db.query<{ sold: number }>(
      `SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
       FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
      [eventId],
    );
    return rows[0]?.sold ?? 0;
  },

  async hasConfirmedBookings(eventId: number, db: Queryable = pool) {
    const { rowCount } = await db.query(
      `SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed' LIMIT 1`,
      [eventId],
    );
    return (rowCount ?? 0) > 0;
  },

  /** Builds `SET col = $n, ...` from only the provided fields. */
  async update(
    id: number,
    data: UpdateEventInput,
    availableSeats: number | undefined,
    db: Queryable = pool,
  ) {
    const setClauses: string[] = [];
    const values: unknown[] = [];

    for (const key of Object.keys(UPDATABLE_COLUMNS) as (keyof UpdateEventInput)[]) {
      const value = data[key];
      if (value === undefined) continue;
      values.push(value);
      setClauses.push(`${UPDATABLE_COLUMNS[key]} = $${values.length}`);
    }

    if (availableSeats !== undefined) {
      values.push(availableSeats);
      setClauses.push(`available_seats = $${values.length}`);
    }

    setClauses.push("updated_at = NOW()");
    values.push(id);

    const { rows } = await db.query<EventRow>(
      `UPDATE events SET ${setClauses.join(", ")}
       WHERE id = $${values.length}
       RETURNING ${EVENT_COLUMNS}`,
      values,
    );
    return rows[0]!;
  },

  async delete(id: number, db: Queryable = pool) {
    await db.query("DELETE FROM events WHERE id = $1", [id]);
  },
};
