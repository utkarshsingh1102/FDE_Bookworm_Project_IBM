import { Db, withTx } from '../../db/pool';

export interface Address {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  phoneCode: string;
  phone: string;
  line1: string;
  line2?: string | null;
  city: string;
  state: string;
  pin: string;
  country: string;
  isDefault: boolean;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mapAddress = (r: any): Address => ({
  id: r.id,
  firstName: r.first_name,
  lastName: r.last_name,
  email: r.email,
  phoneCode: r.phone_code,
  phone: r.phone,
  line1: r.line1,
  line2: r.line2,
  city: r.city,
  state: r.state,
  pin: r.pin,
  country: r.country,
  isDefault: r.is_default,
});

export async function listAddresses(db: Db, userId: number) {
  const { rows } = await db.query('SELECT * FROM addresses WHERE user_id = $1 ORDER BY is_default DESC, id ASC', [userId]);
  return { items: rows.map(mapAddress) };
}

export async function createAddress(userId: number, a: Omit<Address, 'id'>): Promise<Address> {
  return withTx(async (c) => {
    // serialise address writes per user so the "one default" invariant holds
    await c.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    const count = await c.query('SELECT COUNT(*)::int AS n FROM addresses WHERE user_id = $1', [userId]);
    const makeDefault = a.isDefault || count.rows[0].n === 0;
    if (makeDefault) await c.query('UPDATE addresses SET is_default = false WHERE user_id = $1 AND is_default', [userId]);
    const { rows } = await c.query(
      `INSERT INTO addresses (user_id, first_name, last_name, email, phone_code, phone, line1, line2, city, state, pin, country, is_default)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [userId, a.firstName, a.lastName, a.email, a.phoneCode, a.phone, a.line1, a.line2 ?? null, a.city, a.state, a.pin, a.country, makeDefault],
    );
    return mapAddress(rows[0]);
  });
}

