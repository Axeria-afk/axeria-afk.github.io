import { portfolioConfig } from './portfolio-config.mjs';
import { soundSlots, soundVolumes } from './portfolio-sound.mjs';
import { readProfileLinks } from './portfolio-links.mjs';

export const mediaBucket = 'portfolio-media';

export function checkedConfig(config = portfolioConfig) {
  if (!config.url && !config.publishableKey) return null;
  const url = new URL(config.url);
  if (url.protocol !== 'https:' || !/^[a-z0-9]+\.supabase\.co$/.test(url.hostname) ||
      url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error('URL Supabase invalide.');
  }
  const key = config.publishableKey.trim();
  let publicKey = key.startsWith('sb_publishable_');
  if (!publicKey && key.split('.').length === 3) {
    try {
      const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      publicKey = payload.role === 'anon';
    } catch {}
  }
  if (!publicKey) throw new Error('Utilise uniquement la clé publique Supabase.');
  return { url: url.origin, key };
}

export async function connectPortfolio(config = checkedConfig(), { publicOnly = false } = {}) {
  if (!config) return null;
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  return createClient(config.url, config.key, {
    auth: { persistSession: !publicOnly, autoRefreshToken: !publicOnly, detectSessionInUrl: false },
  });
}

export function requireResult(result) {
  if (result.error) throw result.error;
  return result.data;
}

export function checkedLinks(lines) {
  return String(lines ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const url = new URL(line);
    if (url.protocol !== 'https:' || url.username || url.password) {
      throw new Error('Les liens doivent commencer par https://.');
    }
    return url.href;
  });
}

export function normalizeSound(input) {
  const fade = Number(input?.fade ?? 850);
  return {
    fade: Number.isFinite(fade) ? Math.min(10000, Math.max(0, fade)) : 850,
    slots: Object.fromEntries(Object.keys(soundSlots).map(slot => {
      const value = input?.slots?.[slot];
      const volume = Number(value?.volume ?? soundVolumes[slot]);
      const path = value?.path;
      const safePath = typeof path === 'string' && path.startsWith('ambience/' + slot + '/') &&
        /^[a-z0-9/_.-]+$/i.test(path) && !path.includes('..');
      return [slot, {
        volume: Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) : soundVolumes[slot],
        ...(safePath ? { path } : {}),
      }];
    })),
  };
}

export function publicDocument(payload) {
  const projects = Array.isArray(payload?.projects) ? payload.projects : [];
  const categories = Array.isArray(payload?.categories) ? payload.categories : [];
  const allowedMedia = ['cover', 'audio', 'video'];
  return {
    home: payload?.home ?? { fr: {}, en: {} },
    profileLinks: readProfileLinks(payload?.profileLinks),
    sound: normalizeSound(payload?.sound),
    categories: categories.filter(item => typeof item?.id === 'string' &&
      typeof item.fr === 'string' && typeof item.en === 'string'),
    projects: projects.filter(project => Number.isSafeInteger(project?.id) && typeof project.title === 'string')
      .map(project => {
        const media = Object.fromEntries(allowedMedia.filter(kind =>
          typeof project.media?.[kind] === 'string' && /^[a-z0-9/_.-]+$/i.test(project.media[kind]) &&
          !project.media[kind].includes('..'),
        ).map(kind => [kind, project.media[kind]]));
        const links = Array.isArray(project.links) ? project.links.flatMap(value => {
          try { return checkedLinks(value); } catch { return []; }
        }) : [];
        return {
          id: project.id, title: project.title, desc: String(project.desc ?? ''),
          en: String(project.en ?? project.desc ?? ''), details: String(project.details ?? ''),
          projectRole: String(project.projectRole ?? ''), categoryId: String(project.categoryId ?? ''),
          clipStart: Math.max(0, Number(project.clipStart) || 0),
          clipEnd: project.clipEnd == null ? null : Math.max(0, Number(project.clipEnd) || 0),
          glow: /^#[0-9a-f]{6}$/i.test(project.glow ?? '') ? project.glow : '#6367af',
          media, links,
          hasCover: Boolean(media.cover), hasAudio: Boolean(media.audio), hasVideo: Boolean(media.video),
        };
      }),
  };
}

export async function signedMedia(client, paths) {
  const unique = [...new Set(paths)];
  if (!unique.length) return new Map();
  const rows = requireResult(await client.storage.from(mediaBucket).createSignedUrls(unique, 3600));
  return new Map(rows.filter(row => row.path && row.signedUrl).map(row => [row.path, row.signedUrl]));
}
