const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'local-data');
const DATA_FILE = path.join(DATA_DIR, 'atlas-data.json');
const PORT = Number(process.env.ATLAS_PORT || 4173);
const STATIC_FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8']
};

function send(response, status, value, type = 'application/json; charset=utf-8') {
  response.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(typeof value === 'string' ? value : JSON.stringify(value));
}

const server = http.createServer((request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || '127.0.0.1'}`);
  if (url.pathname === '/api/data' && request.method === 'GET') {
    fs.readFile(DATA_FILE, 'utf8', (error, contents) => {
      if (error && error.code === 'ENOENT') return send(response, 200, { data: null });
      if (error) return send(response, 500, { error: 'No se pudo leer el archivo de datos.' });
      try {
        const data = JSON.parse(contents);
        fs.stat(DATA_FILE, (statError, stats) => {
          const modifiedAt = !statError ? stats.mtime.toISOString() : null;
          send(response, 200, { data, modifiedAt });
        });
      }
      catch { send(response, 500, { error: 'El archivo de datos no contiene JSON válido.' }); }
    });
    return;
  }
  if (url.pathname === '/api/data' && request.method === 'PUT') {
    let body = '';
    request.on('data', chunk => {
      body += chunk;
      if (body.length > 300 * 1024 * 1024) {
        send(response, 413, { error: 'El respaldo supera el límite de tamaño.' });
        request.destroy();
      }
    });
    request.on('end', () => {
      let parsed;
      try { parsed = JSON.parse(body); }
      catch { return send(response, 400, { error: 'Los datos enviados no son JSON válido.' }); }
      if (!parsed || !Array.isArray(parsed.games)) return send(response, 400, { error: 'El archivo de Atlas no tiene un formato válido.' });
      fs.mkdir(DATA_DIR, { recursive: true }, error => {
        if (error) return send(response, 500, { error: 'No se pudo crear la carpeta local-data.' });
        const temporaryFile = `${DATA_FILE}.tmp`;
        fs.writeFile(temporaryFile, `${JSON.stringify(parsed, null, 2)}\n`, 'utf8', writeError => {
          if (writeError) return send(response, 500, { error: 'No se pudo guardar atlas-data.json.' });
          fs.rename(temporaryFile, DATA_FILE, renameError => {
            if (renameError) return send(response, 500, { error: 'No se pudo actualizar atlas-data.json.' });
            send(response, 200, { saved: true });
          });
        });
      });
    });
    return;
  }
  if (request.method !== 'GET' || !STATIC_FILES[url.pathname]) return send(response, 404, 'No encontrado', 'text/plain; charset=utf-8');
  const [file, type] = STATIC_FILES[url.pathname];
  fs.readFile(path.join(ROOT, file), (error, contents) => {
    if (error) return send(response, 500, 'No se pudo abrir Atlas.', 'text/plain; charset=utf-8');
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    response.end(contents);
  });
});

fs.mkdir(DATA_DIR, { recursive: true }, error => {
  if (error) throw error;
  server.listen(PORT, '127.0.0.1', () => console.log(`Atlas está listo en http://127.0.0.1:${PORT}`));
});

process.on('SIGINT', () => server.close(() => process.exit(0)));

