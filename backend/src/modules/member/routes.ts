import { Router } from 'express';
import { h } from '../../middleware/error';
import { requireAuth } from '../../middleware/auth';
import { parse } from '../../middleware/validate';
import { getPool } from '../../db/pool';
import { unauthorized } from '../../errors';
import { loginBody, registerBody } from './validators';
import * as svc from './service';

export const memberRouter = Router();

memberRouter.post(
  '/auth/register',
  h(async (req, res) => {
    res.status(201).json(await svc.register(parse(registerBody, req.body)));
  }),
);

memberRouter.post(
  '/auth/login',
  h(async (req, res) => {
    res.json(await svc.login(parse(loginBody, req.body)));
  }),
);

memberRouter.get(
  '/auth/me',
  requireAuth,
  h(async (req, res) => {
    const user = await svc.getUser(getPool(), req.userId as number);
    if (!user) throw unauthorized('Account no longer exists');
    res.json(user);
  }),
);
