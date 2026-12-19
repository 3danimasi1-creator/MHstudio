import dns from 'node:dns/promises';
import net from 'node:net';

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const trimmed = ip.trim().toLowerCase();
  if (!trimmed) return true;

  const ipVersion = net.isIP(trimmed);
  if (ipVersion === 4) {
    return isPrivateIpv4(trimmed);
  }
  if (ipVersion === 6) {
    if (trimmed === '::1' || trimmed === '::') return true;
    if (trimmed.startsWith('fc') || trimmed.startsWith('fd')) return true; // Unique local fc00::/7
    if (trimmed.startsWith('fe8') || trimmed.startsWith('fe9') || trimmed.startsWith('fea') || trimmed.startsWith('feb')) {
      return true; // Link-local fe80::/10
    }
    if (trimmed.startsWith('::ffff:')) {
      const mapped = trimmed.slice('::ffff:'.length);
      if (net.isIP(mapped) === 4) {
        return isPrivateIpv4(mapped);
      }
      return true;
    }
    return false;
  }

  return true;
}

export function validatePublicHttpUrl(raw: string): URL | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  if (parsed.username || parsed.password) return null;

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host) return null;
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return null;
  }

  if (net.isIP(host) !== 0 && isPrivateOrReservedIp(host)) {
    return null;
  }

  return parsed;
}

export async function assertPublicDnsResolution(hostname: string): Promise<void> {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (net.isIP(host) !== 0) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error('Alamat jaringan privat tidak diizinkan.');
    }
    return;
  }

  const records = await dns.lookup(host, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Host audio tidak dapat ditemukan.');
  }
  for (const rec of records) {
    if (isPrivateOrReservedIp(rec.address)) {
      throw new Error('Alamat tujuan diarahkan ke jaringan privat dan ditolak.');
    }
  }
}

export const AUDIUS_ID_REGEX = /^[a-zA-Z0-9]{1,24}$/;

export function isValidAudiusId(id: string): boolean {
  return AUDIUS_ID_REGEX.test(id.trim());
}

export function isAllowedAudioContentType(contentType: string | null, pathname: string): boolean {
  const ct = (contentType || '').toLowerCase().split(';')[0].trim();
  if (ct.startsWith('audio/')) return true;
  if (ct === 'application/ogg') return true;
  if (ct === 'application/octet-stream' && /\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(pathname)) {
    return true;
  }
  return false;
}
