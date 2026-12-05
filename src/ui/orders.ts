import type { Store } from '../store';
import type { Order } from '../types';
import { t } from '../i18n';
import type { ToastStack } from './toasts';

export function buildOrder(store: Store, contact: string, note: string): Order {
  const unit = store.getSelectedUnit();
  return {
    createdAt: new Date().toISOString(),
    lang: store.state.lang,
    room: { ...store.state.room },
    userHeightCm: store.state.userHeightCm,
    placements: store.state.placements
      .filter((p) => !unit || p.id.startsWith(`${unit.id}-`))
      .map((p) => ({ ...p, size: { ...p.size } })),
    contact: contact.trim() || undefined,
    note: note.trim() || undefined,
    apartment: unit
      ? {
          number: unit.number,
          floor: unit.floor,
          rooms: unit.rooms,
          areaM2: unit.areaM2,
          corner: unit.slot.corner,
        }
      : undefined,
  };
}

export function downloadOrderJson(order: Order): void {
  const blob = new Blob([`${JSON.stringify(order, null, 2)}\n`], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `gfs-order-${order.createdAt.slice(0, 19).replace(/[:T]/g, '-')}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function submitOrder(
  store: Store,
  contact: string,
  note: string,
  toasts: ToastStack,
): Promise<void> {
  const order = buildOrder(store, contact, note);
  const lang = store.state.lang;
  try {
    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(order),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    toasts.show(t(lang, 'order.success'), { tone: 'ok' });
  } catch {
    downloadOrderJson(order);
    toasts.show(t(lang, 'order.fail'), { tone: 'info' });
  }
}
