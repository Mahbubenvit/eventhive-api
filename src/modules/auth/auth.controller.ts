import type { Request, Response } from "express";
import { sendResponse } from "../../utils/sendResponse.js";
import { authService } from "./auth.service.js";
import type { LoginInput, SignupInput } from "./auth.validation.js";

// Controllers stay thin: read the (already validated) request, call the service, send the response.
// Express 5 forwards any thrown/rejected error to the error middleware — no try/catch needed.
export const authController = {
  async signup(req: Request, res: Response) {
    const user = await authService.signup(req.body as SignupInput);
    sendResponse(res, 201, "User registered successfully", user);
  },

  async login(req: Request, res: Response) {
    const result = await authService.login(req.body as LoginInput);
    sendResponse(res, 200, "Login successful", result);
  },
};
