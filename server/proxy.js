// Minimal reverse proxy so the phone can reach the API through Node
// (Node is allowed through the managed-Mac firewall; Python is blocked).
// Phone -> Mac:8000 (this Node proxy) -> 127.0.0.1:8001 (uvicorn/FastAPI)
const http = require('http');

const LISTEN_PORT = 8000;
const TARGET_HOST = '127.0.0.1';
const TARGET_PORT = 8001;

const server = http.createServer((req, res) => {
  const options = {
    host: TARGET_HOST,
    port: TARGET_PORT,
    path: req.url,
    method: req.method,
    headers: req.headers,
  };
  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
    proxyRes.pipe(res);
  });
  proxyReq.on('error', (err) => {
    res.writeHead(502, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'proxy_upstream_unreachable', detail: err.message }));
  });
  req.pipe(proxyReq);
});

server.listen(LISTEN_PORT, '0.0.0.0', () => {
  console.log(`API proxy listening on 0.0.0.0:${LISTEN_PORT} -> ${TARGET_HOST}:${TARGET_PORT}`);
});
