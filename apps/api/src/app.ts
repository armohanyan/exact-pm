import path from 'node:path';
import { existsSync } from 'node:fs';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import { allowedOrigins, env, secureTransport, trustProxyOption } from './env';
import { loadSessionUser, type SessionClaims } from './lib/session';
import { errorHandler, forbidden } from './lib/http';
import { registerRoutes } from './routes';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export async function buildApp() {
  const app = Fastify({
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: env.NODE_ENV === 'production' ? 'info' : 'warn',
            // Never write session cookies or credentials to the logs.
            redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]'],
          },
    bodyLimit: 20 * 1024 * 1024,
    trustProxy: trustProxyOption(),
  });

  /* ── Security headers (CSP, frame, sniffing, referrer, HSTS on HTTPS) ── */
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        // Charts and toasts set inline style attributes.
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        fontSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        ...(secureTransport ? { upgradeInsecureRequests: [] } : {}),
      },
    },
    hsts: secureTransport ? { maxAge: 31_536_000, includeSubDomains: false } : false,
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  });

  await app.register(cors, { origin: allowedOrigins, credentials: true });
  await app.register(cookie);
  await app.register(jwt, { secret: env.JWT_SECRET, cookie: { cookieName: 'token', signed: false } });
  await app.register(multipart, { limits: { fileSize: 25 * 1024 * 1024, files: 1, fields: 20 } });
  // A generous global limit per user (or per IP when signed out); auth routes add stricter ones.
  await app.register(rateLimit, {
    global: env.NODE_ENV !== 'test',
    max: 600,
    timeWindow: '1 minute',
    hook: 'preHandler',
    keyGenerator: (req) => req.authUser?.id ?? req.ip,
  });

  // CSRF defence in depth (the cookie is already SameSite=Lax): state-changing requests must come from our own origin.
  app.addHook('onRequest', async (req) => {
    if (!UNSAFE_METHODS.has(req.method) || !req.url.startsWith('/api/')) return;
    const origin = req.headers.origin;
    if (!origin) return; // non-browser clients and same-origin navigations without Origin
    const host = req.headers.host;
    const sameHost = host && (origin === `http://${host}` || origin === `https://${host}`);
    if (!sameHost && !allowedOrigins.includes(origin)) throw forbidden('bad_origin');
  });

  // Attach the authenticated user (if any). The token must match the user's current token version,
  // so a password or admin-rights change signs out every older session.
  app.addHook('onRequest', async (req) => {
    req.authUser = undefined;
    if (!req.url.startsWith('/api/')) return;
    let claims: SessionClaims;
    try {
      claims = await req.jwtVerify<SessionClaims>();
    } catch {
      return;
    }
    req.authUser = await loadSessionUser(claims);
  });

  app.setErrorHandler(errorHandler);
  app.get('/api/health', { config: { rateLimit: false } }, async () => ({ ok: true }));
  await app.register(registerRoutes, { prefix: '/api' });

  // Production: serve the built SPA from the same origin.
  if (env.WEB_DIST && existsSync(env.WEB_DIST)) {
    await app.register(fastifyStatic, {
      root: path.resolve(env.WEB_DIST),
      wildcard: false,
      setHeaders: (reply, filePath) => {
        // Vite adds a content hash to bundle names, so those can be cached for good; index.html must always be fresh.
        reply.header('Cache-Control', filePath.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
      },
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/')) return reply.status(404).send({ error: 'not_found' });
      return reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    });
  }
  return app;
}
