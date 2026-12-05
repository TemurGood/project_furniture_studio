export interface ToastOptions {
  tone?: 'error' | 'ok' | 'info';
  ms?: number;
}

export class ToastStack {
  private root: HTMLElement;
  private max = 3;

  constructor(root: HTMLElement) {
    this.root = root;
    this.root.classList.add('toast-stack');
  }

  show(message: string, opts: ToastOptions = {}): void {
    const el = document.createElement('div');
    el.className = `toast toast--${opts.tone ?? 'info'}`;
    el.textContent = message;
    this.root.prepend(el);
    requestAnimationFrame(() => el.classList.add('toast--in'));

    while (this.root.children.length > this.max) {
      this.root.lastElementChild?.remove();
    }

    const ms = opts.ms ?? 3800;
    window.setTimeout(() => {
      el.classList.remove('toast--in');
      el.classList.add('toast--out');
      window.setTimeout(() => el.remove(), 280);
    }, ms);
  }
}
