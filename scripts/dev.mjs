/** Development server: rebuilds the bundle on every reload. */
import { createServer } from 'node:http';
import { buildHtml } from './build.mjs';

const port = Number(process.env.PORT) || 5173;

createServer(async (request, response) => {
  if (request.url !== '/') return response.writeHead(404).end();
  try {
    const html = await buildHtml();
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html);
  } catch (error) {
    response.writeHead(500, { 'content-type': 'text/plain' }).end(String(error.message));
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
