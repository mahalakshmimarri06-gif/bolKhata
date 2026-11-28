// BolKhata server: serves the web app and stores the udhaar ledger in a JSON file.
// No npm packages and no API keys are needed.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'ledger.json');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

function loadLedger() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (e) {
    return { customers: {} };
  }
}

function saveLedger(ledger) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(ledger, null, 2));
}

function send(res, code, body, type) {
  res.writeHead(code, { 'Content-Type': type || 'application/json' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e5) req.destroy(); });
    req.on('end', () => {
      try { resolve(JSON.parse(raw || '{}')); } catch (e) { resolve({}); }
    });
  });
}

function balanceOf(customer) {
  return customer.entries.reduce(
    (sum, e) => sum + (e.type === 'udhaar' ? e.amount : -e.amount), 0);
}

function summary(ledger) {
  return Object.values(ledger.customers)
    .map((c) => ({ name: c.name, balance: balanceOf(c), entries: c.entries.slice(-5).reverse() }))
    .sort((a, b) => b.balance - a.balance);
}

async function handleApi(req, res) {
  const ledger = loadLedger();

  if (req.method === 'GET' && req.url === '/api/ledger') {
    return send(res, 200, summary(ledger));
  }

  if (req.method === 'POST' && req.url === '/api/entry') {
    const { name, amount, type } = await readBody(req);
    const cleanName = String(name || '').trim().slice(0, 40);
    const value = Number(amount);
    if (!cleanName || !(value > 0) || value > 1000000 || !['udhaar', 'payment'].includes(type)) {
      return send(res, 400, { error: 'Need a name, an amount and a type (udhaar or payment).' });
    }
    const key = cleanName.toLowerCase();
    if (!ledger.customers[key]) ledger.customers[key] = { name: cleanName, entries: [] };
    ledger.customers[key].entries.push({ type, amount: value, date: new Date().toISOString() });
    saveLedger(ledger);
    return send(res, 200, { name: ledger.customers[key].name, balance: balanceOf(ledger.customers[key]) });
  }

  if (req.method === 'POST' && req.url === '/api/reset') {
    saveLedger({ customers: {} });
    return send(res, 200, { ok: true });
  }

  return send(res, 404, { error: 'Not found' });
}

function serveStatic(req, res) {
  const urlPath = req.url.split('?')[0];
  const file = urlPath === '/' ? '/index.html' : urlPath;
  const full = path.join(PUBLIC, path.normalize(file));
  if (!full.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(full, (err, data) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, data, TYPES[path.extname(full)] || 'application/octet-stream');
  });
}

http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) return handleApi(req, res);
  serveStatic(req, res);
}).listen(PORT, () => console.log('BolKhata running on port ' + PORT));
