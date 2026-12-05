/** Round to nearest 1 cm integer snap. */
export function snapCm(value: number): number {
  return Math.round(value);
}

/** Three.js scene units are meters. */
export function cmToM(cm: number): number {
  return cm / 100;
}

export function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function uid(prefix = 'p'): string {
  return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}
