import { describe, it, expect } from 'vitest';
import { RECAPTCHA_SITE_KEY, isDebugHost } from '../src/lib/app-check-config.js';

describe('app-check-config', () => {
  it('expone la clave de sitio de reCAPTCHA Enterprise', () => {
    expect(RECAPTCHA_SITE_KEY).toBe('6LfFuD0uAAAAAJRs88Xh2Mf70O6t1xKG9jsm3b9x');
  });

  it('usa token de depuración solo en hosts locales', () => {
    expect(isDebugHost('localhost')).toBe(true);
    expect(isDebugHost('127.0.0.1')).toBe(true);
    expect(isDebugHost('agile-assessment-5a117.web.app')).toBe(false);
    expect(isDebugHost('agile-assessment-5a117.firebaseapp.com')).toBe(false);
    expect(isDebugHost('localhost.evil.com')).toBe(false);
  });
});
