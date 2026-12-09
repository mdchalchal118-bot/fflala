function normalizeHex(hex: string): string | null {
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned;
  return null;
}

function darkenHex(hex: string, amount = 0.14): string {
  const r = Math.max(0, Math.round(parseInt(hex.slice(1, 3), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(hex.slice(3, 5), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(hex.slice(5, 7), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

export function applyDynamicAccentTheme(primaryColor?: string): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const valid = primaryColor ? normalizeHex(primaryColor) : null;
  const accent = valid || '#12B83B';
  const hover = darkenHex(accent, 0.14);

  root.style.setProperty('--theme-accent-green', accent);
  root.style.setProperty('--theme-accent-green-hover', hover);
}
