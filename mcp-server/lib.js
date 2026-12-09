import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(__dirname, '..');
export const APARTMENTS_FILE = path.join(ROOT, 'apartments.json');
export const BOOKING_FILE = path.join(ROOT, 'booking.json');

export function loadEnvFile() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  const text = fs.readFileSync(envPath, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

export function readApartments() {
  const raw = fs.readFileSync(APARTMENTS_FILE, 'utf8');
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) throw new Error('apartments.json должен быть массивом');
  return data;
}

export function readBookings() {
  if (!fs.existsSync(BOOKING_FILE)) return [];
  try {
    const data = JSON.parse(fs.readFileSync(BOOKING_FILE, 'utf8'));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export function writeBookings(bookings) {
  fs.writeFileSync(BOOKING_FILE, `${JSON.stringify(bookings, null, 2)}\n`, 'utf8');
}

export function searchApartments(filters = {}) {
  const { rooms, maxPrice, minArea, floor } = filters;
  return readApartments().filter((apt) => {
    if (rooms != null && Number(apt.rooms) !== Number(rooms)) return false;
    if (maxPrice != null && Number(apt.price) > Number(maxPrice)) return false;
    if (minArea != null && Number(apt.area) < Number(minArea)) return false;
    if (floor != null && Number(apt.floor) !== Number(floor)) return false;
    return true;
  });
}

export function getApartment(number) {
  const n = String(number);
  return readApartments().find((apt) => String(apt.number) === n) ?? null;
}

/** Аннуитетный платёж. loan = цена после первоначального взноса. */
export function calcMortgage({ price, downPaymentPercent, annualRate, years }) {
  const p = Number(price);
  const down = Number(downPaymentPercent);
  const rate = Number(annualRate);
  const y = Number(years);

  if (!(p > 0)) throw new Error('Цена должна быть больше 0');
  if (!(down >= 0 && down < 100)) throw new Error('Первоначальный взнос: от 0 до 99%');
  if (!(rate > 0)) throw new Error('Ставка должна быть больше 0');
  if (!(y > 0)) throw new Error('Срок должен быть больше 0');

  const downPayment = Math.round((p * down) / 100);
  const loan = p - downPayment;
  const monthlyRate = rate / 100 / 12;
  const months = Math.round(y * 12);

  let monthlyPayment;
  if (monthlyRate === 0) {
    monthlyPayment = loan / months;
  } else {
    const pow = (1 + monthlyRate) ** months;
    monthlyPayment = (loan * (monthlyRate * pow)) / (pow - 1);
  }

  const totalPayment = monthlyPayment * months;
  const overpayment = totalPayment - loan;

  return {
    price: p,
    downPaymentPercent: down,
    downPayment,
    loan,
    annualRate: rate,
    years: y,
    months,
    monthlyPayment: Math.round(monthlyPayment),
    totalPayment: Math.round(totalPayment),
    overpayment: Math.round(overpayment),
  };
}

const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export function bookViewing({ name, phone, datetime, apartmentNumber }) {
  const number = String(apartmentNumber ?? '').trim();
  const clientName = String(name ?? '').trim();
  const clientPhone = String(phone ?? '').trim();
  const whenRaw = String(datetime ?? '').trim();

  if (!clientName) {
    return {
      ok: false,
      error: 'Пустое имя',
      message: 'Укажите имя клиента и повторите запись.',
    };
  }
  if (!clientPhone) {
    return {
      ok: false,
      error: 'Пустой телефон',
      message: 'Укажите телефон клиента и повторите запись.',
    };
  }
  if (!whenRaw) {
    return {
      ok: false,
      error: 'Нет даты и времени',
      message: 'Передайте дату и время показа (ISO или понятная дата) и повторите.',
    };
  }

  const when = new Date(whenRaw);
  if (Number.isNaN(when.getTime())) {
    return {
      ok: false,
      error: 'Некорректная дата',
      message: 'Дата/время не распознаны. Используйте формат вроде 2026-12-15T15:00:00 и повторите.',
    };
  }

  const apartment = getApartment(number);
  if (!apartment) {
    return {
      ok: false,
      error: 'Квартира не найдена',
      message: `Квартиры №${number} нет в apartments.json. Проверьте номер и повторите.`,
    };
  }
  if (apartment.status !== 'в продаже') {
    return {
      ok: false,
      error: 'Квартира продана',
      message: `Квартира №${number} уже продана. Выберите другую квартиру со статусом «в продаже».`,
    };
  }

  const bookings = readBookings();
  const conflict = bookings.find((b) => {
    if (String(b.apartmentNumber) !== number) return false;
    const other = new Date(b.datetime).getTime();
    if (Number.isNaN(other)) return false;
    return Math.abs(other - when.getTime()) < TWO_HOURS_MS;
  });
  if (conflict) {
    return {
      ok: false,
      error: 'Время занято',
      message:
        `На квартиру №${number} уже есть запись около ${conflict.datetime} (окно ±2 часа). Выберите другое время.`,
    };
  }

  const record = {
    id: randomUUID(),
    name: clientName,
    phone: clientPhone,
    datetime: when.toISOString(),
    apartmentNumber: number,
    createdAt: new Date().toISOString(),
  };
  bookings.push(record);
  writeBookings(bookings);
  return { ok: true, booking: record };
}

export function textResult(payload) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
  };
}

export function errorResult(payload) {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    isError: true,
  };
}
