// Envío de webhooks con protección SSRF: solo https hacia direcciones públicas.
// Riesgo residual: DNS rebinding entre la resolución y el fetch (la IP podría cambiar
// en ese intervalo). Mitigación completa requeriría fijar la IP en el socket.
const dns = require('node:dns');
const net = require('node:net');

const TIMEOUT_MS = 5000;

function ipv4ToInt(ip) {
  return ip.split('.').reduce((acc, oct) => (acc << 8) + Number(oct), 0) >>> 0;
}

function inV4Range(ip, base, bits) {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const V4_PRIVATE = [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
];

/** true si la IP (v4 o v6) es privada, loopback, link-local, reservada o multicast. */
function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) return V4_PRIVATE.some(([base, bits]) => inV4Range(ip, base, bits));
  if (!net.isIPv6(ip)) return true;
  const lower = ip.toLowerCase();
  const mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateAddress(mapped[1]);
  if (lower === '::' || lower === '::1') return true;
  const first = parseInt(lower.split(':')[0] || '0', 16);
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 ULA
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return false;
}

function reject(reason) {
  return new Error(`webhook_url_rejected: ${reason}`);
}

/** Valida la URL y que todas sus IPs resueltas sean públicas. Devuelve el URL parseado. */
async function assertSafeWebhookUrl(url, lookup = dns.promises.lookup) {
  let u;
  try {
    u = new URL(url);
  } catch {
    throw reject('url inválida');
  }
  if (u.protocol !== 'https:') throw reject('solo https');
  if (u.username || u.password) throw reject('credenciales en la url');
  if (u.port && u.port !== '443') throw reject('puerto no permitido');

  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addresses = net.isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (!addresses.length) throw reject('host sin direcciones');
  if (addresses.some((a) => isPrivateAddress(a.address))) throw reject('dirección privada');
  return u;
}

/** POST JSON a un webhook validado. No sigue redirecciones. */
async function postWebhook(url, payload, { lookup, fetchImpl = fetch } = {}) {
  await assertSafeWebhookUrl(url, lookup);
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    redirect: 'manual',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return { status: res.status };
}

module.exports = { isPrivateAddress, assertSafeWebhookUrl, postWebhook };
