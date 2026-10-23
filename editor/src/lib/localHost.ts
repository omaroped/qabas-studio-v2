/** The studio listens on 127.0.0.1 only. A browser reaches it under another name only through DNS rebinding:
 *  a website points its own name at 127.0.0.1, so the page counts as "same origin" with the studio. Real visits
 *  always carry a local name in Host (and in Origin, when there is one), so anything else is refused. */
const LOCAL = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

export function isLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/\.$/, '');
  return LOCAL.has(h) || h.endsWith('.localhost');
}

/** Host header ("127.0.0.1:8765", "[::1]:8765", "localhost") -> is it a local name? */
export function isLocalHostHeader(host: string | null): boolean {
  if (!host) return false;
  try { return isLocalHostname(new URL(`http://${host}`).hostname); }
  catch (e) { console.warn('local API: bad Host header', host, e); return false; }
}

/** A request may use the local API when Host is local and Origin (browsers send it on writes) is absent or the
 *  same local origin. CLI and MCP clients send no Origin; they still send Host. */
export function localRequestAllowed(host: string | null, origin: string | null, fetchSite: string | null): boolean {
  if (!isLocalHostHeader(host)) return false;
  if (fetchSite === 'cross-site') return false;
  if (!origin) return true;
  try {
    const o = new URL(origin);
    return isLocalHostname(o.hostname) && o.host === host!.toLowerCase();
  } catch (e) { console.warn('local API: bad Origin header', origin, e); return false; }
}
