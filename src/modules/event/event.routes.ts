import { Router } from "express";
import { authenticate, authorize } from "../../middleware/auth.middleware.js";
import { validate } from "../../middleware/validate.middleware.js";
import { idParamSchema } from "../../utils/common.schema.js";
import { eventController } from "./event.controller.js";
import { createEventSchema, listEventsQuerySchema, updateEventSchema } from "./event.validation.js";

const router = Router();

// Public
router.get("/", validate({ query: listEventsQuerySchema }), eventController.getAll);
router.get("/:id", validate({ params: idParamSchema }), eventController.getById);

// Organizer only: 401 (no token) → 403 (wrong role) → 400 (bad body)
router.post(
  "/",
  authenticate,
  authorize("organizer"),
  validate({ body: createEventSchema }),
  eventController.create,
);

// Owner only. No authorize() here on purpose: the spec requires 404 (event missing)
// to be checked BEFORE 403 (not the owner), so ownership is checked in the service.
router.patch(
  "/:id",
  authenticate,
  validate({ params: idParamSchema, body: updateEventSchema }),
  eventController.update,
);
router.delete("/:id", authenticate, validate({ params: idParamSchema }), eventController.remove);

export const eventRoutes = router;
