import cors from 'cors';
import express from 'express';
import { config } from './config';
import { errorHandler, notFoundHandler } from './middleware/error';
import { catalogRouter } from './modules/catalog/routes';
import { memberRouter } from './modules/member/routes';
import { orderRouter } from './modules/order/routes';
import { paymentRouter } from './modules/payment/routes';
import { storeRouter } from './modules/store/routes';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: config.corsOrigins, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'] }));
  app.use(express.json({ limit: '100kb' }));

  if (process.env.NODE_ENV !== 'test') {
    // method, path (no query string, no body) and status only - never request bodies
    app.use((req, res, next) => {
      const start = Date.now();
      res.on('finish', () => console.log(`${req.method} ${req.originalUrl.split("?")[0]} ${res.statusCode} ${Date.now() - start}ms`));
      next();
    });
  }

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const api = express.Router();
  api.use(memberRouter);
  api.use(catalogRouter);
  api.use(storeRouter);
  api.use(orderRouter);
  api.use(paymentRouter);
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
