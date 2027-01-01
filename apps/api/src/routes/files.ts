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
import { badRequest, notFound, parse, zId } from '../lib/http';
import { z } from 'zod';

const uploadDir = path.resolve(env.DATA_DIR, 'uploads');
mkdirSync(uploadDir, { recursive: true });

const ALLOWED = /^(image\/(png|jpe?g|webp|heic|gif)|application\/pdf|application\/vnd\.openxmlformats-officedocument\..+|application\/vnd\.ms-excel|text\/csv|application\/octet-stream|image\/vnd\.dwg|application\/acad)$/;

/** Content sniffing for the types a browser could render: the bytes must match the declared type. */
const SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  'application/pdf': (b) => b.subarray(0, 5).toString('latin1') === '%PDF-',
  'image/png': (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/jpg': (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  'image/gif': (b) => b.subarray(0, 4).toString('latin1') === 'GIF8',
  'image/webp': (b) => b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP',
};
/** Only these are shown in the browser; everything else is always downloaded. */
const INLINE = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp']);

const zQuery = z.object({
  entity: z.string().regex(/^[a-z_]{1,40}$/).optional(),
  entityId: zId.optional(),
});

/** Keep the original name for display, without control characters or path parts. */
const cleanName = (name: string) =>
  path
    .basename(name.replaceAll('\\', '/'))
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .slice(0, 200) || 'file';

/** Attachments: site photos (Վ-5), defect photos (checklist "fail" requires a photo), drawings (Վ-7). */
export default async function fileRoutes(app: FastifyInstance) {
  app.post('/projects/:projectId/files', { preHandler: projectGuard(null) }, async (req) => {
    const ctx = ctxOf(req);
    const q = parse(zQuery, req.query);
    const file = await req.file();
    if (!file) throw badRequest('no_file');
    if (!ALLOWED.test(file.mimetype)) throw badRequest('file_type_not_allowed', file.mimetype);
    const buf = await file.toBuffer();
    if (buf.length === 0) throw badRequest('no_file');
    const sniff = SIGNATURES[file.mimetype];
    if (sniff && !sniff(buf)) throw badRequest('file_type_not_allowed', file.mimetype);
    const fileName = cleanName(file.filename);
    const ext = path.extname(fileName).toLowerCase();
    const key = `${randomUUID()}${/^\.[a-z0-9]{1,8}$/.test(ext) ? ext : ''}`;
    await writeFile(path.join(uploadDir, key), buf);
    const [a] = await db
      .insert(attachments)
      .values({
        projectId: ctx.project.id,
        entity: q.entity ?? 'misc',
        entityId: q.entityId ?? null,
        fileName,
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
    const q = parse(zQuery, req.query);
    const conds = [eq(attachments.projectId, ctx.project.id)];
    if (q.entity) conds.push(eq(attachments.entity, q.entity));
    if (q.entityId) conds.push(eq(attachments.entityId, q.entityId));
    return db.select().from(attachments).where(and(...conds));
  });

  app.get('/projects/:projectId/files/:id', { preHandler: projectGuard(null) }, async (req, reply) => {
    const ctx = ctxOf(req);
    const { id } = parse(z.object({ id: zId }), req.params);
    const [a] = await db.select().from(attachments).where(and(eq(attachments.id, id), eq(attachments.projectId, ctx.project.id)));
    if (!a) throw notFound();
    const inline = INLINE.has(a.mime);
    reply.header('Content-Type', inline ? a.mime : 'application/octet-stream');
    reply.header('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(a.fileName)}`);
    // A stored file never runs scripts or loads anything, even if opened directly.
    reply.header('Content-Security-Policy', "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; object-src 'self'; frame-ancestors 'self'");
    reply.header('Cache-Control', 'private, max-age=3600');
    return reply.send(createReadStream(path.join(uploadDir, a.storageKey)));
  });
}
