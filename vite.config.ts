import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const ORDERS_DIR = path.resolve(rootDir, 'orders');
const ORDERS_FILE = path.join(ORDERS_DIR, 'orders.json');
const APARTMENTS_FILE = path.join(rootDir, 'apartments.json');
const BOOKING_FILE = path.join(rootDir, 'booking.json');

function ensureOrdersFile(): unknown[] {
  if (!fs.existsSync(ORDERS_DIR)) {
    fs.mkdirSync(ORDERS_DIR, { recursive: true });
  }
  if (!fs.existsSync(ORDERS_FILE)) {
    fs.writeFileSync(ORDERS_FILE, '[]\n', 'utf8');
    return [];
  }
  try {
    const raw = fs.readFileSync(ORDERS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function localApartmentsApi(): Plugin {
  return {
    name: 'local-apartments-json',
    configureServer(server) {
      server.middlewares.use('/apartments.json', (_req, res, next) => {
        try {
          const raw = fs.readFileSync(APARTMENTS_FILE, 'utf8');
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(raw);
        } catch (err) {
          next(err);
        }
      });
    },
    closeBundle() {
      const distFile = path.join(rootDir, 'dist', 'apartments.json');
      fs.mkdirSync(path.dirname(distFile), { recursive: true });
      fs.copyFileSync(APARTMENTS_FILE, distFile);
    },
  };
}

function readBookingJson(): string {
  if (!fs.existsSync(BOOKING_FILE)) return '[]\n';
  try {
    const raw = fs.readFileSync(BOOKING_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return '[]\n';
    return `${JSON.stringify(parsed)}\n`;
  } catch {
    return '[]\n';
  }
}

function localBookingApi(): Plugin {
  return {
    name: 'local-booking-json',
    configureServer(server) {
      server.middlewares.use('/booking.json', (_req, res, next) => {
        try {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(readBookingJson());
        } catch (err) {
          next(err);
        }
      });
    },
    closeBundle() {
      const distFile = path.join(rootDir, 'dist', 'booking.json');
      fs.mkdirSync(path.dirname(distFile), { recursive: true });
      fs.writeFileSync(distFile, readBookingJson(), 'utf8');
    },
  };
}

function localOrdersApi(): Plugin {
  return {
    name: 'local-orders-api',
    configureServer(server) {
      server.middlewares.use('/api/orders', (req, res, next) => {
        if (req.method === 'OPTIONS') {
          res.statusCode = 204;
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
          res.end();
          return;
        }

        if (req.method === 'GET') {
          const orders = ensureOrdersFile();
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify(orders));
          return;
        }

        if (req.method === 'POST') {
          const chunks: Buffer[] = [];
          req.on('data', (chunk: Buffer) => chunks.push(chunk));
          req.on('end', () => {
            try {
              const body = Buffer.concat(chunks).toString('utf8');
              const order = JSON.parse(body);
              const orders = ensureOrdersFile();
              orders.push(order);
              fs.writeFileSync(ORDERS_FILE, `${JSON.stringify(orders, null, 2)}\n`, 'utf8');
              res.statusCode = 201;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: true, count: orders.length }));
            } catch (err) {
              res.statusCode = 400;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ ok: false, error: String(err) }));
            }
          });
          return;
        }

        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [localApartmentsApi(), localBookingApi(), localOrdersApi()],
  server: {
    port: 5173,
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    rollupOptions: {
      input: {
        main: path.join(rootDir, 'index.html'),
        bookings: path.join(rootDir, 'bookings.html'),
      },
    },
  },
});
