/**
 * Minimal local API server that mounts the Vercel serverless functions in
 * `api/` for development and previews. Start it with `npm run dev:api`
 * (listens on :3001); `npm run dev` proxies /api here via vite.config.ts.
 *
 * Without Supabase env vars it answers 503 with a friendly note — the app
 * then runs fully in guest/local mode.
 */
import http from 'http';
import { readdirSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const PORT = Number(process.env.PORT || 3001);
const API_DIR = join(dirname(fileURLToPath(import.meta.url)), 'api');
const CONFIGURED = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

const handlers = new Map();
if (CONFIGURED) {
  for (const file of readdirSync(API_DIR)) {
    if (!file.endsWith('.js')) continue;
    const name = file.replace(/\.js$/, '');
    try {
      const mod = await import(`./api/${file}`);
      if (typeof mod.default === 'function') handlers.set(name, mod.default);
    } catch (err) {
      console.error(`[dev-api] failed to load api/${file}:`, err.message);
    }
  }
  console.log(`[dev-api] mounted ${handlers.size} serverless functions`);
} else {
  console.log('[dev-api] Supabase env not configured — all /api calls return 503 (app runs in guest mode)');
}

function sendJson(res, status, payload) {
  if (!res.headersSent) {
    res.statusCode = status;
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.end(JSON.stringify(payload));
  } else {
    res.end(JSON.stringify(payload));
  }
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      if (!chunks.length) return resolve(undefined);
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        resolve(undefined);
      }
    });
    req.on('error', () => resolve(undefined));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (url.pathname === '/healthz') return sendJson(res, 200, { ok: true, configured: CONFIGURED });

  const match = url.pathname.match(/^\/api\/([a-z-]+)$/);
  if (!match) return sendJson(res, 404, { error: 'Not found' });

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.statusCode = 204;
    return res.end();
  }

  if (!CONFIGURED) {
    return sendJson(res, 503, { error: 'The server database is not configured in this environment. NEXORA runs in guest/local mode — sign-in and cloud history are unavailable here.' });
  }

  const handler = handlers.get(match[1]);
  if (!handler) return sendJson(res, 404, { error: 'Not found' });

  // Vercel-style req/res shims on top of Node's http primitives.
  req.query = Object.fromEntries(url.searchParams.entries());
  req.cookies = {};
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    req.body = await readBody(req);
  }
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (payload) => sendJson(res, res.statusCode, payload);

  try {
    await handler(req, res);
    if (!res.writableEnded) res.end();
  } catch (err) {
    console.error(`[dev-api] ${req.method} ${url.pathname} failed:`, err);
    sendJson(res, 500, { error: String(err?.message || err) });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[dev-api] listening on http://0.0.0.0:${PORT}`);
});
