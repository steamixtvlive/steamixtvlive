const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;

// Yerel çalıştırmada .env dosyasını oku (git'e eklenmez). Render'da değerler panelden gelir.
try {
  const envPath = path.join(ROOT, '.env');
  if (fs.existsSync(envPath)) {
    for (const rawLine of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq < 1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] == null) process.env[key] = value;
    }
  }
} catch {
  // .env okunamazsa ortam değişkenleri kullanılmaya devam eder.
}

// Setup dosyası, LUMİNA deposunun son sürümünden sunucu tarafında çekilir.
// Tarayıcı adres çubuğunda yalnızca site adresi görünür; GitHub adresi gösterilmez.
const WINDOWS_ASSET = 'luminasetup.exe';
const WINDOWS_SOURCE =
  process.env.WINDOWS_DOWNLOAD_URL ||
  'https://github.com/steamixtvlive/LUM-NA/releases/latest/download/' +
    encodeURIComponent(WINDOWS_ASSET);
const WINDOWS_FILENAME = 'lumina setup.exe';
const WINDOWS_FILENAME_UTF8 = 'lumina setup.exe';

// Shopier sipariş numaraları, Shopier API'si üzerinden sunucuda doğrulanır.
// Token önce Render ortam değişkeninden okunur; yoksa aşağıdaki yedek kullanılır.
const LICENSE_CODES = new Set(
  (process.env.LUMINA_LICENSE_CODES || '')
    .split(',')
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean)
);
// Kullanıcı isteğiyle yedek token repo içinde tanımlıdır. Render panelinden SHOPIER_API_TOKEN
// tanımlandığında bu yedek yerine ortam değişkeni kullanılır.
const SHOPIER_API_TOKEN = (
  process.env.SHOPIER_API_TOKEN ||
  'eyJ0eXAiOiJKV1QiLCJhbGciOiJSUzI1NiJ9.eyJhdWQiOiI1ZjhiNmI0YTI5MDM1YjE5ODk3ZWQxMjNkYWFhMDQ5MyIsImp0aSI6IjExZmQ0NmIyYjY2NjUyNzM3YTg5ZjY4MzAzNDBhZmE5MzA4ZjNmZDg2YTY2YzdiZDMxZDhkNzhiMWM5ZThiZDE4MDc5YThjMDhkYjA2M2EyZjQ2YTkxOTAyMGMxYzdiOTFkZDVkYjlhYjllYmMwN2ZmMzc4ZGI5MzI1YjFiOTQ3ZTU1NTIwYzUyNDYxMjMxMzk3OTkxODY3M2Q4YzVmNzEiLCJpYXQiOjE3OTcwNzM5MTAsIm5iZiI6MTc5NzA3MzkxMCwiZXhwIjoxOTU0ODU4NjcwLCJzdWIiOjI1MDk2OTYsInNjb3BlcyI6WyJvcmRlcnM6cmVhZCIsIm9yZGVyczp3cml0ZSIsInByb2R1Y3RzOnJlYWQiLCJwcm9kdWN0czp3cml0ZSIsInNoaXBwaW5nczpyZWFkIiwic2hpcHBpbmdzOndyaXRlIiwiZGlzY291bnRzOnJlYWQiLCJkaXNjb3VudHM6d3JpdGUiLCJwYXlvdXRzOnJlYWQiLCJyZWZ1bmRzOnJlYWQiLCJyZWZ1bmRzOndyaXRlIiwic2hvcDpyZWFkIiwic2hvcDp3cml0ZSJdfQ.NmC7-VLiI4dXskuFVCR9wa0Mbi1YojHubIV_Dg3YCZz5WBlywRlGGNB3r2SEcnFshLKV_nF5lhMNFZCblkX5TakiXPejqOKOJJUJ00_hAHOjk2-kInIyjxofW3Xyom-8L5TR8Ss_rLF5xcpdGnglxLhVXyc9QiAjMNmMjb8LVewB2TNiIiFKigzpHlIX1qyYQE2DuyoKjEu5RPRlPS-7WZo2krD-dNNRIG83-UUiWi9A1508Y_pfkjbgoOTOIzy3NCuwfMOlgfg4ud4LenkUJHSY7Ez-N62wEe8ebnlqQKpuYn-x69O8i6fcPMx4LczUqNywtY-P8Fm3NFL_AHXR-w'
).trim();
const SHOPIER_ORDER_API = (process.env.SHOPIER_ORDER_API || '').trim();
const SHOPIER_API_BASE = (process.env.SHOPIER_API_BASE || 'https://api.shopier.com/v1').replace(
  /\/+$/,
  ''
);
const SHOPIER_PRODUCT_IDS = new Set(
  (process.env.SHOPIER_PRODUCT_IDS || process.env.SHOPIER_PRODUCT_ID || '49624023')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
);
const activationAttempts = new Map();

function normalizeCode(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/^#/, '')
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

function normalizeOrderCode(value) {
  return String(value || '')
    .trim()
    .replace(/^#/, '')
    .replace(/[\s-]+/g, '');
}

const SHOPIER_PAID_STATUSES = new Set(['2', 'completed', 'paid', 'success', 'fulfilled']);

function isPaidShopierOrder(order) {
  if (!order || typeof order !== 'object') return false;
  const paymentStatus = String(order.paymentStatus || '').toLowerCase();
  if (paymentStatus && paymentStatus !== 'paid') return false;
  const status = String(order.status || '').toLowerCase();
  const paidByStatus = SHOPIER_PAID_STATUSES.has(status) || order.is_paid === true;
  if (!paymentStatus && !paidByStatus) return false;
  if (Array.isArray(order.refunds) && order.refunds.length > 0) return false;
  if (Array.isArray(order.returns) && order.returns.length > 0) return false;
  return true;
}

function shopierOrderMatchesCode(order, code) {
  if (!order || typeof order !== 'object') return false;
  return [order.id, order.orderId, order.platform_order_id, order.platformOrderId].some(
    (value) => String(value || '').trim() === code
  );
}

function isLuminaShopierOrder(order) {
  const items = Array.isArray(order.lineItems) ? order.lineItems : [];
  return items.some((item) => {
    const productId = String(item.productId || '').trim();
    const title = String(item.title || '').toUpperCase();
    return (
      SHOPIER_PRODUCT_IDS.has(productId) || title.includes('LUMINA') || title.includes('LUMİNA')
    );
  });
}

async function shopierOrderLookup(code) {
  if (!SHOPIER_API_TOKEN) return { state: 'unconfigured' };
  const orderId = normalizeOrderCode(code);
  if (!/^\d{5,24}$/.test(orderId)) return { state: 'invalid-format' };

  const headers = {
    Authorization: `Bearer ${SHOPIER_API_TOKEN}`,
    Accept: 'application/json'
  };
  let order = null;

  try {
    const single = await fetch(`${SHOPIER_API_BASE}/orders/${encodeURIComponent(orderId)}`, {
      headers,
      signal: AbortSignal.timeout(12_000)
    });
    if (single.ok) {
      order = await single.json().catch(() => null);
    } else if (single.status === 401 || single.status === 403) {
      return { state: 'auth-error' };
    } else if (single.status !== 404 && single.status !== 400) {
      return { state: 'upstream-error' };
    }
  } catch {
    return { state: 'upstream-error' };
  }

  // Tekil sorgu bulamazsa referans sistemdeki gibi sipariş listesinden
  // orderId / platform_order_id alanlarıyla eşleştir.
  if (!order) {
    try {
      const listResponse = await fetch(`${SHOPIER_API_BASE}/orders`, {
        headers,
        signal: AbortSignal.timeout(12_000)
      });
      if (listResponse.status === 401 || listResponse.status === 403) {
        return { state: 'auth-error' };
      }
      if (!listResponse.ok) return { state: 'upstream-error' };
      const listData = await listResponse.json().catch(() => null);
      const list = Array.isArray(listData)
        ? listData
        : (listData && (listData.data || listData.items)) || [];
      order = list.find((item) => shopierOrderMatchesCode(item, orderId)) || null;
    } catch {
      return { state: 'upstream-error' };
    }
  }

  if (!order || typeof order !== 'object') return { state: 'not-found' };
  if (!shopierOrderMatchesCode(order, orderId)) return { state: 'not-found' };
  if (!isPaidShopierOrder(order)) return { state: 'not-paid' };
  if (!isLuminaShopierOrder(order)) return { state: 'wrong-product' };
  return { state: 'valid', order };
}

async function verifyWithLegacyGate(code) {
  if (!SHOPIER_ORDER_API) return null;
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
  return (
    payload.valid === true || payload.ok === true || payload.status === 'paid' || payload.paid === true
  );
}

async function evaluateCode(code) {
  if (LICENSE_CODES.has(code)) return { valid: true, state: 'valid' };
  if (SHOPIER_API_TOKEN) {
    const lookup = await shopierOrderLookup(code);
    return { valid: lookup.state === 'valid', state: lookup.state };
  }
  if (SHOPIER_ORDER_API) {
    try {
      const valid = (await verifyWithLegacyGate(code)) === true;
      return { valid, state: valid ? 'valid' : 'rejected' };
    } catch {
      return { valid: false, state: 'upstream-error' };
    }
  }
  return { valid: false, state: 'unconfigured' };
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

  const code = normalizeCode(body.code || body.order_code || body.orderNumber);
  if (!/^[A-Z0-9][A-Z0-9._-]{5,39}$/.test(code)) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, message: 'Sipariş kodu 6–40 karakter olmalı.' }));
    return;
  }

  let result;
  try {
    result = await evaluateCode(code);
  } catch {
    result = { valid: false, state: 'upstream-error' };
  }

  if (result.state === 'unconfigured') {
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

  if (result.state === 'auth-error' || result.state === 'upstream-error') {
    res.writeHead(502, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ok: false,
        message: 'Shopier doğrulama servisine şu an ulaşılamıyor. Lütfen biraz sonra tekrar dene.'
      })
    );
    return;
  }

  if (!result.valid) {
    const messages = {
      'invalid-format': 'Shopier sipariş numarası yalnızca rakamlardan oluşur. Kodu kontrol edip tekrar dene.',
      'not-found': "Bu sipariş numarası Shopier'de bulunamadı. Kodu kontrol edip tekrar dene.",
      'not-paid': 'Bu siparişin ödemesi henüz onaylanmamış. Ödeme onaylandıktan sonra tekrar dene.',
      'wrong-product':
        'Bu sipariş LUMİNA Pro için geçerli değil. LUMİNA Pro sipariş numarasını gir.',
      rejected: 'Sipariş kodu doğrulanamadı. Kodu kontrol edip tekrar dene.'
    };
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(
      JSON.stringify({
        ok: false,
        message: messages[result.state] || 'Sipariş kodu doğrulanamadı. Kodu kontrol edip tekrar dene.'
      })
    );
    return;
  }

  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(
    JSON.stringify({
      ok: true,
      valid: true,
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

function streamDownload(res, source, filename, mime, label, filenameUtf8) {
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
        const disposition = filenameUtf8
          ? 'attachment; filename="' +
            filename +
            '"; filename*=UTF-8\'\'' +
            encodeURIComponent(filenameUtf8)
          : 'attachment; filename="' + filename + '"';
        const headers = {
          'Content-Type': mime,
          'Content-Disposition': disposition,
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

// BAKIM MODU: Düzeltmeler doğrulanana kadar site ve indirme kapalıdır.
// Açmak için false yap.
const MAINTENANCE = true;

function sendMaintenance(res) {
  const html = [
    '<!doctype html><html lang="tr"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="robots" content="noindex">',
    '<title>LUMİNA — Bakımdayız</title>',
    '<style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#070a12;color:#e8ecf4;font-family:Segoe UI,system-ui,sans-serif;text-align:center;padding:24px}main{max-width:520px}h1{font-size:34px;margin:0 0 12px;letter-spacing:.06em}p{color:#9aa7bd;line-height:1.6;margin:0}</style>',
    '</head><body><main><h1>LUMİNA</h1>',
    '<p><b style="color:#e8ecf4">Bakımdayız.</b><br>Ürünümüz şu an bakımda; düzeltmeler tamamlanınca siteyi tekrar açacağız. Anlayışınız için teşekkür ederiz.</p>',
    '</main></body></html>'
  ].join('');
  res.writeHead(503, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Retry-After': '3600',
    'X-Robots-Tag': 'noindex'
  });
  res.end(html);
}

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

  if (MAINTENANCE && pathname !== '/api/health') {
    sendMaintenance(res);
    return;
  }

  if (pathname === '/indir/windows' || pathname === '/download/windows') {
    streamDownload(
      res,
      WINDOWS_SOURCE,
      WINDOWS_FILENAME,
      'application/vnd.microsoft.portable-executable',
      'Windows kurulum dosyası',
      WINDOWS_FILENAME_UTF8
    );
    return;
  }

  if (pathname === '/pat.php' || pathname === '/api/pat.php' || pathname === '/api/activate') {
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
        licenseConfigured:
          LICENSE_CODES.size > 0 || Boolean(SHOPIER_API_TOKEN) || Boolean(SHOPIER_ORDER_API),
        shopierOrders: Boolean(SHOPIER_API_TOKEN),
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
