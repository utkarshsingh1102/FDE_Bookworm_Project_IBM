import { z } from 'zod';

const intQ = z.coerce.number().int();
const boolQ = z.enum(['true', 'false']).transform((v) => v === 'true');

export const pageQuery = {
  page: intQ.min(1).default(1),
  pageSize: intQ.min(1).max(50).default(12),
};

export const listBooksQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().min(1).optional(),
  brand: intQ.min(1).optional(),
  language: z.string().trim().min(1).optional(),
  format: z.enum(['Paperback', 'Hard Cover', 'eBook']).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.enum(['relevance', 'price_asc', 'price_desc', 'newest']).default('relevance'),
  ...pageQuery,
});

export const categoriesQuery = z.object({ primaryOnly: boolQ.default('true') });

export const recommendationsQuery = z.object({ limit: intQ.min(1).max(24).default(6) });
