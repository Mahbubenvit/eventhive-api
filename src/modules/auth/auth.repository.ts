import { pool, type Queryable } from "../../config/db.js";
import type { UserRole } from "../../types/index.js";

export interface PublicUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: Date;
  updated_at: Date;
}

export interface UserWithPassword extends PublicUser {
  password: string;
}

// Never SELECT * on users: the password hash must be opted into explicitly.
const PUBLIC_COLUMNS = "id, name, email, role, created_at, updated_at";

export const authRepository = {
  async findByEmailWithPassword(email: string, db: Queryable = pool) {
    const { rows } = await db.query<UserWithPassword>(
      `SELECT ${PUBLIC_COLUMNS}, password FROM users WHERE LOWER(email) = LOWER($1)`,
      [email],
    );
    return rows[0] ?? null;
  },

  async emailExists(email: string, db: Queryable = pool) {
    const { rowCount } = await db.query("SELECT 1 FROM users WHERE LOWER(email) = LOWER($1)", [email]);
    return (rowCount ?? 0) > 0;
  },

  async create(
    data: { name: string; email: string; passwordHash: string; role: UserRole },
    db: Queryable = pool,
  ) {
    const { rows } = await db.query<PublicUser>(
      `INSERT INTO users (name, email, password, role)
       VALUES ($1, $2, $3, $4)
       RETURNING ${PUBLIC_COLUMNS}`,
      [data.name, data.email, data.passwordHash, data.role],
    );
    return rows[0]!;
  },
};
