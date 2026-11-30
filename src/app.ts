import express, { type Request, type Response } from "express";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { bookingRoutes } from "./modules/booking/booking.routes.js";
import { eventRoutes } from "./modules/event/event.routes.js";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1); // behind Render/Railway's proxy
app.use(express.json({ limit: "100kb" }));

app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({ success: true, message: "EventHive API is running", data: null });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/events", eventRoutes);
app.use("/api/v1/bookings", bookingRoutes);

// Must be registered last
app.use(notFoundHandler);
app.use(errorHandler);
