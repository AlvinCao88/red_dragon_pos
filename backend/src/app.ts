import { timingSafeEqual, createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { Database } from './db/database';
import { ApiError } from './errors';
import { createComponent, saveCombo, setComponentPrice } from './combos';
import * as menu from './menu';
import * as orders from './orders';
import { asId } from './validate';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** Everyone on the restaurant Wi-Fi can reach this server, so staff share a PIN. */
function requirePin(pin: string) {
  const failures = new Map<string, { count: number; resetAt: number }>();
  return (request: Request, _response: Response, next: NextFunction) => {
    const address = request.ip ?? '';
    const now = Date.now();
    const record = failures.get(address);
    if (record && record.resetAt > now && record.count >= 10) throw new ApiError(429, 'too_many_attempts');

    // Sent URI-encoded, because headers cannot carry every character.
    const supplied = request.get('x-pos-pin');
    if (supplied === undefined) throw new ApiError(401, 'pin_required');
    if (!timingSafeEqual(digest(supplied), digest(encodeURIComponent(pin)))) {
      const count = record && record.resetAt > now ? record.count + 1 : 1;
      failures.set(address, { count, resetAt: now + 60_000 });
      throw new ApiError(401, 'wrong_pin');
    }
    failures.delete(address);
    next();
  };
}

/** The Expo dev server runs on port 8081 of the same machine; allow only that. */
function allowDevServer(request: Request, response: Response, next: NextFunction) {
  const origin = request.get('origin');
  if (origin && URL.canParse(origin)) {
    const { hostname, port } = new URL(origin);
    if (port === '8081' && hostname === request.hostname) {
      response.set({
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Headers': 'content-type, x-pos-pin',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
        Vary: 'Origin',
      });
      if (request.method === 'OPTIONS') {
        response.sendStatus(204);
        return;
      }
    }
  }
  next();
}

export function createApp(db: Database, options: { pin: string; webDirectory?: string }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' });
  });

  const api = express.Router();
  api.use(allowDevServer, requirePin(options.pin));
  const id = (request: Request, name = 'id') => asId(Number(request.params[name]));

  api.get('/session', (_request, response) => response.json({ ok: true }));

  api.get('/menu', (_request, response) => response.json(menu.getMenu(db)));
  api.post('/products', (request, response) => {
    menu.createProduct(db, request.body);
    response.status(201).json(menu.getMenu(db));
  });
  api.put('/products/:id', (request, response) => {
    menu.updateProduct(db, id(request), request.body);
    response.json(menu.getMenu(db));
  });
  api.put('/products/:id/availability', (request, response) => {
    menu.setAvailability(db, id(request), request.body);
    response.json(menu.getMenu(db));
  });
  api.delete('/products/:id', (request, response) => {
    menu.archiveProduct(db, id(request));
    response.json(menu.getMenu(db));
  });
  api.post('/components', (request, response) => {
    createComponent(db, request.body);
    response.status(201).json(menu.getMenu(db));
  });
  api.put('/components/:id', (request, response) => {
    setComponentPrice(db, id(request), request.body);
    response.json(menu.getMenu(db));
  });
  api.post('/combos', (request, response) => {
    const { variantId, choice } = saveCombo(db, request.body);
    response.json({ variantId, choice, menu: menu.getMenu(db) });
  });
  api.put('/modifiers/:id', (request, response) => {
    menu.updateModifier(db, id(request), request.body);
    response.json(menu.getMenu(db));
  });

  api.get('/orders', (_request, response) => response.json(orders.listOrders(db)));
  api.post('/orders', (request, response) => response.status(201).json(orders.createOrder(db, request.body)));
  api.get('/orders/:id', (request, response) => response.json(orders.getOrder(db, id(request))));
  api.post('/orders/:id/items', (request, response) => response.json(orders.addItems(db, id(request), request.body)));
  api.post('/orders/:id/pay', (request, response) => response.json(orders.payOrder(db, id(request), request.body)));
  api.post('/orders/:id/void', (request, response) => response.json(orders.voidOrder(db, id(request))));
  api.post('/orders/:id/items/:itemId/void', (request, response) =>
    response.json(orders.voidItem(db, id(request), id(request, 'itemId'))),
  );
  api.get('/kitchen', (_request, response) => response.json(orders.listKitchen(db)));
  api.post('/orders/:id/done', (request, response) => response.json(orders.setItemsDone(db, id(request), request.body)));
  api.get('/summary', (_request, response) => response.json(orders.getSummary(db)));

  app.use('/api', api);
  if (options.webDirectory && existsSync(options.webDirectory)) app.use(express.static(options.webDirectory));

  app.use((_request, _response, next) => next(new ApiError(404, 'not_found')));
  app.use((error: unknown, _request: Request, response: Response, _next: NextFunction) => {
    if (error instanceof ApiError) {
      response.status(error.status).json({ error: error.code });
      return;
    }
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      response.status(status).json({ error: 'invalid_request' });
      return;
    }
    console.error(error);
    response.status(500).json({ error: 'server_error' });
  });
  return app;
}
