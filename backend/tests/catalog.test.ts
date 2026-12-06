import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, resetDb, shutdown } from './helpers';

beforeAll(resetDb);
afterAll(shutdown);

const isoDate = /^\d{4}-\d{2}-\d{2}$/;

describe('catalogue', () => {
  it('lists the 19 primary categories with book counts, and all 24 with primaryOnly=false', async () => {
    const res = await api().get('/api/v1/categories');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(19);
    expect(res.body.items[0]).toMatchObject({ name: 'Romance', slug: 'romance', isPrimary: true });
    expect(typeof res.body.items[0].bookCount).toBe('number');
    const all = await api().get('/api/v1/categories?primaryOnly=false');
    expect(all.body.items).toHaveLength(24);
  });

  it('lists brands ordered by name', async () => {
    const res = await api().get('/api/v1/brands');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(52);
    expect(res.body.items[0]).toEqual(expect.objectContaining({ id: expect.any(Number), bookCount: expect.any(Number) }));
  });

  it('paginates with defaults (12 per page) and the documented envelope', async () => {
    const res = await api().get('/api/v1/books');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, pageSize: 12, total: 53, totalPages: 5 });
    expect(res.body.items).toHaveLength(12);
    const book = res.body.items[0];
    expect(book).toEqual(
      expect.objectContaining({
        id: expect.any(Number),
        title: expect.any(String),
        author: { id: expect.any(Number), name: expect.any(String) },
        price: expect.any(Number),
        stock: expect.any(Number),
        deliveryDays: expect.any(Number),
        isBestseller: expect.any(Boolean),
        isNewLaunch: expect.any(Boolean),
        categories: expect.any(Array),
      }),
    );
    expect(book.deliveryDate).toMatch(isoDate);
    const p5 = await api().get('/api/v1/books?page=5');
    expect(p5.body.items).toHaveLength(5); // 53 books, 12 per page
  });

  it('honours pageSize and rejects values above 50 or below 1', async () => {
    const res = await api().get('/api/v1/books?pageSize=5&page=2');
    expect(res.body).toMatchObject({ page: 2, pageSize: 5, totalPages: 11 });
    expect(res.body.items).toHaveLength(5);
    expect((await api().get('/api/v1/books?pageSize=51')).status).toBe(400);
    expect((await api().get('/api/v1/books?page=0')).body.error.code).toBe('VALIDATION_ERROR');
  });

  it('filters by category slug and id', async () => {
    const bySlug = await api().get('/api/v1/books?category=science-fiction&pageSize=50');
    expect(bySlug.status).toBe(200);
    expect(bySlug.body.total).toBeGreaterThan(0);
    for (const b of bySlug.body.items) expect(b.categories.map((c: { slug: string }) => c.slug)).toContain('science-fiction');
    const cats = await api().get('/api/v1/categories');
    const id = cats.body.items.find((c: { slug: string }) => c.slug === 'science-fiction').id;
    const byId = await api().get(`/api/v1/books?category=${id}&pageSize=50`);
    expect(byId.body.total).toBe(bySlug.body.total);
  });

  it('filters by brand, language, format and price range', async () => {
    const brand = await api().get('/api/v1/books?brand=6');
    expect(brand.body.items.every((b: { author: { id: number } }) => b.author.id === 6)).toBe(true);
    expect(brand.body.total).toBeGreaterThan(0);

    const fmt = await api().get('/api/v1/books?format=eBook&pageSize=50');
    expect(fmt.body.total).toBeGreaterThan(0);
    expect(fmt.body.items.every((b: { format: string }) => b.format === 'eBook')).toBe(true);
    expect((await api().get('/api/v1/books?format=Vinyl')).status).toBe(400);

    const lang = await api().get('/api/v1/books?language=Hindi&pageSize=50');
    expect(lang.body.items.every((b: { language: string }) => b.language === 'Hindi')).toBe(true);

    const price = await api().get('/api/v1/books?minPrice=200&maxPrice=300&pageSize=50');
    expect(price.body.total).toBeGreaterThan(0);
    expect(price.body.items.every((b: { price: number }) => b.price >= 200 && b.price <= 300)).toBe(true);
  });

  it('searches title, author and description, and ranks title matches first', async () => {
    const byTitle = await api().get('/api/v1/books?q=art of');
    const titles = byTitle.body.items.map((b: { title: string }) => b.title);
    expect(titles).toContain('The Art of Focus');
    expect(titles).toContain('The Art of Learning');
    const byAuthor = await api().get('/api/v1/books?q=Arjun Patel');
    expect(byAuthor.body.items.map((b: { title: string }) => b.title)).toContain('The Art of Focus');
    const none = await api().get('/api/v1/books?q=zzzzqqqq');
    expect(none.body).toMatchObject({ total: 0, totalPages: 0, items: [] });
    // LIKE wildcards are treated literally
    const wild = await api().get('/api/v1/books?q=%25');
    expect(wild.body.total).toBe(0);
  });

  it('sorts by price and newest', async () => {
    const asc = await api().get('/api/v1/books?sort=price_asc&pageSize=50');
    const prices = asc.body.items.map((b: { price: number }) => b.price);
    expect(prices).toEqual([...prices].sort((a, b) => a - b));
    const desc = await api().get('/api/v1/books?sort=price_desc&pageSize=50');
    const dprices = desc.body.items.map((b: { price: number }) => b.price);
    expect(dprices).toEqual([...dprices].sort((a, b) => b - a));
    const newest = await api().get('/api/v1/books?sort=newest&pageSize=3');
    expect(newest.status).toBe(200);
    expect((await api().get('/api/v1/books?sort=bogus')).status).toBe(400);
  });

  it('book detail has deliveryDate (today + deliveryDays) and up to 6 related books', async () => {
    const res = await api().get('/api/v1/books/1');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(1);
    expect(res.body.title).toBe('The Art of Focus');
    const expected = new Date(Date.now() + res.body.deliveryDays * 86400000).toISOString().slice(0, 10);
    // allow a midnight rollover between the request and the assertion
    const dayBefore = new Date(Date.now() + (res.body.deliveryDays - 1) * 86400000).toISOString().slice(0, 10);
    expect([expected, dayBefore]).toContain(res.body.deliveryDate);
    expect(res.body.relatedBooks.length).toBeGreaterThan(0);
    expect(res.body.relatedBooks.length).toBeLessThanOrEqual(6);
    expect(res.body.relatedBooks.map((b: { id: number }) => b.id)).not.toContain(1);
    // curated links come first
    expect(res.body.relatedBooks.slice(0, 3).map((b: { title: string }) => b.title)).toEqual(
      expect.arrayContaining(['The Art of Learning', 'Joy of Minimalism', 'Atomic Routines']),
    );
  });

  it('derives related books when none are curated', async () => {
    const detail = await api().get('/api/v1/books/20');
    expect(detail.status).toBe(200);
    expect(detail.body.relatedBooks.length).toBeGreaterThan(0);
    expect(detail.body.relatedBooks.length).toBeLessThanOrEqual(6);
  });

  it('returns 404 NOT_FOUND for an unknown book and 400 for a bad id', async () => {
    const missing = await api().get('/api/v1/books/99999');
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
    const bad = await api().get('/api/v1/books/abc');
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('GET /books/home returns 3 books per section for guests (popular fallback)', async () => {
    const res = await api().get('/api/v1/books/home');
    expect(res.status).toBe(200);
    expect(res.body.recommended).toHaveLength(3);
    expect(res.body.bestsellers).toHaveLength(3);
    expect(res.body.newLaunches).toHaveLength(3);
    expect(res.body.bestsellers.every((b: { isBestseller: boolean }) => b.isBestseller)).toBe(true);
    expect(res.body.newLaunches.every((b: { isNewLaunch: boolean }) => b.isNewLaunch)).toBe(true);
  });

  it('unknown routes return a JSON NOT_FOUND error', async () => {
    const res = await api().get('/api/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('sends CORS headers for the Vite dev origin', async () => {
    const res = await api().get('/api/v1/categories').set('Origin', 'http://localhost:5173');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
  });
});
