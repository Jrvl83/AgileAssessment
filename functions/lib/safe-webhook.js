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

/** Convierte una IPv6 (incluida la forma con IPv4 final) a 16 bytes. null si no es válida. */
function ipv6ToBytes(ip) {
  let str = ip.toLowerCase().split('%')[0];
  const v4 = str.match(/(\d+\.\d+\.\d+\.\d+)$/);
  if (v4) {
    if (!net.isIPv4(v4[1])) return null;
    const o = v4[1].split('.').map(Number);
    str = str.slice(0, -v4[1].length) + ((o[0] << 8) | o[1]).toString(16) + ':' + ((o[2] << 8) | o[3]).toString(16);
  }
  const halves = str.split('::');
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(':') : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  const groups = [...head, ...Array(fill).fill('0'), ...tail];
  if (groups.length !== 8) return null;
  const bytes = [];
  for (const g of groups) {
    const n = parseInt(g, 16);
    if (!/^[0-9a-f]{1,4}$/.test(g) || Number.isNaN(n)) return null;
    bytes.push(n >> 8, n & 0xff);
  }
  return bytes;
}

const allZero = (arr) => arr.every((b) => b === 0);
const v4From = (bytes, i) => bytes.slice(i, i + 4).join('.');

/** true si la IP (v4 o v6) es privada, loopback, link-local, reservada o multicast.
 *  Para IPv6 con una IPv4 embebida (mapeada, compatible, NAT64, 6to4) se evalúa la IPv4. */
function isPrivateAddress(ip) {
  if (net.isIPv4(ip)) return V4_PRIVATE.some(([base, bits]) => inV4Range(ip, base, bits));
  if (!net.isIPv6(ip)) return true;
  const b = ipv6ToBytes(ip);
  if (!b) return true;
  if (allZero(b.slice(0, 10)) && b[10] === 0xff && b[11] === 0xff) return isPrivateAddress(v4From(b, 12)); // ::ffff:0:0/96
  if (allZero(b.slice(0, 12))) return true; // ::/96 (incluye ::, ::1 y IPv4-compatible)
  if (b[0] === 0x00 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b && allZero(b.slice(4, 12)))
    return isPrivateAddress(v4From(b, 12)); // 64:ff9b::/96 NAT64
  if (b[0] === 0x20 && b[1] === 0x02) return isPrivateAddress(v4From(b, 2)); // 2002::/16 6to4
  if ((b[0] & 0xfe) === 0xfc) return true; // fc00::/7 ULA
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0x80) return true; // fe80::/10 link-local
  if (b[0] === 0xff) return true; // ff00::/8 multicast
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
