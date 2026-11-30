import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import { idParamSchema } from "../../utils/common.schema.js";
import { bookingController } from "./booking.controller.js";
import { createBookingSchema } from "./booking.validation.js";

const router = Router();

// Every booking route requires a valid token
router.use(authenticate);

router.post(
  "/",
  authorize("attendee", "organizer"),
  validate({ body: createBookingSchema }),
  bookingController.create,
);
router.get("/", bookingController.getMine);
router.patch("/:id/cancel", validate({ params: idParamSchema }), bookingController.cancel);

export const bookingRoutes = router;
