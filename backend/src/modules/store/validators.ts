import { z } from 'zod';

const qty = z.number().int().min(1).max(20);

export const addCartItemBody = z.object({
  bookId: z.number().int().min(1),
  quantity: qty.default(1),
});

export const updateCartItemBody = z.object({ quantity: qty });

export const replaceCartBody = z.object({
  items: z.array(z.object({ bookId: z.number().int().min(1), quantity: qty })).max(50),
  couponCode: z.string().trim().max(30).nullable().optional(),
});

export const addressBody = z.object({
  firstName: z.string().trim().min(1).max(80),
  lastName: z.string().trim().min(1).max(80),
  email: z.string().trim().email('Must be a valid email').max(255),
  phoneCode: z.string().trim().regex(/^\+[0-9]{1,5}$/, 'Must look like +91').default('+91'),
  phone: z.string().trim().regex(/^[0-9]{7,15}$/, 'Must be 7 to 15 digits'),
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).nullable().optional(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().min(1).max(100),
  pin: z.string().trim().regex(/^[0-9]{4,10}$/, 'Must be 4 to 10 digits'),
  country: z.string().trim().min(1).max(80).default('India'),
  isDefault: z.boolean().default(false),
});
