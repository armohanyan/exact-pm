import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { createReadStream, mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import type { FastifyInstance } from 'fastify';
import { and, eq } from 'drizzle-orm';
import { db } from '../db/client';
import { attachments } from '../db/schema';
import { env } from '../env';
import { ctxOf, projectGuard } from '../lib/access';
import { badRequest, notFound } from '../lib/http';

const uploadDir = path.resolve(env.DATA_DIR, 'uploads');
mkdirSync(uploadDir, { recursive: true });

const ALLOWED = /^(image\/(png|jpe?g|webp|heic|gif)|application\/pdf|application\/vnd\.openxmlformats-officedocument\..+|application\/vnd\.ms-excel|text\/csv|application\/octet-stream|image\/vnd\.dwg|application\/acad)$/;

/** Attachments: site photos (Վ-5), defect photos (checklist "fail" requires a photo), drawings (Վ-7). */
export default async function fileRoutes(app: FastifyInstance) {
  app.post('/projects/:projectId/files', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    const q = req.query as { entity?: string; entityId?: string };
    const file = await req.file();
    if (!file) throw badRequest('no_file');
    if (!ALLOWED.test(file.mimetype)) throw badRequest('file_type_not_allowed', file.mimetype);
    const buf = await file.toBuffer();
    const key = `${randomUUID()}${path.extname(file.filename).slice(0, 10)}`;
    await writeFile(path.join(uploadDir, key), buf);
    const [a] = await db
      .insert(attachments)
      .values({
        projectId: ctx.project.id,
        entity: q.entity ?? 'misc',
        entityId: q.entityId && /^[0-9a-f-]{36}$/.test(q.entityId) ? q.entityId : null,
        fileName: file.filename,
        mime: file.mimetype,
        size: buf.length,
        storageKey: key,
        uploadedBy: ctx.user.id,
      })
      .returning();
    return a;
  });

  app.get('/projects/:projectId/files', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    const q = req.query as { entity?: string; entityId?: string };
    const conds = [eq(attachments.projectId, ctx.project.id)];
    if (q.entity) conds.push(eq(attachments.entity, q.entity));
    if (q.entityId) conds.push(eq(attachments.entityId, q.entityId));
    return db.select().from(attachments).where(and(...conds));
  });

  app.get('/projects/:projectId/files/:id', { preHandler: projectGuard(null) }, async (req, reply) => {
    const ctx = ctxOf(req);
    const { id } = req.params as { id: string };
    const [a] = await db.select().from(attachments).where(and(eq(attachments.id, id), eq(attachments.projectId, ctx.project.id)));
    if (!a) throw notFound();
    reply.header('Content-Type', a.mime);
    reply.header('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(a.fileName)}`);
    return reply.send(createReadStream(path.join(uploadDir, a.storageKey)));
  });
}
