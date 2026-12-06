import { Router } from 'express';
import { h } from '../../middleware/error';
import { requireAuth } from '../../middleware/auth';
import { parse } from '../../middleware/validate';
import { paymentBody } from './validators';
import * as svc from './service';

export const paymentRouter = Router();
paymentRouter.use('/payments', requireAuth);

paymentRouter.get('/payments/methods', h(async (req, res) => {
  res.json(await svc.listMethods(req.userId as number));
}));

paymentRouter.post('/payments', h(async (req, res) => {
  res.status(201).json(await svc.pay(req.userId as number, parse(paymentBody, req.body)));
}));
