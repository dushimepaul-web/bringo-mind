// Configuration Metro.
//
// Développement web : un proxy intégré au serveur de dev (port 8081) relaye les requêtes
// `/api/*` et `/health` vers l'API distante. Le navigateur parle ainsi en « même origine »
// avec l'application : aucun CORS, et le cookie de session `bm_refresh` est déposé en
// first-party (compatible avec son `SameSite=Strict`).
//
// Cible par défaut : https://app.bringomind.com — surcharger avec EXPO_PROXY_TARGET
// (ex. http://192.168.1.10:8000 pour un backend local).
const { getDefaultConfig } = require('expo/metro-config');
const http = require('http');
const https = require('https');

const TARGET_ORIGIN = process.env.EXPO_PROXY_TARGET || 'https://app.bringomind.com';

const target = new URL(TARGET_ORIGIN);
const useHttps = target.protocol === 'https:';
const transport = useHttps ? https : http;

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function proxy(req, res, next) {
  const pathname = (req.url || '').split('?')[0];
  if (!(pathname.startsWith('/api/') || pathname === '/health')) {
    next();
    return;
  }

  const headers = { ...req.headers };
  headers.host = target.host;
  delete headers.origin;
  delete headers.referer;

  const upstream = transport.request(
    {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || (useHttps ? 443 : 80),
      method: req.method,
      path: req.url,
      headers,
    },
    (upstreamRes) => {
      const resHeaders = {};
      for (const [key, value] of Object.entries(upstreamRes.headers)) {
        const lower = key.toLowerCase();
        if (HOP_BY_HOP.has(lower) || lower === 'content-length') continue;
        if (lower === 'set-cookie') {
          // Cookie déposé sur localhost (premier tiers) : on retire Domain et Secure pour
          // qu'il soit rattaché à l'origine de dev et transmis sur http://localhost.
          resHeaders[key] = (Array.isArray(value) ? value : [value]).map((cookie) =>
            cookie.replace(/;\s*Domain=[^;]*/gi, '').replace(/;\s*Secure/gi, ''),
          );
        } else {
          resHeaders[key] = value;
        }
      }
      res.writeHead(upstreamRes.statusCode || 502, upstreamRes.statusMessage, resHeaders);
      upstreamRes.pipe(res);
    },
  );

  upstream.on('error', (err) => {
    res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Proxy error: ${err.message}`);
  });

  req.pipe(upstream);
}

const config = getDefaultConfig(__dirname);
config.server = config.server || {};
const enhance = config.server.enhanceMiddleware || ((middleware) => middleware);
config.server.enhanceMiddleware = (middleware, server) => {
  const nextMiddleware = enhance(middleware, server);
  return (req, res, next) => proxy(req, res, () => nextMiddleware(req, res, next));
};

module.exports = config;
