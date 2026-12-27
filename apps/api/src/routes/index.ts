import type { FastifyInstance } from 'fastify';
import auth from './auth';
import org from './org';
import projects from './projects';
import files from './files';
import dashboard from './dashboard';
// Domain modules — each file owns its own endpoints under /api/projects/:projectId/...
import scope from './scope';
import normbase from './normbase';
import finance from './finance';
import schedule from './schedule';
import resources from './resources';
import dailylog from './dailylog';
import quality from './quality';
import registers from './registers';
import governance from './governance';
import risks from './risks';
import stakeholders from './stakeholders';

export async function registerRoutes(app: FastifyInstance) {
  for (const r of [auth, org, projects, files, dashboard, scope, normbase, finance, schedule, resources, dailylog, quality, registers, governance, risks, stakeholders]) {
    await app.register(r);
  }
}
