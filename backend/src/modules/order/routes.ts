import { Router } from 'express';
import { h } from '../../middleware/error';
import { requireAuth } from '../../middleware/auth';
import { idParam, parse } from '../../middleware/validate';
import { getPool } from '../../db/pool';
import { createOrderBody, listOrdersQuery } from './validators';
import * as svc from './service';

export const orderRouter = Router();
orderRouter.use('/orders', requireAuth);

orderRouter.get('/orders', h(async (req, res) => {
  res.json(await svc.listOrders(getPool(), req.userId as number, parse(listOrdersQuery, req.query)));
}));

orderRouter.post('/orders', h(async (req, res) => {
  res.status(201).json(await svc.createOrder(req.userId as number, parse(createOrderBody, req.body)));
}));

orderRouter.get('/orders/:id', h(async (req, res) => {
  res.json(await svc.getOrder(getPool(), req.userId as number, idParam(req.params.id)));
}));

orderRouter.post('/orders/:id/cancel', h(async (req, res) => {
  res.json(await svc.cancelOrder(req.userId as number, idParam(req.params.id)));
}));

orderRouter.post('/orders/:id/buy-again', h(async (req, res) => {
  res.json(await svc.buyAgain(req.userId as number, idParam(req.params.id)));
}));
