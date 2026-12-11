const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;

// Setup dosyası, LUMİNA deposunun son sürümünden sunucu tarafında çekilir.
// Tarayıcı adres çubuğunda yalnızca site adresi görünür; GitHub adresi gösterilmez.
const WINDOWS_SOURCE =
  process.env.WINDOWS_DOWNLOAD_URL ||
  'https://github.com/steamixtvlive/LUM-NA/releases/latest/download/Lumina-1.0.0-x64.exe';
const WINDOWS_FILENAME = 'Lumina-Setup-1.0.0.exe';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.webmanifest': 'application/manifest+json'
};

function streamDownload(res, source, filename, mime, label) {
  function get(url, redirects) {
    const client = url.startsWith('https:') ? https : http;
    const req = client.get(
      url,
      {
        headers: {
          'User-Agent': 'LUMINA-Site/1.0',
          Accept: 'application/octet-stream'
        }
      },
      (upstream) => {
        if (upstream.statusCode >= 300 && upstream.statusCode < 400 && upstream.headers.location) {
          if (redirects > 6) {
            res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' }).end(label + ' alınamadı.');
            upstream.resume();
            return;
          }
          const next = new URL(upstream.headers.location, url).href;
          upstream.resume();
          get(next, redirects + 1);
          return;
        }
        if (upstream.statusCode !== 200) {
          res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' }).end(label + ' şu anda indirilemiyor.');
          upstream.resume();
          return;
        }
        const headers = {
          'Content-Type': mime,
          'Content-Disposition': 'attachment; filename="' + filename + '"',
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff'
        };
        if (upstream.headers['content-length']) headers['Content-Length'] = upstream.headers['content-length'];
        res.writeHead(200, headers);
        upstream.pipe(res);
      }
    );
    req.on('error', () => {
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' }).end(label + ' şu anda indirilemiyor.');
      } else {
        res.end();
      }
    });
  }
  get(source, 0);
}

process.on('unhandledRejection', function (e) {
  console.error('UNHANDLED', e);
});
process.on('uncaughtException', function (e) {
  console.error('UNCAUGHT', e);
});

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('Bad Request');
    return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');

  if (pathname === '/indir/windows' || pathname === '/download/windows') {
    streamDownload(
      res,
      WINDOWS_SOURCE,
      WINDOWS_FILENAME,
      'application/vnd.microsoft.portable-executable',
      'Windows kurulum dosyası'
    );
    return;
  }

  if (pathname === '/') pathname = '/index.html';

  const filePath = path.join(ROOT, path.normalize(pathname).replace(/^([/\\])+/, ''));
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403).end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (!err && stat.isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const type = MIME[ext] || 'application/octet-stream';
      const noCache = ext === '.html' || ext === '.css' || ext === '.js' || ext === '.svg';
      res.writeHead(200, {
        'Content-Type': type,
        'Cache-Control': noCache ? 'no-cache, must-revalidate' : 'public, max-age=3600'
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    }
    const index = path.join(ROOT, 'index.html');
    fs.readFile(index, (e2, buf) => {
      if (e2) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not Found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME['.html'] }).end(buf);
    });
  });
});

server.listen(PORT, () => {
  console.log('LUMİNA sitesi http://localhost:' + PORT + ' adresinde yayında');
});
