import fs from 'node:fs';
import path from 'node:path';
import { loadEnv } from 'vite';

function docsStaticIndexPlugin() {
  const rewriteDocs = (req, res, next) => {
    const url = req.url || '';
    if (/^\/docs(\?.*)?$/.test(url)) {
      const qs = url.slice('/docs'.length);
      res.statusCode = 302;
      res.setHeader('Location', `/docs/${qs}`);
      res.end();
      return;
    }
    if (/^\/docs\/(\?.*)?$/.test(url)) {
      req.url = `/docs/index.html${url.slice('/docs/'.length)}`;
    }
    next();
  };

  return {
    name: 'docs-static-index',
    configureServer(server) {
      server.middlewares.use(rewriteDocs);
    },
    configurePreviewServer(server) {
      server.middlewares.use(rewriteDocs);
    },
  };
}

/**
 * Build-time zero-leak virtual module gate for private local R&D prototypes.
 * In production builds (`vite build`), or whenever the local env flag / gitignored
 * directory is absent, this resolves to a 2-line no-op stub so 0 bytes of private
 * code can ever enter `dist/`.
 */
function privatePrototypePlugin(isDevServer, env) {
  const VIRTUAL_ID = 'virtual:private-prototype';
  const RESOLVED_ID = `\0${VIRTUAL_ID}`;
  const entryAbs = path.resolve(process.cwd(), 'src/private/proto02/index.js');
  const flagOn = String(env.VITE_ENABLE_PRIVATE_PROTOTYPE || '').toLowerCase() === 'true';

  return {
    name: 'private-prototype-gate',
    resolveId(id) {
      if (id === VIRTUAL_ID) return RESOLVED_ID;
      return null;
    },
    load(id) {
      if (id !== RESOLVED_ID) return null;
      if (!isDevServer || !flagOn || !fs.existsSync(entryAbs)) {
        return [
          'export const PRIVATE_PROTOTYPE_ENABLED = false;',
          'export const PRIVATE_PROTOTYPE_ROUTE = null;',
          'export async function loadPrivatePrototypeFactory() { return null; }',
        ].join('\n');
      }
      return [
        'export const PRIVATE_PROTOTYPE_ENABLED = true;',
        'export const PRIVATE_PROTOTYPE_ROUTE = "/__dev/proto-02";',
        'export async function loadPrivatePrototypeFactory() {',
        '  const mod = await import("/src/private/proto02/index.js");',
        '  return mod.createPrivatePrototypeScene || null;',
        '}',
      ].join('\n');
    },
  };
}

export default ({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const isDevServer = command === 'serve' && mode === 'development';

  return {
    base: '/',
    plugins: [docsStaticIndexPlugin(), privatePrototypePlugin(isDevServer, env)],
  };
};
