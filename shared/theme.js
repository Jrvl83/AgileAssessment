// Tema claro/oscuro de la web. Preferencia: 'light' | 'dark' | 'system' (por defecto).

const KEY = 'al-theme';
const PREFS = ['light', 'dark', 'system'];
const listeners = new Set();
let mq = null;
let applied = null;

function readPref() {
  try {
    const v = localStorage.getItem(KEY);
    return PREFS.includes(v) ? v : 'system';
  } catch {
    return 'system';
  }
}

let pref = 'system';

function systemTheme() {
  return mq && mq.matches ? 'dark' : 'light';
}

function resolve() {
  return pref === 'system' ? systemTheme() : pref;
}

function apply() {
  const t = resolve();
  document.documentElement.dataset.theme = t;
  if (t !== applied) {
    const changed = applied !== null;
    applied = t;
    if (changed) listeners.forEach((cb) => cb(t));
  }
}

export function initTheme() {
  pref = readPref();
  if (!mq && typeof window !== 'undefined' && window.matchMedia) {
    mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', () => {
      if (pref === 'system') apply();
    });
  }
  apply();
}

export function getThemePreference() {
  return pref;
}

export function setThemePreference(p) {
  if (!PREFS.includes(p)) return;
  pref = p;
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* almacenamiento no disponible: la preferencia dura la sesión */
  }
  apply();
}

export function currentTheme() {
  return applied ?? resolve();
}

export function onThemeChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
