import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, bearer, login, registerUser, resetDb, shutdown } from './helpers';

beforeAll(resetDb);
afterAll(shutdown);

// Books bought in the demo history: orders 1-3
const BOUGHT_TITLES = [
  'The Art of Focus', 'The Midnight Hour', 'The Final Frontier', 'Joy of Minimalism',
  'Chai at Midnight', 'Beneath the Stars', 'Atomic Routines',
];

describe('recommendations', () => {
  it('requires authentication', async () => {
    expect((await api().get('/api/v1/recommendations')).status).toBe(401);
  });

  it('uses order history for the demo user and never recommends bought books', async () => {
    const token = await login();
    const res = await api().get('/api/v1/recommendations?limit=6').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.basedOn).toBe('ORDER_HISTORY');
    expect(res.body.items).toHaveLength(6);
    const titles = res.body.items.map((b: { title: string }) => b.title);
    for (const t of BOUGHT_TITLES) expect(titles).not.toContain(t);
    expect(new Set(titles).size).toBe(6);
  });

  it('prefers books sharing categories/authors with past purchases', async () => {
    const token = await login();
    const res = await api().get('/api/v1/recommendations?limit=3').set(bearer(token));
    const titles = res.body.items.map((b: { title: string }) => b.title);
    // history is heavy on self-help (Focus, Joy of Minimalism, Atomic Routines) - curated neighbours should surface
    expect(titles.some((t: string) => ['The Art of Learning', 'The Path to Success', 'Think Slow, Act Fast', 'Digital Minimalism for Readers'].includes(t))).toBe(true);
  });

  it('falls back to popular books for a member with no history', async () => {
    const { token } = await registerUser('fresh@example.com');
    const res = await api().get('/api/v1/recommendations').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.basedOn).toBe('POPULAR');
    expect(res.body.items).toHaveLength(6);
    expect(res.body.items[0].isBestseller).toBe(true);
  });

  it('validates limit', async () => {
    const token = await login();
    expect((await api().get('/api/v1/recommendations?limit=25').set(bearer(token))).status).toBe(400);
    expect((await api().get('/api/v1/recommendations?limit=0').set(bearer(token))).status).toBe(400);
  });

  it('home sections: personalised for the demo user, popular for guests and new members', async () => {
    const token = await login();
    const mine = await api().get('/api/v1/books/home').set(bearer(token));
    expect(mine.status).toBe(200);
    expect(mine.body.recommended).toHaveLength(3);
    const mineTitles = mine.body.recommended.map((b: { title: string }) => b.title);
    for (const t of BOUGHT_TITLES) expect(mineTitles).not.toContain(t);

    const { token: t2 } = await registerUser('fresh2@example.com');
    const fresh = await api().get('/api/v1/books/home').set(bearer(t2));
    expect(fresh.body.recommended).toHaveLength(3);
    const badToken = await api().get('/api/v1/books/home').set(bearer('nonsense'));
    expect(badToken.status).toBe(200); // optional auth: an invalid token is treated as a guest
  });
});
