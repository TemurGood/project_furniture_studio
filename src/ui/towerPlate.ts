import { unitsOnFloor } from '../building/generate';
import type { Building } from '../building/types';
import { t } from '../i18n';
import type { Lang } from '../types';

export function renderFloorPlate(
  host: HTMLElement,
  building: Building,
  floor: number,
  selectedId: string | null,
  lang: Lang,
  onSelect: (id: string) => void,
): void {
  const units = unitsOnFloor(building, floor);
  const byCode = new Map(units.map((u) => [u.slot.code, u]));
  host.replaceChildren();
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 220 168');
  svg.setAttribute('class', 'floor-plate');
  svg.setAttribute('role', 'img');

  const core = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
  core.setAttribute('x', '78');
  core.setAttribute('y', '62');
  core.setAttribute('width', '64');
  core.setAttribute('height', '44');
  core.setAttribute('class', 'plate-core');
  svg.append(core);
  const coreLabel = document.createElementNS('http://www.w3.org/2000/svg', 'text');
  coreLabel.setAttribute('x', '110');
  coreLabel.setAttribute('y', '88');
  coreLabel.setAttribute('class', 'plate-core-label');
  coreLabel.textContent = lang === 'uz' ? 'lift' : 'лифт';
  svg.append(coreLabel);

  if (floor === 0) {
    const park = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    park.setAttribute('x', '110');
    park.setAttribute('y', '36');
    park.setAttribute('class', 'plate-num');
    park.textContent = t(lang, 'hud.parking');
    svg.append(park);
    const stairBox = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    stairBox.setAttribute('x', '8');
    stairBox.setAttribute('y', '62');
    stairBox.setAttribute('width', '62');
    stairBox.setAttribute('height', '44');
    stairBox.setAttribute('rx', '3');
    stairBox.setAttribute('class', 'plate-core');
    svg.append(stairBox);
    const stairLab = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    stairLab.setAttribute('x', '39');
    stairLab.setAttribute('y', '88');
    stairLab.setAttribute('class', 'plate-core-label');
    stairLab.textContent = t(lang, 'hud.stairs');
    svg.append(stairLab);
    host.append(svg);
    return;
  }

  const cells: Array<{ code: string; x: number; y: number; w: number; h: number }> = [
    { code: 'A', x: 8, y: 8, w: 66, h: 50 },
    { code: 'B', x: 78, y: 8, w: 64, h: 50 },
    { code: 'C', x: 146, y: 8, w: 66, h: 50 },
    { code: 'D', x: 8, y: 110, w: 66, h: 50 },
    { code: 'E', x: 78, y: 110, w: 64, h: 50 },
    { code: 'F', x: 146, y: 110, w: 66, h: 50 },
  ];

  for (const cell of cells) {
    const unit = byCode.get(cell.code);
    if (!unit) continue;
    const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    g.setAttribute('class', `plate-unit${unit.id === selectedId ? ' is-on' : ''}${unit.slot.corner ? ' is-corner' : ''}`);
    g.style.cursor = 'pointer';
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    rect.setAttribute('x', String(cell.x));
    rect.setAttribute('y', String(cell.y));
    rect.setAttribute('width', String(cell.w));
    rect.setAttribute('height', String(cell.h));
    rect.setAttribute('rx', '3');
    const t1 = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t1.setAttribute('x', String(cell.x + cell.w / 2));
    t1.setAttribute('y', String(cell.y + 20));
    t1.setAttribute('class', 'plate-num');
    t1.textContent = unit.number;
    const t2 = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    t2.setAttribute('x', String(cell.x + cell.w / 2));
    t2.setAttribute('y', String(cell.y + 36));
    t2.setAttribute('class', 'plate-meta');
    t2.textContent = `${unit.rooms}${lang === 'uz' ? 'x' : 'к'} · ${unit.areaM2} m²`;
    g.append(rect, t1, t2);
    g.addEventListener('click', () => onSelect(unit.id));
    svg.append(g);
  }

  host.append(svg);
}
