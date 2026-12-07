export const profileServices = [
  { id: 'linkedin', name: 'LinkedIn', hosts: ['linkedin.com', 'lnkd.in'], icon: '<path fill="currentColor" fill-rule="evenodd" d="M5 2h14a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Zm1.8 7.6v8.1h2.5V9.6H6.8ZM8 5.7a1.45 1.45 0 1 0 0 2.9 1.45 1.45 0 0 0 0-2.9Zm3.1 3.9v8.1h2.5v-4.1c0-1.1.4-1.8 1.4-1.8 1 0 1.3.8 1.3 1.8v4.1h2.5V13c0-2.3-1.2-3.6-3-3.6-1 0-1.8.4-2.2 1.1V9.6h-2.5Z"/>' },
  { id: 'instagram', name: 'Instagram', hosts: ['instagram.com'], icon: '<g fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.1"/></g><circle cx="17.4" cy="6.8" r="1.2" fill="currentColor"/>' },
  { id: 'soundcloud', name: 'SoundCloud', hosts: ['soundcloud.com', 'snd.sc'], icon: '<path fill="currentColor" d="M1 13h1v4H1zm2-2h1v6H3zm2 1h1v5H5zm2-3h1v8H7zm2-1h1v9H9zm2-1a5.8 5.8 0 0 1 7.8 4.4A3 3 0 1 1 21 17H11z"/>' },
  { id: 'email', name: 'E-mail', icon: '<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="m3.7 7 8.3 6 8.3-6"/></g>' },
  { id: 'tidal', name: 'TIDAL', hosts: ['tidal.com'], icon: '<path fill="currentColor" d="m2 8 3.4-3.4L8.7 8l-3.3 3.4L2 8Zm6.7 0L12 4.6 15.3 8 12 11.4 8.7 8Zm6.6 0 3.3-3.4L22 8l-3.4 3.4L15.3 8ZM8.7 15.5l3.3-3.4 3.3 3.4-3.3 3.4Z"/>' },
  { id: 'deezer', name: 'Deezer', hosts: ['deezer.com', 'deezer.page.link'], icon: '<path fill="currentColor" d="M12 21S2 15.1 2 8.7C2 4.7 6.7 3 9.5 5.5L12 8l2.5-2.5C17.3 3 22 4.7 22 8.7 22 15.1 12 21 12 21Z"/><path d="M6 9v3m2-4v7m2-6v8m2-7v9m2-10v8m2-9v7m2-6v3" stroke="#1a2131" stroke-width=".8" stroke-linecap="round"/>' },
  { id: 'applemusic', name: 'Apple Music', hosts: ['music.apple.com'], icon: '<rect x="2" y="2" width="20" height="20" rx="5" fill="currentColor"/><path d="M10 15.5V8l7-1.6v7.4M10 9.7l7-1.6" fill="none" stroke="#1a2131" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="8.3" cy="15.9" rx="2.1" ry="1.5" transform="rotate(-18 8.3 15.9)" fill="#1a2131"/><ellipse cx="15.3" cy="14.1" rx="2.1" ry="1.5" transform="rotate(-18 15.3 14.1)" fill="#1a2131"/>' },
  { id: 'spotify', name: 'Spotify', hosts: ['spotify.com', 'spotify.link'], icon: '<circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M6.5 9.2c4.2-1.1 8.6-.5 11.6 1.3M7.3 12.5c3.5-.8 7-.3 9.7 1.2M8 15.5c2.8-.6 5.6-.2 7.8 1" stroke="#1a2131" stroke-width="1.45" stroke-linecap="round" fill="none"/>' },
  { id: 'youtube', name: 'YouTube', hosts: ['youtube.com', 'youtu.be'], icon: '<path fill="currentColor" d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.7 12 4.7 12 4.7s-5.9 0-7.6.5a2.8 2.8 0 0 0-2 2A29 29 0 0 0 2 12a29 29 0 0 0 .4 4.8 2.8 2.8 0 0 0 2 2c1.7.5 7.6.5 7.6.5s5.9 0 7.6-.5a2.8 2.8 0 0 0 2-2A29 29 0 0 0 22 12a29 29 0 0 0-.4-4.8ZM10 15.3V8.7l5.7 3.3Z"/>' },
];

export const astrenServices = [
  ...['spotify', 'soundcloud', 'youtube', 'applemusic', 'deezer', 'tidal']
    .map(id => profileServices.find(service => service.id === id)),
  { id: 'bandcamp', name: 'Bandcamp', hosts: ['bandcamp.com'], icon: '<path fill="currentColor" d="M7 6h15l-5 12H2z"/>' },
];

export const projectServices = [
  ...['youtube', 'spotify', 'deezer', 'tidal', 'applemusic']
    .map(id => profileServices.find(service => service.id === id)),
  { id: 'tiktok', name: 'TikTok', hosts: ['tiktok.com'], icon: '<path fill="currentColor" d="M14 2h3a5 5 0 0 0 5 5v3a8 8 0 0 1-5-1.7v7.2a5.5 5.5 0 1 1-5.5-5.5H13v3h-1.5a2.5 2.5 0 1 0 2.5 2.5V2Z"/>' },
];

export function profileIcon(service) {
  const graphic = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  graphic.setAttribute('viewBox', '0 0 24 24');
  graphic.setAttribute('aria-hidden', 'true');
  graphic.setAttribute('focusable', 'false');
  graphic.innerHTML = service.icon;
  return graphic;
}

export function profileValue(service, input) {
  const value = typeof input === 'string' ? input.trim() : '';
  if (!value) return '';
  if (service.id === 'email') {
    if (value.length > 254 || !/^[a-z0-9.!#$%&'*+/=^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value)) {
      throw new Error('Renseigne une adresse e-mail valide.');
    }
    return value;
  }
  const error = 'Renseigne un lien HTTPS de ' + service.name + '.';
  let url;
  const address = service.id === 'linkedin' && !value.includes('://')
    ? 'https://' + value
    : value;
  try { url = new URL(address); } catch { throw new Error(error); }
  if (url.protocol !== 'https:' || url.username || url.password ||
      !service.hosts.some(host => url.hostname === host || url.hostname.endsWith('.' + host))) {
    throw new Error(error);
  }
  if (url.href.length > 1000) throw new Error('Ce lien est trop long.');
  return url.href;
}

export function readProfileLinks(values) {
  const result = {};
  for (const service of profileServices) {
    try {
      const value = profileValue(service, values?.[service.id]);
      if (value) result[service.id] = value;
    } catch {}
  }
  return result;
}

export function profileHref(service, value) {
  const validated = profileValue(service, value);
  return service.id === 'email'
    ? 'mailto:' + encodeURIComponent(validated).replace('%40', '@')
    : validated;
}
