import { z } from 'zod';
import { pageQuery } from '../catalog/validators';

export const createOrderBody = z.object({
  addressId: z.number().int().min(1),
  giftPointsToRedeem: z.number().int().min(0).default(0),
  couponCode: z.string().trim().max(30).nullable().optional(),
});

export const listOrdersQuery = z.object({
  ...pageQuery,
  status: z.enum(['PLACED', 'PAID', 'SHIPPED', 'DELIVERED', 'CANCELLED']).optional(),
});
