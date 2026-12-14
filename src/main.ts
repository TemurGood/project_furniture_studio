import './styles.css';
import type { CatalogFile } from './types';
import { Store } from './store';
import { t } from './i18n';
import { CanvasPlan } from './plan2d/canvasPlan';
import { RoomScene } from './scene3d/roomScene';
import { MiniMap } from './ui/minimap';
import { ToastStack } from './ui/toasts';
import { downloadOrderJson, buildOrder, submitOrder } from './ui/orders';
import { renderFloorPlate } from './ui/towerPlate';
import { facadeLabel } from './building/generate';
import { roomsLabel } from './building/layouts';
import type { ApartmentSale } from './building/types';

async function loadCatalog(): Promise<CatalogFile> {
  const res = await fetch('/data/catalog.json');
  if (!res.ok) throw new Error('Failed to load catalog');
  return res.json();
}

async function loadApartments(): Promise<ApartmentSale[]> {
  const res = await fetch('/apartments.json');
  if (!res.ok) throw new Error('Failed to load apartments');
  const data = await res.json();
  return Array.isArray(data) ? data : [];
}

function formatPriceSum(price: number, lang: 'ru' | 'uz'): string {
  const formatted = price.toLocaleString(lang === 'uz' ? 'uz-UZ' : 'ru-RU');
  return lang === 'uz' ? `${formatted} so'm` : `${formatted} сум`;
}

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

function numInput(id: string, value: number, min = 1, max = 2000): HTMLInputElement {
  return el('input', {
    id,
    type: 'number',
    value,
    min,
    max,
    step: 1,
  }) as HTMLInputElement;
}

async function boot(): Promise<void> {
  const [catalog, sales] = await Promise.all([loadCatalog(), loadApartments()]);
  const store = new Store(catalog.items, sales);
  const maybeRoot = document.querySelector('#app');
  if (!maybeRoot) throw new Error('#app missing');
  const root: HTMLElement = maybeRoot as HTMLElement;

  const brand = el('h1', { className: 'brand' });
  const tagline = el('p', { className: 'tagline' });
  const langRu = el('button', { type: 'button', 'data-lang': 'ru' });
  const langUz = el('button', { type: 'button', 'data-lang': 'uz' });
  const heightInput = numInput('user-height', store.state.userHeightCm, 100, 230);
  heightInput.className = 'height-field';
  const heightLabel = el('label', {}, [document.createTextNode(''), heightInput]);
  const enterBtn = el('button', { type: 'button' });
  const exitBtn = el('button', { type: 'button', className: 'ghost' });
  exitBtn.hidden = true;

  const towerTitle = el('h2', { className: 'section-title' });
  const floorLabel = el('label', { className: 'floor-label' });
  const floorStrip = el('div', { className: 'floor-strip' });
  const plateHost = el('div', { className: 'plate-host' });
  const unitMeta = el('div', { className: 'unit-meta' });
  const towerHint = el('p', { className: 'hint' });

  const roomTitle = el('h2', { className: 'section-title' });
  const roomW = numInput('room-w', store.state.room.width, 100, 2000);
  const roomL = numInput('room-l', store.state.room.length, 100, 2000);
  const roomH = numInput('room-h', store.state.room.height, 200, 500);
  roomW.disabled = true;
  roomL.disabled = true;
  roomH.disabled = true;
  const labW = el('label', {}, ['', roomW]);
  const labL = el('label', {}, ['', roomL]);
  const labH = el('label', {}, ['', roomH]);

  const catalogTitle = el('h2', { className: 'section-title' });
  const catalogList = el('div', { className: 'catalog-list' });
  const pickW = numInput('pick-w', store.state.pickerSize.width);
  const pickH = numInput('pick-h', store.state.pickerSize.height);
  const pickL = numInput('pick-l', store.state.pickerSize.length);
  const labPW = el('label', {}, ['', pickW]);
  const labPH = el('label', {}, ['', pickH]);
  const labPL = el('label', {}, ['', pickL]);
  const addBtn = el('button', { type: 'button' });
  const restageBtn = el('button', { type: 'button', className: 'ghost' });
  const hallBtn = el('button', { type: 'button', className: 'ghost' });

  const selectedTitle = el('h2', { className: 'section-title' });
  const selW = numInput('sel-w', 0);
  const selH = numInput('sel-h', 0);
  const selL = numInput('sel-l', 0);
  const labSW = el('label', {}, ['', selW]);
  const labSH = el('label', {}, ['', selH]);
  const labSL = el('label', {}, ['', selL]);
  const rotateBtn = el('button', { type: 'button', className: 'ghost' });
  const findBtn = el('button', { type: 'button' });
  const removeBtn = el('button', { type: 'button', className: 'danger' });
  const selectedBlock = el('div', { className: 'selected-block' });
  const placeholderNote = el('p', { className: 'placeholder-note' });
  const hint = el('p', { className: 'hint' });

  const orderTitle = el('h2', { className: 'section-title' });
  const contactInput = el('input', {
    type: 'text',
    id: 'contact',
  }) as HTMLInputElement;
  const noteInput = el('textarea', { id: 'note', rows: 2 }) as HTMLTextAreaElement;
  const labContact = el('label', {}, ['', contactInput]);
  const labNote = el('label', {}, ['', noteInput]);
  const submitBtn = el('button', { type: 'button' });
  const downloadBtn = el('button', { type: 'button', className: 'ghost' });

  const planLabel = el('div', { className: 'pane-label' });
  const viewLabel = el('div', { className: 'pane-label' });
  const emptyCta = el('div', { className: 'empty-cta' });
  const walkBanner = el('div', { className: 'walk-banner' });
  const crosshair = el('div', { className: 'walk-crosshair', 'aria-hidden': 'true' });
  const locHud = el('div', { className: 'walk-loc' });
  const locTitle = el('div', { className: 'walk-loc-title' });
  const locDetail = el('div', { className: 'walk-loc-detail' });
  locHud.append(locTitle, locDetail);
  const mapWrap = el('div', { className: 'walk-map' });
  const mapLabel = el('div', { className: 'walk-map-label' });
  const mapCanvas = el('canvas', { id: 'mini-map' }) as HTMLCanvasElement;
  mapWrap.append(mapLabel, mapCanvas);
  const elevPanel = el('div', { className: 'elev-panel' });
  const elevTitle = el('h3');
  const elevGrid = el('div', { className: 'elev-grid' });
  elevPanel.append(elevTitle, elevGrid);

  const canvas = el('canvas', { id: 'plan-canvas' }) as HTMLCanvasElement;
  const sceneRoot = el('div', { id: 'scene-root' });
  const toastRoot = el('div');

  root.replaceChildren(
    el('header', { className: 'chrome' }, [
      el('div', { className: 'brand-block' }, [brand, tagline]),
      el('div', { className: 'chrome-actions' }, [
        el('a', { className: 'ghost-link', href: '/bookings.html', text: 'Заявки на показ' }),
        el('div', { className: 'lang-toggle' }, [langRu, langUz]),
        heightLabel,
        enterBtn,
        exitBtn,
      ]),
    ]),
    el('div', { className: 'shell' }, [
      el('aside', { className: 'sidebar' }, [
        el('section', { className: 'tower-section' }, [
          towerTitle,
          floorLabel,
          floorStrip,
          plateHost,
          unitMeta,
          towerHint,
        ]),
        el('section', {}, [
          roomTitle,
          el('div', { className: 'field-row' }, [labW, labL, labH]),
        ]),
        el('section', {}, [
          catalogTitle,
          catalogList,
          el('div', { className: 'field-row', style: 'margin-top:0.55rem' }, [labPW, labPH, labPL]),
          el('div', { className: 'actions', style: 'margin-top:0.55rem' }, [addBtn, restageBtn, hallBtn]),
        ]),
        el('section', {}, [
          selectedTitle,
          selectedBlock,
          el('div', { className: 'field-row' }, [labSW, labSH, labSL]),
          el('div', { className: 'actions', style: 'margin-top:0.55rem' }, [
            rotateBtn,
            findBtn,
            removeBtn,
          ]),
          placeholderNote,
          hint,
        ]),
        el('section', {}, [
          orderTitle,
          labContact,
          labNote,
          el('div', { className: 'actions', style: 'margin-top:0.55rem' }, [
            submitBtn,
            downloadBtn,
          ]),
        ]),
      ]),
      el('main', { className: 'workspace' }, [
        el('div', { className: 'pane pane-2d' }, [planLabel, canvas, emptyCta]),
        el('div', { className: 'pane pane-3d' }, [viewLabel, sceneRoot]),
      ]),
    ]),
    toastRoot,
  );

  const toasts = new ToastStack(toastRoot);
  const plan = new CanvasPlan(canvas, store);
  const scene = new RoomScene(sceneRoot, store);
  sceneRoot.append(locHud, walkBanner, crosshair, mapWrap, elevPanel);
  const mini = new MiniMap(mapCanvas, store);
  mini.resize();

  function renderElevGrid(): void {
    const floors = store.state.building.floors;
    const cur = store.state.walkFloor;
    elevGrid.replaceChildren();
    const mk = (label: string, floor: number) => {
      const b = el('button', {
        type: 'button',
        className: floor === cur ? 'is-on' : '',
        text: label,
      });
      b.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        (e.currentTarget as HTMLButtonElement).blur();
        store.rideElevator(floor);
        scene.relockLook();
      });
      elevGrid.append(b);
    };
    mk(t(store.state.lang, 'elev.park'), 0);
    for (let f = 1; f <= floors; f++) mk(String(f), f);
  }

  let lastElevKey = '';

  scene.setWalkChangeHandler((on) => {
    enterBtn.hidden = on;
    exitBtn.hidden = !on;
    walkBanner.classList.toggle('visible', on);
    crosshair.classList.toggle('visible', on);
    locHud.classList.toggle('visible', on);
    mapWrap.classList.toggle('visible', on);
    if (!on) elevPanel.classList.remove('visible');
  });
  scene.setHudHandler((frame) => {
    walkBanner.textContent = frame.hint;
    locTitle.textContent = frame.locTitle;
    locDetail.textContent = frame.locDetail;
    mini.draw(frame.xM, frame.zM, frame.yaw);
    const showCabin = frame.inElevator;
    elevPanel.classList.toggle('visible', showCabin);
    if (showCabin) {
      const k = `${store.state.walkFloor}:${store.state.lang}`;
      if (k !== lastElevKey) {
        lastElevKey = k;
        renderElevGrid();
      }
    }
  });

  let lastViolationKey = '';

  function renderCatalog(): void {
    catalogList.replaceChildren();
    for (const item of store.state.catalog) {
      const btn = el('button', {
        type: 'button',
        className: `catalog-item${store.state.pickerCatalogId === item.id ? ' active' : ''}`,
      });
      btn.append(
        document.createTextNode(item.name[store.state.lang]),
        el('small', {
          text: `${item.defaultSize.width}×${item.defaultSize.height}×${item.defaultSize.length} ${t(store.state.lang, 'cm')}`,
        }),
      );
      btn.addEventListener('click', () => store.setPickerCatalog(item.id));
      catalogList.append(btn);
    }
  }

  function applyI18n(): void {
    const lang = store.state.lang;
    document.documentElement.lang = lang;
    document.title = t(lang, 'page.title');
    brand.textContent = t(lang, 'brand');
    tagline.textContent = t(lang, 'tagline');
    langRu.textContent = t(lang, 'lang.ru');
    langUz.textContent = t(lang, 'lang.uz');
    langRu.classList.toggle('active', lang === 'ru');
    langUz.classList.toggle('active', lang === 'uz');
    heightLabel.childNodes[0].textContent = t(lang, 'userHeight');
    enterBtn.textContent = t(lang, 'enterRoom');
    exitBtn.textContent = t(lang, 'exitRoom');
    towerTitle.textContent = t(lang, 'tower');
    floorLabel.textContent = t(lang, 'tower.floor');
    towerHint.textContent = t(lang, 'tower.hint');
    roomTitle.textContent = t(lang, 'room');
    labW.childNodes[0].textContent = t(lang, 'room.width');
    labL.childNodes[0].textContent = t(lang, 'room.length');
    labH.childNodes[0].textContent = t(lang, 'room.height');
    catalogTitle.textContent = t(lang, 'catalog');
    labPW.childNodes[0].textContent = t(lang, 'size.width');
    labPH.childNodes[0].textContent = t(lang, 'size.height');
    labPL.childNodes[0].textContent = t(lang, 'size.length');
    addBtn.textContent = t(lang, 'addItem');
    restageBtn.textContent = t(lang, 'restage');
    hallBtn.textContent = t(lang, 'hallway');
    selectedTitle.textContent = t(lang, 'selected');
    labSW.childNodes[0].textContent = t(lang, 'size.width');
    labSH.childNodes[0].textContent = t(lang, 'size.height');
    labSL.childNodes[0].textContent = t(lang, 'size.length');
    rotateBtn.textContent = t(lang, 'rotate');
    findBtn.textContent = t(lang, 'findPlace');
    removeBtn.textContent = t(lang, 'remove');
    placeholderNote.textContent = t(lang, 'placeholder.model');
    hint.textContent = t(lang, 'hint.keys');
    orderTitle.textContent = t(lang, 'order.unit');
    labContact.childNodes[0].textContent = t(lang, 'order.contact');
    labNote.childNodes[0].textContent = t(lang, 'order.note');
    submitBtn.textContent = t(lang, 'order.submit');
    downloadBtn.textContent = t(lang, 'order.download');
    planLabel.textContent = t(lang, 'plan2d');
    viewLabel.textContent = t(lang, 'view3d');
    emptyCta.textContent = t(lang, 'empty.cta');
    walkBanner.textContent = t(lang, 'walk.hint');
    elevTitle.textContent = t(lang, 'elev.title');
    mapLabel.textContent = t(lang, 'map.title');
    root.classList.remove('fade-lang');
    void (root as HTMLElement).offsetWidth;
    root.classList.add('fade-lang');
    renderCatalog();
    renderTower();
  }

  function renderTower(): void {
    const lang = store.state.lang;
    const { building, selectedFloor, selectedUnitId } = store.state;
    floorStrip.replaceChildren();
    const pBtn = el('button', {
      type: 'button',
      className: `floor-btn${selectedFloor === 0 ? ' active' : ''}`,
      text: t(lang, 'elev.park'),
      title: t(lang, 'hud.parking'),
    });
    pBtn.addEventListener('click', () => store.setFloor(0));
    floorStrip.append(pBtn);
    for (let f = building.floors; f >= 1; f--) {
      const btn = el('button', {
        type: 'button',
        className: `floor-btn${f === selectedFloor ? ' active' : ''}`,
        text: String(f),
      });
      btn.addEventListener('click', () => store.setFloor(f));
      floorStrip.append(btn);
    }
    renderFloorPlate(plateHost, building, selectedFloor, selectedUnitId, lang, (id) =>
      store.selectUnit(id),
    );
    const unit = store.getSelectedUnit();
    unitMeta.replaceChildren();
    const loc = store.state.spaceLabel[lang];
    unitMeta.append(el('div', { className: 'unit-line', text: loc }));
    if (unit && (store.state.walkSpace === 'unit' || store.state.walkSpace === 'floor')) {
      const pos = unit.slot.corner ? t(lang, 'tower.corner') : t(lang, 'tower.mid');
      unitMeta.append(
        el('div', {
          className: 'unit-line',
          text: `${roomsLabel(unit.rooms, lang)} · ${pos} · ${unit.areaM2} m²`,
        }),
        el('div', {
          className: 'unit-line muted',
          text: `${t(lang, 'tower.facade')}: ${facadeLabel(unit.slot.facades, lang)}`,
        }),
      );
      if (unit.price != null && unit.status) {
        unitMeta.append(
          el('div', {
            className: 'unit-line',
            text: `${t(lang, 'tower.price')}: ${formatPriceSum(unit.price, lang)}`,
          }),
          el('div', {
            className: 'unit-line muted',
            text: `${t(lang, 'tower.status')}: ${
              unit.status === 'продана' ? t(lang, 'tower.status.sold') : t(lang, 'tower.status.sale')
            }`,
          }),
        );
      }
    }
  }

  function syncSelectedFields(): void {
    const p = store.getSelected();
    const disabled = !p;
    for (const input of [selW, selH, selL, rotateBtn, findBtn, removeBtn]) {
      if (input instanceof HTMLInputElement) input.disabled = disabled;
      else (input as HTMLButtonElement).disabled = disabled;
    }
    if (p) {
      selW.value = String(p.size.width);
      selH.value = String(p.size.height);
      selL.value = String(p.size.length);
      selectedBlock.textContent = store.nameOf(p.catalogId);
    } else {
      selectedBlock.textContent = '—';
    }
  }

  function syncPickerFields(): void {
    pickW.value = String(store.state.pickerSize.width);
    pickH.value = String(store.state.pickerSize.height);
    pickL.value = String(store.state.pickerSize.length);
  }

  function onStoreChange(): void {
    emptyCta.classList.toggle(
      'visible',
      (store.state.walkSpace === 'unit' || store.state.walkSpace === 'floor') &&
        store.state.placements.length === 0,
    );
    if (!store.state.walkMode) {
      walkBanner.textContent = t(store.state.lang, 'walk.hint');
    }
    renderCatalog();
    syncSelectedFields();
    syncPickerFields();
    heightInput.value = String(store.state.userHeightCm);
    roomW.value = String(store.state.room.width);
    roomL.value = String(store.state.room.length);
    roomH.value = String(store.state.room.height);
    renderTower();

    // Toast new violations for selected / last changed
    const { violations, selectedId } = store.state;
    if (selectedId && violations[selectedId]) {
      const key = `${selectedId}:${JSON.stringify(violations[selectedId])}`;
      if (key !== lastViolationKey) {
        lastViolationKey = key;
        toasts.show(store.violationMessage(violations[selectedId]), { tone: 'error' });
      }
    } else if (selectedId && !violations[selectedId]) {
      lastViolationKey = '';
    }
  }

  store.subscribe(onStoreChange);
  applyI18n();
  onStoreChange();

  langRu.addEventListener('click', () => {
    store.setLang('ru');
    applyI18n();
  });
  langUz.addEventListener('click', () => {
    store.setLang('uz');
    applyI18n();
  });

  heightInput.addEventListener('change', () => {
    store.setUserHeight(Number(heightInput.value));
  });

  const bindRoom = (input: HTMLInputElement, key: 'width' | 'length' | 'height') => {
    input.addEventListener('change', () => {
      store.setRoom({ [key]: Number(input.value) });
    });
  };
  bindRoom(roomW, 'width');
  bindRoom(roomL, 'length');
  bindRoom(roomH, 'height');

  const bindPick = (input: HTMLInputElement, key: 'width' | 'height' | 'length') => {
    input.addEventListener('change', () => {
      store.setPickerSize({ [key]: Number(input.value) });
    });
  };
  bindPick(pickW, 'width');
  bindPick(pickH, 'height');
  bindPick(pickL, 'length');

  addBtn.addEventListener('click', () => {
    const p = store.addFromPicker();
    if (!p) return;
    if (store.state.violations[p.id]) {
      toasts.show(store.violationMessage(store.state.violations[p.id]), { tone: 'error' });
    }
  });
  restageBtn.addEventListener('click', () => {
    if (store.state.walkSpace !== 'unit' && store.state.walkSpace !== 'floor') return;
    store.restageFurniture();
    toasts.show(t(store.state.lang, 'toast.restage'), { tone: 'ok' });
  });
  hallBtn.addEventListener('click', () => store.goToHallway());

  const bindSel = (input: HTMLInputElement, key: 'width' | 'height' | 'length') => {
    input.addEventListener('change', () => {
      store.updateSelectedSize({ [key]: Number(input.value) });
    });
  };
  bindSel(selW, 'width');
  bindSel(selH, 'height');
  bindSel(selL, 'length');

  rotateBtn.addEventListener('click', () => store.rotateSelected());
  removeBtn.addEventListener('click', () => store.removeSelected());
  findBtn.addEventListener('click', () => {
    const result = store.findPlaceSelected();
    toasts.show(t(store.state.lang, result.messageKey, result.vars), {
      tone: result.ok ? 'ok' : 'error',
    });
  });

  enterBtn.addEventListener('click', () => scene.enterWalk());
  exitBtn.addEventListener('click', () => scene.exitWalk());

  submitBtn.addEventListener('click', () => {
    void submitOrder(store, contactInput.value, noteInput.value, toasts);
  });
  downloadBtn.addEventListener('click', () => {
    downloadOrderJson(buildOrder(store, contactInput.value, noteInput.value));
    toasts.show(t(store.state.lang, 'order.downloaded'), { tone: 'ok' });
  });

  window.addEventListener('keydown', (e) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (e.code === 'KeyR') {
      e.preventDefault();
      store.rotateSelected();
    } else if (e.code === 'Delete' || e.code === 'Backspace') {
      if (store.state.selectedId) {
        e.preventDefault();
        store.removeSelected();
      }
    } else if (e.code === 'Escape' && store.state.walkMode) {
      scene.exitWalk();
    }
  });

  // Keep references alive for HMR-less SPA
  void plan;
}

boot().catch((err) => {
  console.error(err);
  document.body.textContent = String(err);
});
