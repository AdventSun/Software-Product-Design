import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const bindAddress = '127.0.0.1';
const [htmlInput, ...argumentsList] = process.argv.slice(2);
if (!htmlInput) {
  console.error('请提供一个 HTML：node scripts/serve-single-html.mjs <文件> [--port <1-65535>]');
  process.exit(2);
}

const prototypeFile = path.resolve(htmlInput);
if (!fs.existsSync(prototypeFile) || !fs.statSync(prototypeFile).isFile()) {
  console.error(`无法读取 HTML：${htmlInput}`);
  process.exit(1);
}

function readNamedOption(name) {
  const position = argumentsList.indexOf(name);
  return position < 0 ? undefined : argumentsList[position + 1];
}

function requestedPort() {
  const raw = readNamedOption('--port');
  if (raw === undefined) return 0;
  const number = Number(raw);
  if (!Number.isInteger(number) || number < 1 || number > 65535) throw new Error(`端口必须是 1-65535 的整数：${raw}`);
  return number;
}

function respond(response, status, type, payload) {
  response.statusCode = status;
  response.setHeader('Content-Type', type);
  response.setHeader('Cache-Control', 'no-store, max-age=0');
  response.end(payload);
}

const documentBytes = fs.readFileSync(prototypeFile);
const server = http.createServer((request, response) => {
  const pathname = new URL(request.url || '/', `http://${bindAddress}`).pathname;
  switch (pathname) {
    case '/':
    case '/preview':
    case '/prototype':
      respond(response, 200, 'text/html; charset=utf-8', documentBytes);
      break;
    case '/health':
      respond(response, 200, 'application/json; charset=utf-8', '{"ok":true}');
      break;
    case '/favicon.ico':
      response.statusCode = 204;
      response.end();
      break;
    default:
      respond(response, 404, 'text/plain; charset=utf-8', 'Route unavailable');
  }
});

function openListener(port) {
  return new Promise((resolve, reject) => {
    const failed = (error) => { server.off('listening', ready); reject(error); };
    const ready = () => { server.off('error', failed); resolve(server.address().port); };
    server.once('error', failed);
    server.once('listening', ready);
    server.listen(port, bindAddress);
  });
}

const preferredPort = requestedPort();
let activePort;
try {
  activePort = await openListener(preferredPort);
} catch (error) {
  if (preferredPort === 0 || error?.code !== 'EADDRINUSE') throw error;
  activePort = await openListener(0);
}

const previewUrl = `http://${bindAddress}:${activePort}/preview`;
console.log(JSON.stringify({ status: 'ready', htmlPath: prototypeFile, requestedPort: preferredPort || null, activePort, portFallback: preferredPort > 0 && preferredPort !== activePort, previewUrl }));

const stop = () => server.close(() => process.exit(0));
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
