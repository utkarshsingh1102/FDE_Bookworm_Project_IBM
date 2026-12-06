import { signToken } from '../src/middleware/auth';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEMO, api, bearer, login, resetDb, shutdown, sql } from './helpers';

beforeAll(resetDb);
afterAll(shutdown);

describe('auth', () => {
  it('GET /health works', async () => {
    const res = await api().get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok' });
  });

  it('registers a user, hashing the password, and returns token + user', async () => {
    const res = await api().post('/api/v1/auth/register').send({ name: 'Asha Rao', email: 'Asha@Example.com', password: 'Sup3rSecret!' });
    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toMatchObject({ email: 'asha@example.com', name: 'Asha Rao', giftPoints: 0, walletBalance: 0 });
    expect(Number.isInteger(res.body.user.id)).toBe(true);
    const { rows } = await sql('SELECT password_hash FROM users WHERE id = $1', [res.body.user.id]);
    expect(rows[0].password_hash).not.toContain('Sup3rSecret!');
    expect(rows[0].password_hash.startsWith('$2')).toBe(true);
  });

  it('rejects a duplicate email (case-insensitive) with 409 EMAIL_TAKEN', async () => {
    const res = await api().post('/api/v1/auth/register').send({ name: 'Other', email: 'ASHA@example.com', password: 'Sup3rSecret!' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  it('validates registration input', async () => {
    const res = await api().post('/api/v1/auth/register').send({ name: '', email: 'not-an-email', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    const fields = res.body.error.details.map((d: { field: string }) => d.field).sort();
    expect(fields).toEqual(['email', 'name', 'password']);
  });

  it('rejects malformed JSON with 400 VALIDATION_ERROR', async () => {
    const res = await api().post('/api/v1/auth/login').set('Content-Type', 'application/json').send('{bad');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs the demo user in and /auth/me returns points and wallet', async () => {
    const res = await api().post('/api/v1/auth/login').send(DEMO);
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({ id: 1, email: 'demo@bookworm.test', name: 'Demo Reader', giftPoints: 500, walletBalance: 1000 });
    const me = await api().get('/api/v1/auth/me').set(bearer(res.body.token));
    expect(me.status).toBe(200);
    expect(me.body).toEqual(res.body.user);
  });

  it('rejects a wrong password and an unknown email with 401 UNAUTHORIZED', async () => {
    const bad = await api().post('/api/v1/auth/login').send({ email: DEMO.email, password: 'WrongPassword1' });
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe('UNAUTHORIZED');
    const unknown = await api().post('/api/v1/auth/login').send({ email: 'nobody@bookworm.test', password: 'Password123!' });
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.code).toBe('UNAUTHORIZED');
  });

  it('/auth/me requires a valid token', async () => {
    const none = await api().get('/api/v1/auth/me');
    expect(none.status).toBe(401);
    expect(none.body.error.code).toBe('UNAUTHORIZED');
    const bad = await api().get('/api/v1/auth/me').set(bearer('garbage.token.value'));
    expect(bad.status).toBe(401);
  });

  it('new members can log in with the password they registered', async () => {
    const token = await login({ email: 'asha@example.com', password: 'Sup3rSecret!' });
    expect(token).toBeTruthy();
  });

  it('a validly signed token for a user that no longer exists is a 401 on every protected route (not a 500)', async () => {
    const token = signToken(987654);
    for (const path of ['/api/v1/auth/me', '/api/v1/cart', '/api/v1/addresses', '/api/v1/orders', '/api/v1/gift-points']) {
      const res = await api().get(path).set(bearer(token));
      expect(res.status, path).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    }
  });
});
