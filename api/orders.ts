import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

type Req = {
  method?: string;
  body?: unknown;
};

type Res = {
  setHeader: (k: string, v: string) => void;
  status: (code: number) => Res;
  json: (body: unknown) => void;
  end: () => void;
};

/**
 * Vercel serverless orders endpoint.
 * Filesystem on Vercel is ephemeral — clients should also use
 * «Скачать заявку JSON» as the durable stage-1 path (no database).
 */
export default async function handler(req: Req, res: Res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  const ordersPath = path.join(os.tmpdir(), 'gfs-orders.json');

  const readOrders = (): unknown[] => {
    try {
      if (!fs.existsSync(ordersPath)) return [];
      const parsed = JSON.parse(fs.readFileSync(ordersPath, 'utf8'));
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  };

  if (req.method === 'GET') {
    return res.status(200).json(readOrders());
  }

  if (req.method === 'POST') {
    try {
      const order = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      if (!order || typeof order !== 'object') {
        return res.status(400).json({ ok: false, error: 'Invalid body' });
      }
      const orders = readOrders();
      orders.push(order);
      fs.writeFileSync(ordersPath, `${JSON.stringify(orders, null, 2)}\n`, 'utf8');
      return res.status(201).json({ ok: true, count: orders.length, ephemeral: true });
    } catch (err) {
      return res.status(500).json({ ok: false, error: String(err) });
    }
  }

  return res.status(405).json({ ok: false, error: 'Method not allowed' });
}
