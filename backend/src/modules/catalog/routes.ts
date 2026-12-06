import { Router } from 'express';
import { h } from '../../middleware/error';
import { optionalAuth, requireAuth } from '../../middleware/auth';
import { idParam, parse } from '../../middleware/validate';
import { getPool } from '../../db/pool';
import { notFound } from '../../errors';
import { categoriesQuery, listBooksQuery, recommendationsQuery } from './validators';
import * as svc from './service';

export const catalogRouter = Router();

catalogRouter.get(
  '/categories',
  h(async (req, res) => {
    const { primaryOnly } = parse(categoriesQuery, req.query);
    res.json(await svc.listCategories(getPool(), primaryOnly));
  }),
);

catalogRouter.get(
  '/brands',
  h(async (_req, res) => {
    res.json(await svc.listBrands(getPool()));
  }),
);

catalogRouter.get(
  '/books',
  h(async (req, res) => {
    const filters = parse(listBooksQuery, req.query);
    res.json(await svc.searchBooks(getPool(), filters));
  }),
);

// Must be registered before /books/:id
catalogRouter.get(
  '/books/home',
  optionalAuth,
  h(async (req, res) => {
    res.json(await svc.homeSections(getPool(), req.userId));
  }),
);

catalogRouter.get(
  '/books/:id',
  h(async (req, res) => {
    const id = idParam(req.params.id);
    const db = getPool();
    const book = await svc.getBook(db, id);
    if (!book) throw notFound('Book not found');
    res.json({ ...book, relatedBooks: await svc.relatedBooks(db, id) });
  }),
);

catalogRouter.get(
  '/recommendations',
  requireAuth,
  h(async (req, res) => {
    const { limit } = parse(recommendationsQuery, req.query);
    res.json(await svc.recommend(getPool(), req.userId, limit));
  }),
);
