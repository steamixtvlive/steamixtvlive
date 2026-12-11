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
  'https://github.com/steamixtvlive/LUM-NA/releases/latest/download/Lumina-1.1.4-x64.exe';
const WINDOWS_FILENAME = 'Lumina-Setup-1.1.4.exe';

// Shopier sipariş kodları sunucuda doğrulanır. Kodlar Render ortam değişkeninde
// virgülle ayrılmış olarak tutulur; uygulama paketine gömülmez.
const LICENSE_CODES = new Set(
  (process.env.LUMINA_LICENSE_CODES || '')
    .split(',')
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean)
);
const SHOPIER_API_TOKEN = (process.env.SHOPIER_API_TOKEN || '').trim();
const SHOPIER_ORDER_API = (process.env.SHOPIER_ORDER_API || '').trim();
const activationAttempts = new Map();

function normalizeCode(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 8192) {
        reject(new Error('body-too-large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('invalid-json'));
      }
    });
    req.on('error', reject);
  });
}

function rateLimited(ip) {
  const now = Date.now();
  const attempts = (activationAttempts.get(ip) || []).filter((at) => now - at < 60_000);
  attempts.push(now);
  activationAttempts.set(ip, attempts);
  return attempts.length > 12;
}

async function verifyWithShopier(code) {
  if (!SHOPIER_API_TOKEN || !SHOPIER_ORDER_API) return null;
  const response = await fetch(SHOPIER_ORDER_API, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${SHOPIER_API_TOKEN}`
    },
    body: JSON.stringify({ order_code: code, code, api_key: SHOPIER_API_TOKEN }),
    signal: AbortSignal.timeout(12_000)
  });
  if (!response.ok) return false;
  const payload = await response.json().catch(() => ({}));
  return payload.valid === true || payload.ok === true || payload.status === 'paid' || payload.paid === true;
}

async function handleActivation(req, res) {
  const ip = req.socket.remoteAddress || 'unknown';
  if (rateLimited(ip)) {
    res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, message: 'Çok fazla deneme. Bir dakika sonra tekrar dene.' }));
    return;
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, message: 'Geçersiz istek.' }));
    return;
  }

  const code = normalizeCode(body.code);
  if (!/^[A-Z0-9][A-Z0-9._-]{5,39}$/.test(code)) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, message: 'Sipariş kodu 6–40 karakter olmalı.' }));
    return;
  }

  let valid = LICENSE_CODES.has(code);
  if (!valid) {
    try {
      valid = (await verifyWithShopier(code)) === true;
    } catch {
      valid = false;
    }
  }

  if (!valid && LICENSE_CODES.size === 0 && !SHOPIER_ORDER_API) {
    res.writeHead(503, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ok: false,
        message:
          'Doğrulama servisi henüz etkin değil. Sipariş kodunu destek ekibine gönder; lisansın kısa süre içinde açılsın.'
      })
    );
    return;
  }

  if (!valid) {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, message: 'Sipariş kodu doğrulanamadı. Kodu kontrol edip tekrar dene.' }));
    return;
  }

  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(
    JSON.stringify({
      ok: true,
      plan: 'Sınırsız',
      message: 'LUMİNA Pro etkinleştirildi. Abonelik türü: Sınırsız.'
    })
  );
}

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

  if (pathname === '/api/activate') {
    if (req.method !== 'POST') {
      res.writeHead(405, { 'Content-Type': 'application/json; charset=utf-8', Allow: 'POST' });
      res.end(JSON.stringify({ ok: false, message: 'Yalnızca POST desteklenir.' }));
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    void handleActivation(req, res);
    return;
  }

  if (pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ok: true,
        licenseConfigured: LICENSE_CODES.size > 0 || Boolean(SHOPIER_ORDER_API),
        downloadConfigured: Boolean(WINDOWS_SOURCE)
      })
    );
    return;
  }

  if (pathname === '/license-codes.json' || pathname === '/data/license-codes.json') {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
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
