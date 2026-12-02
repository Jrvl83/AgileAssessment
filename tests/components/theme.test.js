import { vi, describe, test, expect, beforeEach, afterEach } from 'vitest';

let mqListeners;
let systemDark;

function installMatchMedia() {
  mqListeners = [];
  window.matchMedia = vi.fn((q) => ({
    media: q,
    get matches() { return systemDark; },
    addEventListener: (_e, cb) => mqListeners.push(cb),
    removeEventListener: (_e, cb) => { mqListeners = mqListeners.filter((x) => x !== cb); },
  }));
}

async function freshTheme() {
  vi.resetModules();
  return import('../../shared/theme.js');
}

beforeEach(() => {
  systemDark = false;
  installMatchMedia();
  localStorage.clear();
  delete document.documentElement.dataset.theme;
});

afterEach(() => vi.restoreAllMocks());

describe('theme', () => {
  test('sin preferencia sigue al sistema oscuro', async () => {
    systemDark = true;
    const t = await freshTheme();
    t.initTheme();
    expect(t.getThemePreference()).toBe('system');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(t.currentTheme()).toBe('dark');
  });

  test('setThemePreference fija el tema y avisa', async () => {
    systemDark = true;
    const t = await freshTheme();
    t.initTheme();
    const cb = vi.fn();
    t.onThemeChange(cb);
    t.setThemePreference('light');
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(t.getThemePreference()).toBe('light');
    expect(cb).toHaveBeenCalledWith('light');
  });

  test('localStorage que lanza no rompe: usa el sistema', async () => {
    systemDark = true;
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    const t = await freshTheme();
    expect(() => t.initTheme()).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(() => t.setThemePreference('light')).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  test('cambio del sistema con preferencia "system" dispara onThemeChange', async () => {
    const t = await freshTheme();
    t.initTheme();
    const cb = vi.fn();
    const off = t.onThemeChange(cb);
    systemDark = true;
    mqListeners.forEach((l) => l({ matches: true }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(cb).toHaveBeenCalledWith('dark');
    off();
    systemDark = false;
    mqListeners.forEach((l) => l({ matches: false }));
    expect(cb).toHaveBeenCalledTimes(1);
  });

  test('cambio del sistema con preferencia fija no cambia el tema', async () => {
    const t = await freshTheme();
    t.initTheme();
    t.setThemePreference('light');
    systemDark = true;
    mqListeners.forEach((l) => l({ matches: true }));
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});

test('applyAccent usa el acento claro al imprimir desde modo oscuro', async () => {
  systemDark = true;
  vi.resetModules();
  const t = await import('../../shared/theme.js');
  t.initTheme();
  const { applyAccent, accentFor } = await import('../../shared/brand.js');
  const off = applyAccent('#1a1a6e');
  const root = document.documentElement.style;
  expect(root.getPropertyValue('--al-action')).toBe(accentFor('dark', '#1a1a6e').action);
  window.dispatchEvent(new Event('beforeprint'));
  expect(root.getPropertyValue('--al-action')).toBe('#1a1a6e');
  window.dispatchEvent(new Event('afterprint'));
  expect(root.getPropertyValue('--al-action')).toBe(accentFor('dark', '#1a1a6e').action);
  off();
});
