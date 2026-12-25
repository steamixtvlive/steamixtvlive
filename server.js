const http = require('http');
const { pipeline } = require('node:stream');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = fs.existsSync(path.join(__dirname, 'dist/index.html')) ? path.join(__dirname, 'dist') : __dirname;

// Yerel çalıştırmada .env dosyasını oku (git'e eklenmez). Render'da değerler panelden gelir.
try {
  const envPath = path.join(__dirname, '.env');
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

const WINDOWS_SOURCE = 'https://github.com/steamixtvlive/LUMINA/releases/latest/download/luminasetup.exe';
const VERSION = require('./package.json').version;

// Shopier sipariş numaraları, Shopier API'si üzerinden sunucuda doğrulanır.
const LICENSE_CODES = new Set(
  (process.env.LUMINA_LICENSE_CODES || '')
    .split(',')
    .map((code) => code.trim().toUpperCase())
    .filter(Boolean)
);
const SHOPIER_API_TOKEN = (process.env.SHOPIER_API_TOKEN || '').trim();
const SHOPIER_ORDER_API = (process.env.SHOPIER_ORDER_API || '').trim();
const SHOPIER_API_BASE = (process.env.SHOPIER_API_BASE || 'https://api.shopier.com/v1').replace(
  /\/+$/,
  ''
);
const SHOPIER_PRODUCT_IDS = new Set(
  (process.env.SHOPIER_PRODUCT_IDS || process.env.SHOPIER_PRODUCT_ID || '51676164')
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
  if (attempts.length >= 12) return true;
  if (activationAttempts.size > 5000) {
    for (const [key, vals] of activationAttempts) {
      if (now - vals[vals.length - 1] >= 60000) activationAttempts.delete(key);
    }
    if (activationAttempts.size > 5000 && !activationAttempts.has(ip)) return true;
  }
  attempts.push(now);
  activationAttempts.set(ip, attempts);
  return false;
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
  if (['cancelled','canceled','refunded','returned','failed','voided'].includes(status)) return false;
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
  return items.some(item => SHOPIER_PRODUCT_IDS.has(String(item?.productId ?? item?.product?.id ?? '').trim()));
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
      signal: AbortSignal.timeout(5500)
    });
    if (single.ok) {
      const payload = await single.json();
      order = payload?.data || payload;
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
        signal: AbortSignal.timeout(5500)
      });
      if (listResponse.status === 401 || listResponse.status === 403) {
        return { state: 'auth-error' };
      }
      if (!listResponse.ok) return { state: 'upstream-error' };
      const listData = await listResponse.json().catch(() => null);
      const list = Array.isArray(listData)
        ? listData
        : (listData && (listData.data || listData.items)) || [];
      if (!Array.isArray(list)) return {state:'upstream-error'};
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
    body: JSON.stringify({ order_code: code, code }),
    signal: AbortSignal.timeout(5500)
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
  const forwarded = process.env.RENDER && req.headers['x-forwarded-for'];
  const ip = (forwarded && forwarded.split(',').at(-1).trim()) || req.socket.remoteAddress || 'unknown';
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

  if (!body || typeof body !== 'object' || (body.product && body.product !== 'lumina-pro')) {
    res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ok: false, message: 'Geçersiz istek.'}));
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
          'Doğrulama geçici olarak kullanılamıyor. Sipariş kodunu sakla ve daha sonra tekrar dene.'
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
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt; charset=utf-8',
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

const MAINTENANCE = process.env.MAINTENANCE === 'true';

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
    res.writeHead(302, { Location: WINDOWS_SOURCE, 'Cache-Control': 'no-store' }).end();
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
        version: VERSION,
        maintenance: MAINTENANCE,
        licenseConfigured:
          LICENSE_CODES.size > 0 || Boolean(SHOPIER_API_TOKEN) || Boolean(SHOPIER_ORDER_API),
        shopierOrders: Boolean(SHOPIER_API_TOKEN),
        downloadConfigured: Boolean(WINDOWS_SOURCE)
      })
    );
    return;
  }

  if (!['GET','HEAD'].includes(req.method)) {
    res.writeHead(405,{Allow:'GET, HEAD'}).end();
    return;
  }
  if (pathname === '/') pathname='/index.html';
  if (!/^\/(?:index\.html|robots\.txt|sitemap\.xml|assets\/[\w./-]+)$/.test(pathname) || pathname.includes('..')) {
    res.writeHead(404).end('Not Found');
    return;
  }
  if (pathname.startsWith('/assets/') && !pathname.startsWith('/assets/guide/') &&
      !['/assets/img/logo.png','/assets/img/favicon.png','/assets/fonts/dm-sans.ttf'].includes(pathname)) {
    res.writeHead(404).end('Not Found');
    return;
  }
  const file = path.join(ROOT, pathname);
  fs.stat(file, (err, info) => {
    if (err || !info.isFile()) { res.writeHead(404).end('Not Found'); return; }
    const ext = path.extname(file).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': ['.html','.css','.js'].includes(ext) ? 'no-cache' : 'public, max-age=3600',
      'Accept-Ranges':'bytes'
    };
    let start=0;
    let end=info.size-1;
    const range = req.headers.range;
    if (range) {
      const parts = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (parts && parts[1]) {
        start = Number(parts[1]);
        if (parts[2]) end = Math.min(Number(parts[2]), end);
      } else if (parts && parts[2]) {
        start = Math.max(0,info.size-Number(parts[2]));
      } else start = info.size;
      if (start > end || start >= info.size) {
        res.writeHead(416, {'Content-Range':'bytes */'+info.size}).end();
        return;
      }
      headers['Content-Range']='bytes '+start+'-'+end+'/'+info.size;
    }
    headers['Content-Length']=end-start+1;
    res.writeHead(range ? 206 : 200, headers);
    if (req.method === 'HEAD' || info.size === 0) { res.end(); return; }
    pipeline(fs.createReadStream(file, {start,end}),res,()=>{});
  });
});

if (require.main === module) {
  server.listen(PORT, '0.0.0.0', () => console.log('LUMİNA v'+VERSION+' · '+PORT));
}
module.exports = { server };
