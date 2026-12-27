import path from 'node:path';
import { existsSync } from 'node:fs';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { env } from './env';
import { errorHandler } from './lib/http';
import { registerRoutes } from './routes';

export async function buildApp() {
  const app = Fastify({
    logger: env.NODE_ENV === 'test' ? false : { level: env.NODE_ENV === 'production' ? 'info' : 'warn' },
    bodyLimit: 20 * 1024 * 1024,
  });

  await app.register(cors, { origin: env.WEB_ORIGIN.split(','), credentials: true });
  await app.register(cookie);
  await app.register(jwt, { secret: env.JWT_SECRET, cookie: { cookieName: 'token', signed: false } });
  await app.register(multipart, { limits: { fileSize: 25 * 1024 * 1024 } });
  await app.register(rateLimit, { global: false });

  // Attach the authenticated user (if any) to every request.
  app.addHook('onRequest', async (req) => {
    try {
      const payload = await req.jwtVerify<{ sub: string; org: string; adm: boolean; name: string; loc: string }>();
      req.authUser = { id: payload.sub, orgId: payload.org, isOrgAdmin: payload.adm, name: payload.name, locale: payload.loc };
    } catch {
      req.authUser = undefined;
    }
  });

  app.setErrorHandler(errorHandler);
  app.get('/api/health', async () => ({ ok: true }));
  await app.register(registerRoutes, { prefix: '/api' });

  // Production: serve the built SPA from the same origin.
  if (env.WEB_DIST && existsSync(env.WEB_DIST)) {
    await app.register(fastifyStatic, { root: path.resolve(env.WEB_DIST), wildcard: false });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.status(404).send({ error: 'not_found' });
      return reply.sendFile('index.html');
    });
  }
  return app;
}
