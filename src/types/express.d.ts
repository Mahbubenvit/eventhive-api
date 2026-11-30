import type { AuthUser } from "./index.js";

// Express's Request has no `user` property. Augment it once, globally,
// so `req.user` type-checks everywhere under strict mode.
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export {};
