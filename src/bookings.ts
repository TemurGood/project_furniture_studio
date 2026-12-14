import './styles.css';

export interface ViewingBooking {
  id?: string;
  name?: string;
  phone?: string;
  datetime?: string;
  apartmentNumber?: string;
  createdAt?: string;
}

const POLL_MS = 3000;
const TZ = 'Asia/Tashkent';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Record<string, string | boolean | number | undefined | null>,
  children?: (Node | string)[],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'className') node.className = String(v);
      else if (k === 'text') node.textContent = String(v);
      else if (typeof v === 'boolean') {
        if (v) node.setAttribute(k, '');
      } else node.setAttribute(k, String(v));
    }
  }
  if (children) {
    for (const c of children) node.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

function formatWhen(value: string | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return new Intl.DateTimeFormat('ru-RU', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

async function loadBookings(): Promise<ViewingBooking[]> {
  try {
    const res = await fetch(`/booking.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function sortNewestFirst(rows: ViewingBooking[]): ViewingBooking[] {
  return [...rows].sort((a, b) => {
    const ta = new Date(a.createdAt || a.datetime || 0).getTime();
    const tb = new Date(b.createdAt || b.datetime || 0).getTime();
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });
}

function renderTable(tbody: HTMLTableSectionElement, empty: HTMLElement, rows: ViewingBooking[]): void {
  tbody.replaceChildren();
  if (rows.length === 0) {
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  for (const row of sortNewestFirst(rows)) {
    tbody.append(
      el('tr', {}, [
        el('td', { text: formatWhen(row.createdAt) }),
        el('td', { text: row.name?.trim() || '—' }),
        el('td', { text: row.phone?.trim() || '—' }),
        el('td', { text: row.apartmentNumber != null ? String(row.apartmentNumber) : '—' }),
        el('td', { text: formatWhen(row.datetime) }),
      ]),
    );
  }
}

function boot(): void {
  const root = document.querySelector('#app');
  if (!root) throw new Error('#app missing');

  const status = el('p', { className: 'bookings-status', text: 'Обновление…' });
  const empty = el('p', { className: 'bookings-empty', text: 'Заявок пока нет' });
  empty.hidden = true;

  const thead = el('thead', {}, [
    el('tr', {}, [
      el('th', { text: 'Создано' }),
      el('th', { text: 'Имя' }),
      el('th', { text: 'Телефон' }),
      el('th', { text: 'Квартира' }),
      el('th', { text: 'Показ' }),
    ]),
  ]);
  const tbody = el('tbody');
  const table = el('table', { className: 'bookings-table' }, [thead, tbody]);
  const tableWrap = el('div', { className: 'bookings-table-wrap' }, [table]);

  root.append(
    el('header', { className: 'chrome' }, [
      el('div', { className: 'brand-block' }, [
        el('h1', { className: 'brand', text: 'Residence Aurora' }),
        el('p', { className: 'tagline', text: 'Заявки на показ' }),
      ]),
      el('div', { className: 'chrome-actions' }, [
        el('a', { className: 'ghost-link', href: '/', text: '← Планировщик' }),
      ]),
    ]),
    el('main', { className: 'bookings-main' }, [
      el('div', { className: 'bookings-panel' }, [
        el('div', { className: 'bookings-head' }, [
          el('h2', { className: 'section-title', text: 'Заявки на показ' }),
          status,
        ]),
        empty,
        tableWrap,
      ]),
    ]),
  );

  let lastFingerprint = '';

  const refresh = async (): Promise<void> => {
    const rows = await loadBookings();
    const fingerprint = JSON.stringify(rows);
    if (fingerprint !== lastFingerprint) {
      lastFingerprint = fingerprint;
      renderTable(tbody, empty, rows);
    } else if (rows.length === 0) {
      empty.hidden = false;
    }
    const now = new Intl.DateTimeFormat('ru-RU', {
      timeZone: TZ,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date());
    status.textContent = `Обновлено ${now} · каждые 3 с`;
  };

  void refresh();
  window.setInterval(() => {
    void refresh();
  }, POLL_MS);
}

boot();
