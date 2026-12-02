import { describe, it, expect, vi } from 'vitest';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { isPrivateAddress, assertSafeWebhookUrl, postWebhook } = require('../functions/lib/safe-webhook.js');

const publicLookup = async () => [{ address: '93.184.216.34', family: 4 }];
const privateLookup = async () => [{ address: '10.0.0.5', family: 4 }];
const mixedLookup = async () => [
  { address: '93.184.216.34', family: 4 },
  { address: '127.0.0.1', family: 4 },
];

describe('isPrivateAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '0.0.0.0',
    '100.64.0.1',
    '::1',
    '::',
    'fc00::1',
    'fe80::1',
    '::ffff:10.0.0.1',
  ])('%s es privada', (ip) => {
    expect(isPrivateAddress(ip)).toBe(true);
  });

  it.each(['8.8.8.8', '172.32.0.1', '93.184.216.34', '2606:4700::1'])('%s es pública', (ip) => {
    expect(isPrivateAddress(ip)).toBe(false);
  });
});

describe('assertSafeWebhookUrl', () => {
  it.each(['http://x.com/a', 'ftp://x.com', 'https://user:pw@x.com/', 'https://x.com:22/', 'no-es-url'])(
    'rechaza %s',
    async (url) => {
      await expect(assertSafeWebhookUrl(url, publicLookup)).rejects.toThrow(/webhook_url_rejected/);
    },
  );

  it('rechaza un host que resuelve a IP privada', async () => {
    await expect(assertSafeWebhookUrl('https://evil.test/x', privateLookup)).rejects.toThrow(/webhook_url_rejected/);
  });

  it('rechaza si alguna de las IPs resueltas es privada', async () => {
    await expect(assertSafeWebhookUrl('https://evil.test/x', mixedLookup)).rejects.toThrow(/webhook_url_rejected/);
  });

  it('rechaza IP privada literal sin resolver DNS', async () => {
    await expect(assertSafeWebhookUrl('https://169.254.169.254/latest', publicLookup)).rejects.toThrow(
      /webhook_url_rejected/,
    );
  });

  it('acepta https público', async () => {
    const u = await assertSafeWebhookUrl('https://hooks.example.com/a', publicLookup);
    expect(u.hostname).toBe('hooks.example.com');
  });

  it('acepta puerto 443 explícito', async () => {
    await expect(assertSafeWebhookUrl('https://hooks.example.com:443/a', publicLookup)).resolves.toBeTruthy();
  });
});

describe('postWebhook', () => {
  it('no llama a fetch si la URL es rechazada', async () => {
    const fetchImpl = vi.fn();
    await expect(postWebhook('https://evil.test/x', { a: 1 }, { lookup: privateLookup, fetchImpl })).rejects.toThrow(
      /webhook_url_rejected/,
    );
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('envía POST JSON sin seguir redirecciones y devuelve el status', async () => {
    const fetchImpl = vi.fn(async () => ({ status: 202 }));
    const res = await postWebhook('https://hooks.example.com/a', { a: 1 }, { lookup: publicLookup, fetchImpl });
    expect(res).toEqual({ status: 202 });
    const [url, opts] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://hooks.example.com/a');
    expect(opts.method).toBe('POST');
    expect(opts.redirect).toBe('manual');
    expect(JSON.parse(opts.body)).toEqual({ a: 1 });
    expect(opts.signal).toBeDefined();
  });
});
