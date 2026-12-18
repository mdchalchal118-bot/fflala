const UNLOCKED_TOOLS_KEY = 'lala_unlocked_tools_v1';

export function readUnlockedToolsMap(): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(UNLOCKED_TOOLS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    // Ignore storage access errors
  }
  return {};
}

export function markToolUnlocked(toolId: string, orderCode: string): Record<string, string> {
  const current = readUnlockedToolsMap();
  const next = { ...current, [toolId]: orderCode };
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(UNLOCKED_TOOLS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage access errors
  }
  return next;
}

export function isPaidTool(tool: { pricingMode?: string; price?: number }): boolean {
  return tool.pricingMode === 'paid' && Number(tool.price) > 0;
}

export function isPaidServiceItem(item: { pricingMode?: string; price: number }): boolean {
  return item.pricingMode !== 'free' && Number(item.price) > 0;
}
