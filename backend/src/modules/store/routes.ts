import { Router } from 'express';
import { h } from '../../middleware/error';
import { requireAuth } from '../../middleware/auth';
import { idParam, parse } from '../../middleware/validate';
import { getPool } from '../../db/pool';
import { addCartItemBody, addressBody, replaceCartBody, updateCartItemBody } from './validators';
import * as cart from './cart.service';
import * as addr from './address.service';

export const storeRouter = Router();

storeRouter.use(['/cart', '/addresses', '/gift-points'], requireAuth);

// ---- cart
storeRouter.get('/cart', h(async (req, res) => {
  res.json(await cart.getCart(getPool(), req.userId as number));
}));

storeRouter.put('/cart', h(async (req, res) => {
  res.json(await cart.replaceCart(req.userId as number, parse(replaceCartBody, req.body)));
}));

storeRouter.delete('/cart', h(async (req, res) => {
  res.json(await cart.clearCart(req.userId as number));
}));

storeRouter.post('/cart/items', h(async (req, res) => {
  const { bookId, quantity } = parse(addCartItemBody, req.body);
  res.status(201).json(await cart.addItem(req.userId as number, bookId, quantity));
}));

storeRouter.patch('/cart/items/:bookId', h(async (req, res) => {
  const bookId = idParam(req.params.bookId, 'bookId');
  const { quantity } = parse(updateCartItemBody, req.body);
  res.json(await cart.setQuantity(req.userId as number, bookId, quantity));
}));

storeRouter.delete('/cart/items/:bookId', h(async (req, res) => {
  res.json(await cart.removeItem(req.userId as number, idParam(req.params.bookId, 'bookId')));
}));

// ---- addresses
storeRouter.get('/addresses', h(async (req, res) => {
  res.json(await addr.listAddresses(getPool(), req.userId as number));
}));

storeRouter.post('/addresses', h(async (req, res) => {
  res.status(201).json(await addr.createAddress(req.userId as number, parse(addressBody, req.body)));
}));

// ---- gift points
storeRouter.get('/gift-points', h(async (req, res) => {
  const { rows } = await getPool().query('SELECT gift_points FROM users WHERE id = $1', [req.userId]);
  res.json({ balance: rows[0]?.gift_points ?? 0, pointValueInr: 1, earnRule: '1 point for every INR 100 paid' });
}));
