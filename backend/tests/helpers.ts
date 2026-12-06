import request from 'supertest';
import { createApp } from '../src/app';
import { closePool, getPool } from '../src/db/pool';
import { reseed } from '../src/db/migrate';

export const app = createApp();
export const api = () => request(app);

export const DEMO = { email: 'demo@bookworm.test', password: 'Password123!' };

export const resetDb = () => reseed(process.env.DATABASE_URL as string);
export const shutdown = () => closePool();
export const sql = (text: string, params: unknown[] = []) => getPool().query(text, params);

export async function login(creds = DEMO): Promise<string> {
  const res = await api().post('/api/v1/auth/login').send(creds);
  if (res.status !== 200) throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.token as string;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function registerUser(email: string, name = 'Test User', password = 'Password123!') {
  const res = await api().post('/api/v1/auth/register').send({ name, email, password });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return { token: res.body.token as string, user: res.body.user };
}

export async function addToCart(token: string, bookId: number, quantity = 1) {
  return api().post('/api/v1/cart/items').set(bearer(token)).send({ bookId, quantity });
}

export async function checkout(token: string, body: Record<string, unknown> = {}) {
  return api().post('/api/v1/orders').set(bearer(token)).send({ addressId: 1, ...body });
}

export const GOOD_CARD = { cardNumber: '4111-1111-1111-1111', nameOnCard: 'Demo Reader', expiry: '12/2035', cvv: '123' };
export const DECLINED_CARD = { ...GOOD_CARD, cardNumber: '4000 0000 0000 0000' };
