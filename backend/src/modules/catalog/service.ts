import { Db } from '../../db/pool';
import { datePlusDays, pageMeta } from '../../utils/format';

export interface CategoryRef {
  id: number;
  name: string;
  slug: string;
}

export interface Book {
  id: number;
  title: string;
  author: { id: number; name: string };
  description: string;
  price: number;
  language: string;
  format: string;
  coverImageUrl: string;
  stock: number;
  deliveryDays: number;
  deliveryDate: string;
  isBestseller: boolean;
  isNewLaunch: boolean;
  categories: CategoryRef[];
}

const BOOK_SELECT = `
  SELECT b.id, b.title, b.description, b.price, b.language, b.format, b.cover_image_url, b.stock,
         b.delivery_days, b.is_bestseller, b.is_new_launch,
         a.id AS author_id, a.name AS author_name,
         COALESCE((SELECT json_agg(json_build_object('id', c.id, 'name', c.name, 'slug', c.slug)
                                   ORDER BY c.is_primary DESC, c.sort_order, c.id)
                   FROM book_categories bc JOIN categories c ON c.id = bc.category_id
                   WHERE bc.book_id = b.id), '[]'::json) AS categories
  FROM books b JOIN authors a ON a.id = b.author_id`;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapBook(r: any): Book {
  return {
    id: r.id,
    title: r.title,
    author: { id: r.author_id, name: r.author_name },
    description: r.description,
    price: r.price,
    language: r.language,
    format: r.format,
    coverImageUrl: r.cover_image_url,
    stock: r.stock,
    deliveryDays: r.delivery_days,
    deliveryDate: datePlusDays(r.delivery_days),
    isBestseller: r.is_bestseller,
    isNewLaunch: r.is_new_launch,
    categories: r.categories,
  };
}

/** Loads books by id, preserving the order of `ids`; missing ids are skipped. */
export async function getBooksByIds(db: Db, ids: number[]): Promise<Book[]> {
  if (ids.length === 0) return [];
  const { rows } = await db.query(`${BOOK_SELECT} WHERE b.id = ANY($1::int[])`, [ids]);
  const byId = new Map<number, Book>(rows.map((r) => [r.id, mapBook(r)]));
  return ids.map((id) => byId.get(id)).filter((b): b is Book => b !== undefined);
}

export async function getBook(db: Db, id: number): Promise<Book | null> {
  const books = await getBooksByIds(db, [id]);
  return books[0] ?? null;
}

export async function listCategories(db: Db, primaryOnly: boolean) {
  const { rows } = await db.query(
    `SELECT c.id, c.name, c.slug, c.is_primary, COUNT(bc.book_id)::int AS book_count
     FROM categories c LEFT JOIN book_categories bc ON bc.category_id = c.id
     WHERE ($1::boolean = false OR c.is_primary)
     GROUP BY c.id ORDER BY c.sort_order, c.id`,
    [primaryOnly],
  );
  return {
    items: rows.map((r) => ({ id: r.id, name: r.name, slug: r.slug, isPrimary: r.is_primary, bookCount: r.book_count })),
  };
}

export async function listBrands(db: Db) {
  const { rows } = await db.query(
    `SELECT a.id, a.name, COUNT(b.id)::int AS book_count
     FROM authors a LEFT JOIN books b ON b.author_id = a.id
     GROUP BY a.id ORDER BY a.name, a.id`,
  );
  return { items: rows.map((r) => ({ id: r.id, name: r.name, bookCount: r.book_count })) };
}

export interface BookFilters {
  q?: string;
  category?: string;
  brand?: number;
  language?: string;
  format?: string;
  minPrice?: number;
  maxPrice?: number;
  sort: 'relevance' | 'price_asc' | 'price_desc' | 'newest';
  page: number;
  pageSize: number;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (m) => `\\${m}`);

export async function searchBooks(db: Db, f: BookFilters) {
  const where: string[] = [];
  const params: unknown[] = [];
  const p = (v: unknown) => {
    params.push(v);
    return `$${params.length}`;
  };

  let qLike: string | undefined;
  let qExact: string | undefined;
  if (f.q) {
    qExact = f.q.toLowerCase();
    qLike = `%${escapeLike(f.q)}%`;
    const ph = p(qLike);
    where.push(`(b.title ILIKE ${ph} OR a.name ILIKE ${ph} OR b.description ILIKE ${ph})`);
  }
  if (f.category) {
    if (/^[0-9]+$/.test(f.category)) {
      where.push(`EXISTS (SELECT 1 FROM book_categories bc WHERE bc.book_id = b.id AND bc.category_id = ${p(Number(f.category))})`);
    } else {
      where.push(
        `EXISTS (SELECT 1 FROM book_categories bc JOIN categories c ON c.id = bc.category_id
                 WHERE bc.book_id = b.id AND c.slug = ${p(f.category.toLowerCase())})`,
      );
    }
  }
  if (f.brand !== undefined) where.push(`b.author_id = ${p(f.brand)}`);
  if (f.language) where.push(`lower(b.language) = ${p(f.language.toLowerCase())}`);
  if (f.format) where.push(`b.format = ${p(f.format)}::book_format`);
  if (f.minPrice !== undefined) where.push(`b.price >= ${p(f.minPrice)}`);
  if (f.maxPrice !== undefined) where.push(`b.price <= ${p(f.maxPrice)}`);
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const filterParams = [...params]; // the count query only binds filter parameters

  let orderSql: string;
  switch (f.sort) {
    case 'price_asc':
      orderSql = 'b.price ASC, b.id ASC';
      break;
    case 'price_desc':
      orderSql = 'b.price DESC, b.id ASC';
      break;
    case 'newest':
      orderSql = 'b.published_at DESC, b.id DESC';
      break;
    default:
      if (qExact !== undefined && qLike !== undefined) {
        const exact = p(qExact);
        const like = p(qLike);
        const starts = p(`${escapeLike(f.q as string)}%`);
        orderSql = `CASE WHEN lower(b.title) = ${exact} THEN 0
                         WHEN b.title ILIKE ${starts} THEN 1
                         WHEN b.title ILIKE ${like} THEN 2
                         WHEN a.name ILIKE ${like} THEN 3
                         ELSE 4 END, b.is_bestseller DESC, b.id ASC`;
      } else {
        orderSql = 'b.is_bestseller DESC, b.id ASC';
      }
  }

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS n FROM books b JOIN authors a ON a.id = b.author_id ${whereSql}`,
    filterParams,
  );
  const total: number = countRes.rows[0].n;

  const limit = p(f.pageSize);
  const offset = p((f.page - 1) * f.pageSize);
  const idRes = await db.query(
    `SELECT b.id FROM books b JOIN authors a ON a.id = b.author_id ${whereSql}
     ORDER BY ${orderSql} LIMIT ${limit} OFFSET ${offset}`,
    params,
  );
  const items = await getBooksByIds(db, idRes.rows.map((r) => r.id));
  return { items, ...pageMeta(total, f.page, f.pageSize) };
}

/** Up to 6 related books: curated first, then same primary category, then same author. */
export async function relatedBooks(db: Db, bookId: number, limit = 6): Promise<Book[]> {
  const { rows } = await db.query(
    `WITH me AS (SELECT id, author_id FROM books WHERE id = $1),
     cand AS (
       SELECT rb.related_book_id AS id, 0 AS tier, 0 AS score
         FROM related_books rb WHERE rb.book_id = $1
       UNION ALL
       SELECT b.id, 1 AS tier, -COUNT(*)::int AS score
         FROM books b
         JOIN book_categories bc ON bc.book_id = b.id
         JOIN book_categories mine ON mine.category_id = bc.category_id AND mine.book_id = $1
         JOIN categories c ON c.id = bc.category_id AND c.is_primary
        WHERE b.id <> $1
        GROUP BY b.id
       UNION ALL
       SELECT b.id, 2 AS tier, 0 AS score FROM books b, me WHERE b.author_id = me.author_id AND b.id <> $1
     )
     SELECT id FROM (SELECT id, MIN(tier) AS tier, MIN(score) AS score FROM cand GROUP BY id) x
     ORDER BY tier, score, id LIMIT $2`,
    [bookId, limit],
  );
  return getBooksByIds(db, rows.map((r) => r.id));
}

/** Popular = bestsellers first, then most units sold, in stock only. */
export async function popularBooks(db: Db, limit: number, excludeIds: number[] = []): Promise<Book[]> {
  const { rows } = await db.query(
    `SELECT b.id FROM books b
     LEFT JOIN (SELECT oi.book_id, SUM(oi.quantity) AS sold
                FROM order_items oi JOIN orders o ON o.id = oi.order_id AND o.status <> 'CANCELLED'
                GROUP BY oi.book_id) s ON s.book_id = b.id
     WHERE b.stock > 0 AND NOT (b.id = ANY($2::int[]))
     ORDER BY b.is_bestseller DESC, COALESCE(s.sold, 0) DESC, b.id ASC
     LIMIT $1`,
    [limit, excludeIds],
  );
  return getBooksByIds(db, rows.map((r) => r.id));
}

export interface Recommendations {
  basedOn: 'ORDER_HISTORY' | 'POPULAR';
  items: Book[];
}

export async function recommend(db: Db, userId: number | undefined, limit: number): Promise<Recommendations> {
  if (userId !== undefined) {
    const boughtRes = await db.query(
      `SELECT DISTINCT oi.book_id FROM order_items oi JOIN orders o ON o.id = oi.order_id
       WHERE o.user_id = $1 AND o.status <> 'CANCELLED'`,
      [userId],
    );
    const bought: number[] = boughtRes.rows.map((r) => r.book_id);
    if (bought.length > 0) {
      const { rows } = await db.query(
        `WITH cat_aff AS (
           SELECT category_id, COUNT(*) AS w FROM book_categories WHERE book_id = ANY($1::int[]) GROUP BY category_id),
         auth_aff AS (
           SELECT author_id, COUNT(*) AS w FROM books WHERE id = ANY($1::int[]) GROUP BY author_id)
         SELECT b.id,
           COALESCE((SELECT SUM(ca.w) FROM book_categories bc JOIN cat_aff ca ON ca.category_id = bc.category_id
                     WHERE bc.book_id = b.id), 0)
           + 2 * COALESCE((SELECT w FROM auth_aff aa WHERE aa.author_id = b.author_id), 0) AS score
         FROM books b
         WHERE NOT (b.id = ANY($1::int[])) AND b.stock > 0
         ORDER BY score DESC, b.is_bestseller DESC, b.id ASC
         LIMIT $2`,
        [bought, limit],
      );
      const scored = rows.filter((r) => Number(r.score) > 0).map((r) => r.id as number);
      const items = await getBooksByIds(db, scored);
      if (items.length < limit) {
        const filler = await popularBooks(db, limit - items.length, [...bought, ...scored]);
        items.push(...filler);
      }
      return { basedOn: 'ORDER_HISTORY', items };
    }
  }
  return { basedOn: 'POPULAR', items: await popularBooks(db, limit) };
}

export async function homeSections(db: Db, userId: number | undefined, size = 3) {
  const [rec, best, fresh] = await Promise.all([
    recommend(db, userId, size),
    db.query('SELECT id FROM books WHERE is_bestseller AND stock > 0 ORDER BY id ASC LIMIT $1', [size]),
    db.query('SELECT id FROM books WHERE is_new_launch ORDER BY published_at DESC, id DESC LIMIT $1', [size]),
  ]);
  const [bestsellers, newLaunches] = await Promise.all([
    getBooksByIds(db, best.rows.map((r) => r.id)),
    getBooksByIds(db, fresh.rows.map((r) => r.id)),
  ]);
  return { recommended: rec.items, bestsellers, newLaunches };
}
