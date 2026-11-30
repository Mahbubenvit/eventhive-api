export type UserRole = "attendee" | "organizer";
export type BookingStatus = "confirmed" | "cancelled";

/** What we put inside the JWT and attach to req.user */
export interface AuthUser {
  id: number;
  role: UserRole;
}
