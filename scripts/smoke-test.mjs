// End-to-end smoke test for all 10 endpoints.
// Usage: BASE_URL=http://localhost:5000 node scripts/smoke-test.mjs
const BASE = (process.env.BASE_URL || "http://localhost:5000") + "/api/v1";
const uid = Date.now();
let pass = 0;
let fail = 0;

async function call(method, path, { body, token, raw } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (token) headers.Authorization = raw ? token : `Bearer ${token}`;
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}

function check(name, res, status, extra = () => true) {
  const ok = res.status === status && extra(res.body);
  ok ? pass++ : fail++;
  console.log(`${ok ? "✅" : "❌"} ${name} → ${res.status}${ok ? "" : "  " + JSON.stringify(res.body)}`);
}

const keys = (o) => Object.keys(o).sort().join(",");

// ---------- Auth ----------
const orgEmail = `org${uid}@eventhive.com`;
const attEmail = `att${uid}@eventhive.com`;

let r = await call("POST", "/auth/signup", {
  body: { name: "Sarah Connor", email: orgEmail, password: "securePassword123", role: "organizer" },
});
check("signup organizer", r, 201, (b) =>
  b.success && b.message === "User registered successfully" && b.data.role === "organizer" &&
  keys(b.data) === "created_at,email,id,name,role,updated_at");

r = await call("POST", "/auth/signup", { body: { name: "John", email: attEmail, password: "secret123" } });
check("signup default role = attendee", r, 201, (b) => b.data.role === "attendee");

r = await call("POST", "/auth/signup", { body: { name: "X", email: attEmail.toUpperCase(), password: "secret123" } });
check("signup duplicate email (case-insensitive)", r, 409);

r = await call("POST", "/auth/signup", { body: { name: "X", email: "bad", password: "1", role: "admin" } });
check("signup validation", r, 400, (b) => b.success === false && Array.isArray(b.errors) && b.errors[0].field);

r = await call("POST", "/auth/signup", { body: "{not json" });
check("malformed JSON", r, 400);

r = await call("POST", "/auth/login", { body: { email: orgEmail, password: "wrong" } });
check("login wrong password", r, 401, (b) => b.message === "Invalid email or password");
const wrongPwMsg = r.body.message;
r = await call("POST", "/auth/login", { body: { email: "nobody@x.com", password: "wrong" } });
check("login unknown email (same message)", r, 401, (b) => b.message === wrongPwMsg);

r = await call("POST", "/auth/login", { body: {} });
check("login validation", r, 400);

r = await call("POST", "/auth/login", { body: { email: orgEmail, password: "securePassword123" } });
check("login organizer", r, 200, (b) =>
  b.message === "Login successful" && b.data.token && keys(b.data.user) === "email,id,name,role");
const orgToken = r.body.data.token;
const orgId = r.body.data.user.id;

const attToken = (await call("POST", "/auth/login", { body: { email: attEmail, password: "secret123" } })).body.data.token;

// second organizer (to test booking someone else's event / non-owner edits)
await call("POST", "/auth/signup", { body: { name: "Org2", email: `org2${uid}@x.com`, password: "secret123", role: "organizer" } });
const org2Token = (await call("POST", "/auth/login", { body: { email: `org2${uid}@x.com`, password: "secret123" } })).body.data.token;

// ---------- Events ----------
const eventBody = {
  title: `TypeScript Advanced Architecture ${uid}`,
  description: "Deep dive into enterprise TS patterns and modular design.",
  category: "tech",
  date: "2027-12-10T10:00:00.000Z",
  location: "Dhaka Tech Hub",
  total_seats: 50,
  price: 1500.0,
};

r = await call("POST", "/events", { body: eventBody });
check("create event no token", r, 401);
r = await call("POST", "/events", { body: eventBody, token: "garbage.token.here" });
check("create event invalid token", r, 401);
r = await call("POST", "/events", { body: eventBody, token: attToken });
check("create event as attendee", r, 403);
r = await call("POST", "/events", { body: { ...eventBody, total_seats: 0 }, token: orgToken });
check("create event validation", r, 400);

r = await call("POST", "/events", { body: { ...eventBody, organizer_id: 999 }, token: orgToken });
check("create event (Bearer)", r, 201, (b) =>
  b.message === "Event created successfully" && b.data.available_seats === 50 &&
  b.data.price === "1500.00" && b.data.organizer_id === orgId &&
  b.data.date === "2027-12-10T10:00:00.000Z" &&
  keys(b.data) === "available_seats,category,created_at,date,description,id,location,organizer_id,price,title,total_seats,updated_at");
const eventId = r.body.data.id;

r = await call("POST", "/events", { body: { ...eventBody, title: `Past event ${uid}`, date: "2020-01-01T00:00:00.000Z", total_seats: 5, price: 10 }, token: orgToken, raw: true });
check("create event (raw token header)", r, 201);
const pastEventId = r.body.data.id;

r = await call("GET", "/events");
check("list events", r, 200, (b) => Array.isArray(b.data) && b.data[0].id === pastEventId && b.message === "Events retrieved successfully");

r = await call("GET", `/events?search=${encodeURIComponent("ADVANCED architecture " + uid)}`);
check("search events (ILIKE)", r, 200, (b) => b.data.length === 1 && b.data[0].id === eventId);

r = await call("GET", "/events?search=zzz_no_match_%_" + uid);
check("search no match → []", r, 200, (b) => Array.isArray(b.data) && b.data.length === 0);

r = await call("GET", `/events/${eventId}`);
check("get event by id (with organizer)", r, 200, (b) =>
  b.message === "Event retrieved successfully" &&
  keys(b.data.organizer) === "email,id,name" && b.data.organizer.email === orgEmail);

r = await call("GET", "/events/abc");
check("get event invalid id", r, 400);
r = await call("GET", "/events/999999");
check("get event not found", r, 404);

// ---------- Bookings ----------
r = await call("POST", "/bookings", { body: { event_id: eventId, tickets_booked: 2 } });
check("book no token", r, 401);
r = await call("POST", "/bookings", { body: { event_id: eventId, tickets_booked: 0 }, token: attToken });
check("book validation", r, 400, (b) => b.errors?.[0]?.field === "tickets_booked" && b.errors[0].message === "Must be at least 1");
r = await call("POST", "/bookings", { body: { event_id: 999999, tickets_booked: 1 }, token: attToken });
check("book unknown event", r, 404);
r = await call("POST", "/bookings", { body: { event_id: eventId, tickets_booked: 1 }, token: orgToken });
check("organizer books own event", r, 403);
r = await call("POST", "/bookings", { body: { event_id: pastEventId, tickets_booked: 1 }, token: attToken });
check("book past event", r, 400);
r = await call("POST", "/bookings", { body: { event_id: eventId, tickets_booked: 51 }, token: attToken });
check("book more than available", r, 400, (b) => b.message === "Insufficient available seats for this event");

r = await call("POST", "/bookings", { body: { event_id: eventId, tickets_booked: 2 }, token: attToken });
check("book tickets", r, 201, (b) =>
  b.message === "Tickets booked successfully" && b.data.total_price === "3000.00" &&
  b.data.status === "confirmed" &&
  keys(b.data) === "attendee_id,created_at,event_id,id,status,tickets_booked,total_price,updated_at");
const bookingId = r.body.data.id;

r = await call("POST", "/bookings", { body: { event_id: eventId, tickets_booked: 8 }, token: org2Token });
check("other organizer books event", r, 201);
const org2BookingId = r.body.data.id;

r = await call("GET", `/events/${eventId}`);
check("seats decremented (50-10=40)", r, 200, (b) => b.data.available_seats === 40);

r = await call("GET", "/bookings", { token: attToken });
check("my bookings", r, 200, (b) =>
  b.data.length === 1 && keys(b.data[0]) === "created_at,event,id,status,tickets_booked,total_price" &&
  keys(b.data[0].event) === "date,id,location,title");

r = await call("GET", "/bookings", { token: orgToken });
check("organizer bookings empty", r, 200, (b) => Array.isArray(b.data) && b.data.length === 0);

// ---------- Update / Delete event ----------
r = await call("PATCH", `/events/${eventId}`, { body: { title: "Hack" }, token: org2Token });
check("update not owner", r, 403);
r = await call("PATCH", `/events/${eventId}`, { body: { title: "Hack" }, token: attToken });
check("update as attendee", r, 403);
r = await call("PATCH", "/events/999999", { body: { title: "x" }, token: attToken });
check("update not found (404 before 403)", r, 404);
r = await call("PATCH", `/events/${eventId}`, { body: {}, token: orgToken });
check("update empty body", r, 400);
r = await call("PATCH", `/events/${eventId}`, { body: { total_seats: 9 }, token: orgToken });
check("update total_seats below sold (10)", r, 400);

r = await call("PATCH", `/events/${eventId}`, { body: { title: "TypeScript Masterclass", total_seats: 60 }, token: orgToken });
check("update event (60 - 10 sold = 50)", r, 200, (b) =>
  b.message === "Event updated successfully" && b.data.total_seats === 60 &&
  b.data.available_seats === 50 && b.data.title === "TypeScript Masterclass" &&
  b.data.updated_at !== b.data.created_at);

r = await call("PATCH", `/events/${eventId}`, { body: { price: 2000 }, token: orgToken });
check("update price only, seats unchanged", r, 200, (b) => b.data.price === "2000.00" && b.data.available_seats === 50);

r = await call("DELETE", `/events/${eventId}`, { token: orgToken });
check("delete with confirmed bookings", r, 400);
r = await call("DELETE", `/events/${eventId}`, { token: org2Token });
check("delete not owner", r, 403);
r = await call("DELETE", "/events/999999", { token: orgToken });
check("delete not found", r, 404);

// ---------- Cancel ----------
r = await call("PATCH", `/bookings/${bookingId}/cancel`, { token: org2Token });
check("cancel someone else's booking", r, 403);
r = await call("PATCH", "/bookings/999999/cancel", { token: attToken });
check("cancel not found", r, 404);
r = await call("PATCH", "/bookings/abc/cancel", { token: attToken });
check("cancel invalid id", r, 400);

r = await call("PATCH", `/bookings/${bookingId}/cancel`, { token: attToken });
check("cancel booking", r, 200, (b) =>
  b.message === "Booking cancelled successfully" && b.data.status === "cancelled" &&
  b.data.total_price === "3000.00");
r = await call("PATCH", `/bookings/${bookingId}/cancel`, { token: attToken });
check("cancel again", r, 409);

r = await call("GET", `/events/${eventId}`);
check("seats restored (50+2=52)", r, 200, (b) => b.data.available_seats === 52);

await call("PATCH", `/bookings/${org2BookingId}/cancel`, { token: org2Token });
r = await call("DELETE", `/events/${eventId}`, { token: orgToken });
check("delete event (only cancelled bookings)", r, 200, (b) => b.message === "Event deleted successfully" && b.data === null);
r = await call("GET", `/events/${eventId}`);
check("deleted event gone", r, 404);

// ---------- Concurrency: last seats ----------
const small = (await call("POST", "/events", { body: { ...eventBody, title: `Tiny ${uid}`, total_seats: 3 }, token: orgToken })).body.data;
const results = await Promise.all(
  Array.from({ length: 10 }, () => call("POST", "/bookings", { body: { event_id: small.id, tickets_booked: 1 }, token: attToken })),
);
const ok = results.filter((x) => x.status === 201).length;
r = await call("GET", `/events/${small.id}`);
check(`10 parallel bookings for 3 seats → ${ok} succeeded`, r, 200, (b) => ok === 3 && b.data.available_seats === 0);

r = await call("GET", "/nope");
check("unknown route", r, 404, (b) => b.success === false);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
