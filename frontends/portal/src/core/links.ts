export type PlayerLink = {kind: 'match'; id: string; shared?: boolean}
  | {kind: 'game' | 'invite' | 'rematch' | 'app-login'; id: string}
  | {kind: 'screen'; id: 'games' | 'matches' | 'local'};

const productionOrigins = ['https://buildplay.fun', 'https://www.buildplay.fun'];

export function trustedPlayerUrl(raw: string, baseUrl: string): URL | null {
  try {
    const base = new URL(baseUrl), url = new URL(raw, base);
    if (url.username || url.password) return null;
    if (url.protocol === 'buildplay:') return url;
    if (!['https:', 'http:'].includes(url.protocol)) return null;
    return url.origin === base.origin || (productionOrigins.includes(base.origin) && productionOrigins.includes(url.origin)) ? url : null;
  } catch { return null; }
}

/** Shared by cold starts, native URL events and browser history navigation. */
export function playerLink(raw: string, baseUrl: string): PlayerLink | null {
  const url = trustedPlayerUrl(raw, baseUrl);
  if (!url) return null;
  const path = url.protocol === 'buildplay:' && url.hostname === 'invite' ? `/invite${url.pathname}` : url.pathname;
  const sharedMatch = /^\/invite\/match-([A-Za-z0-9_-]{1,128})\/?$/.exec(path);
  if (sharedMatch) return {kind: 'match', id: sharedMatch[1], shared: true};
  const canonicalInvite = /^\/invite\/([a-z]{4})\/?$/.exec(path);
  if (canonicalInvite) return {kind: 'invite', id: canonicalInvite[1]};
  const legacyInvite = /^\/i\/([A-Za-z0-9_-]+)$/.exec(path);
  if (legacyInvite) return {kind: 'invite', id: legacyInvite[1]};
  const fragment = new URLSearchParams(url.hash.slice(1));
  if (path === '/auth/app-login') {
    const id = fragment.get('app-login');
    return id && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? {kind: 'app-login', id} : null;
  }
  if (!['', '/', '/portal', '/portal/', '/static/portal.html', '/static/app/', '/static/app/index.html'].includes(path)) return null;
  for (const kind of ['app-login', 'rematch', 'invite', 'match', 'game'] as const) {
    const id = fragment.get(kind) || (kind !== 'app-login' ? url.searchParams.get(kind) : null);
    if (id && /^[A-Za-z0-9_-]{1,128}$/.test(id)) return {kind, id};
  }
  const screen = url.hash.slice(1);
  if (['games', 'matches', 'local'].includes(screen)) return {kind: 'screen', id: screen as 'games' | 'matches' | 'local'};
  // Retired Portal destinations return to the catalog. An empty fragment
  // leaves cold-start restoration of a saved match undisturbed.
  return screen ? {kind: 'screen', id: 'games'} : null;
}

export function matchInvitePath(code: string): string | null {
  return /^[a-z]{4}$/.test(code) ? `/invite/${code}` : null;
}

export function matchInviteUrl(code: string, baseUrl: string): string | null {
  const path = matchInvitePath(code);
  if (!path) return null;
  try { return new URL(path, baseUrl).href; } catch { return null; }
}
