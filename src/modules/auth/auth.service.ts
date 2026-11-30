import bcrypt from "bcrypt";
import jwt, { type SignOptions } from "jsonwebtoken";
import { env } from "../../config/env.js";
import { AppError } from "../../utils/AppError.js";
import type { AuthUser } from "../../types/index.js";
import { authRepository } from "./auth.repository.js";
import type { LoginInput, SignupInput } from "./auth.validation.js";

const SALT_ROUNDS = 10;
const INVALID_CREDENTIALS = "Invalid email or password";

// A real bcrypt hash used to keep login timing equal whether or not the email exists,
// so attackers can't discover registered emails by measuring response time.
const DUMMY_HASH = bcrypt.hashSync("timing-attack-dummy-password", SALT_ROUNDS);

function signToken(payload: AuthUser): string {
  return jwt.sign(payload, env.jwtSecret, {
    algorithm: "HS256",
    expiresIn: env.jwtExpiresIn as SignOptions["expiresIn"],
  });
}

export const authService = {
  async signup(input: SignupInput) {
    if (await authRepository.emailExists(input.email)) {
      throw AppError.conflict("Email is already registered");
    }

    const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

    // If two signups race past the check above, the UNIQUE index still
    // rejects the second one (pg 23505), which the error handler maps to 409.
    return authRepository.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role: input.role,
    });
  },

  async login(input: LoginInput) {
    const user = await authRepository.findByEmailWithPassword(input.email);
    const passwordOk = await bcrypt.compare(input.password, user?.password ?? DUMMY_HASH);

    if (!user || !passwordOk) {
      throw AppError.unauthorized(INVALID_CREDENTIALS);
    }

    const token = signToken({ id: user.id, role: user.role });

    return {
      token,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  },
};
