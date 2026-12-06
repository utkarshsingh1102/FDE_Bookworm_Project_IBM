import bcrypt from 'bcryptjs';
import { config } from '../../config';
import { Db, getPool } from '../../db/pool';
import { AppError, unauthorized } from '../../errors';
import { signToken } from '../../middleware/auth';

export interface User {
  id: number;
  email: string;
  name: string;
  giftPoints: number;
  walletBalance: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mapUser = (r: any): User => ({
  id: r.id,
  email: r.email,
  name: r.name,
  giftPoints: r.gift_points,
  walletBalance: r.wallet_balance,
});

export async function getUser(db: Db, id: number): Promise<User | null> {
  const { rows } = await db.query('SELECT id, email, name, gift_points, wallet_balance FROM users WHERE id = $1', [id]);
  return rows[0] ? mapUser(rows[0]) : null;
}

export async function register(input: { name: string; email: string; password: string }) {
  const db = getPool();
  const existing = await db.query('SELECT 1 FROM users WHERE lower(email) = $1', [input.email]);
  if (existing.rowCount) throw new AppError(409, 'EMAIL_TAKEN', 'Email is already registered');
  const hash = await bcrypt.hash(input.password, config.bcryptRounds);
  try {
    const { rows } = await db.query(
      `INSERT INTO users (email, password_hash, name) VALUES ($1, $2, $3)
       RETURNING id, email, name, gift_points, wallet_balance`,
      [input.email, hash, input.name],
    );
    const user = mapUser(rows[0]);
    await db.query('INSERT INTO carts (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING', [user.id]);
    return { token: signToken(user.id), user };
  } catch (err) {
    if ((err as { code?: string }).code === '23505') throw new AppError(409, 'EMAIL_TAKEN', 'Email is already registered');
    throw err;
  }
}

// Valid bcrypt hash used to keep login timing similar when the email is unknown.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 4);

export async function login(input: { email: string; password: string }) {
  const { rows } = await getPool().query(
    'SELECT id, email, name, gift_points, wallet_balance, password_hash FROM users WHERE lower(email) = $1',
    [input.email],
  );
  const row = rows[0];
  const ok = await bcrypt.compare(input.password, row ? row.password_hash : DUMMY_HASH);
  if (!row || !ok) throw unauthorized('Invalid email or password');
  return { token: signToken(row.id), user: mapUser(row) };
}
