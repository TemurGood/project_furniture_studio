import http from 'node:http';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import {
  bookViewing,
  calcMortgage,
  errorResult,
  getApartment,
  loadEnvFile,
  searchApartments,
  textResult,
} from './lib.js';

loadEnvFile();

const PORT = Number(process.env.MCP_PORT || 3001);
const TOKEN = process.env.MCP_TOKEN || '';

function checkAuth(req, res) {
  if (!TOKEN) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'MCP_TOKEN не задан в .env' }));
    return false;
  }
  const header = req.headers.authorization || '';
  const expected = `Bearer ${TOKEN}`;
  if (header !== expected) {
    res.writeHead(401, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Unauthorized', message: 'Нужен заголовок Authorization: Bearer <MCP_TOKEN>' }));
    return false;
  }
  return true;
}

function createServer() {
  const server = new McpServer({
    name: 'Новостройка',
    version: '1.0.0',
  });

  server.tool(
    'search_apartments',
    'Поиск квартир по числу комнат, максимальной цене, минимальной площади и этажу. Цены в сумах.',
    {
      rooms: z.number().int().min(1).max(5).optional().describe('Число комнат'),
      maxPrice: z.number().nonnegative().optional().describe('Максимальная цена в сумах'),
      minArea: z.number().positive().optional().describe('Минимальная площадь, м²'),
      floor: z.number().int().positive().optional().describe('Этаж'),
    },
    async (args) => {
      const apartments = searchApartments(args);
      return textResult({ count: apartments.length, apartments });
    },
  );

  server.tool(
    'get_apartment',
    'Получить квартиру по номеру.',
    {
      number: z.string().describe('Номер квартиры, например 205'),
    },
    async ({ number }) => {
      const apartment = getApartment(number);
      if (!apartment) {
        return errorResult({
          error: 'Квартира не найдена',
          message: `Квартиры №${number} нет. Проверьте номер в apartments.json.`,
        });
      }
      return textResult(apartment);
    },
  );

  server.tool(
    'calc_mortgage',
    'Аннуитетный расчёт ипотеки: ежемесячный платёж, общая сумма выплат и переплата. Цены в сумах.',
    {
      price: z.number().positive().describe('Цена квартиры в сумах'),
      downPaymentPercent: z.number().min(0).max(99).describe('Первоначальный взнос, %'),
      annualRate: z.number().positive().describe('Годовая ставка, %'),
      years: z.number().positive().describe('Срок кредита в годах'),
    },
    async (args) => {
      try {
        return textResult(calcMortgage(args));
      } catch (err) {
        return errorResult({
          error: 'Ошибка расчёта',
          message: err instanceof Error ? err.message : String(err),
        });
      }
    },
  );

  server.tool(
    'book_viewing',
    'Запись на показ квартиры. Сохраняет заявку в booking.json.',
    {
      name: z.string().describe('Имя клиента'),
      phone: z.string().describe('Телефон клиента'),
      datetime: z.string().describe('Дата и время показа'),
      apartmentNumber: z.string().describe('Номер квартиры'),
    },
    async (args) => {
      const result = bookViewing(args);
      return result.ok ? textResult(result) : errorResult(result);
    },
  );

  return server;
}

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return undefined;
  return JSON.parse(raw);
}

async function handleMcp(req, res) {
  if (!checkAuth(req, res)) return;

  const server = createServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  res.on('close', () => {
    transport.close().catch(() => {});
    server.close().catch(() => {});
  });

  try {
    const body = req.method === 'POST' ? await readJsonBody(req) : undefined;
    await server.connect(transport);
    await transport.handleRequest(req, res, body);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    }
  }
}

const httpServer = http.createServer((req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  if (url.pathname === '/mcp') {
    handleMcp(req, res);
    return;
  }
  if (url.pathname === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: true, name: 'Новостройка' }));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify({ error: 'Not found' }));
});

httpServer.listen(PORT, () => {
  console.log(`MCP «Новостройка» http://localhost:${PORT}/mcp`);
});
