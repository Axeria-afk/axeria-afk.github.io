import { connectPortfolio, mediaBucket, publicDocument, requireResult } from './portfolio-cloud.mjs?v=liens-1';
import { astrenServices, profileHref, profileIcon, profileServices, profileValue } from './portfolio-links.mjs?v=astren-1';

function showLinks(group, services, values) {
  const links = services.flatMap(service => {
    let value;
    try { value = profileValue(service, values?.[service.id]); } catch { return []; }
    if (!value) return [];
    const link = document.createElement('a');
    link.className = 'platform-link';
    link.dataset.platform = service.id;
    link.href = profileHref(service, value);
    link.title = service.name;
    link.setAttribute('aria-label', service.name);
    if (service.id !== 'email') {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.append(profileIcon(service));
    return link;
  });
  group.replaceChildren(...links);
  group.hidden = !links.length;
  return links.length;
}

async function loadPublishedPortfolio() {
  const client = await connectPortfolio(undefined, { publicOnly: true });
  if (!client) return;
  window.portfolioLikeApi = {
    read: async visitor => requireResult(await client.rpc('read_portfolio_likes', { visitor })),
    set: async (project, visitor, desired) => requireResult(await client.rpc('set_portfolio_like', { project, visitor, desired })),
  };
  window.dispatchEvent(new Event('portfolio:likes-ready'));
  window.portfolioOnlineSubmit = async (kind, input) => {
    requireResult(await client.rpc('submit_portfolio_inbox', { entry_kind: kind, input }));
  };
  client.rpc('read_portfolio_reviews').then(result => {
    const reviews = requireResult(result);
    window.dispatchEvent(new CustomEvent('portfolio:reviews', { detail: reviews }));
  }).catch(error => console.error('Chargement des avis', error.message));
  const row = requireResult(await client.from('portfolio_published')
    .select('payload').eq('id', 1).maybeSingle());
  if (!row) return;

  const content = publicDocument(row.payload);
  const hasSharedProjects = Array.isArray(row.payload.projects);
  const profileCount = showLinks(document.getElementById('publicProfileLinks'), profileServices, content.profileLinks);
  document.getElementById('publicProfileTitle').hidden = !profileCount;
  const homeLinks = document.getElementById('homeProfileLinks');
  if (homeLinks) showLinks(homeLinks, profileServices, content.profileLinks);
  const artistLinks = document.getElementById('astrenPlatformLinks');
  if (artistLinks) showLinks(artistLinks, astrenServices, content.home.astren?.links);
  const objects = new Map(content.projects.flatMap(project =>
    Object.entries(project.media).map(([kind, path]) => [project.id + ':' + kind, path])));
  const demoPath = content.home.demoAudio?.path;
  const hasSharedDemo = typeof demoPath === 'string' && /^home-demo\/audio\/[0-9a-f-]{36}\.[a-z0-9]{1,8}$/.test(demoPath);
  if (hasSharedDemo) objects.set('home-demo:audio', demoPath);
  for (const [slot, sound] of Object.entries(content.sound.slots)) {
    if (sound.path) objects.set('site-audio:' + slot, sound.path);
  }
  const signed = new Map();
  window.portfolioOnlineMedia = key => {
    const path = objects.get(key);
    if (!path) return hasSharedProjects || key.startsWith('site-audio:') ? Promise.resolve('') : undefined;
    const cached = signed.get(path);
    if (cached?.expires > Date.now()) return cached.url;

    const url = client.storage.from(mediaBucket).createSignedUrl(path, 3600)
      .then(result => requireResult(result).signedUrl)
      .catch(() => {
        signed.delete(path);
        return '';
      });
    signed.set(path, { expires: Date.now() + 55 * 60 * 1000, url });
    return url;
  };
  window.dispatchEvent(new CustomEvent('portfolio:sound-published', { detail: content.sound }));
  window.dispatchEvent(new CustomEvent('portfolio:published', { detail: {
    ...content,
    hasSharedProjects,
    hasSharedCategories: Array.isArray(row.payload.categories),
    hasSharedHome: Boolean(row.payload.home),
    hasSharedDemo,
  } }));
}

loadPublishedPortfolio()
  .catch(error => console.error('Chargement du portfolio partagé', error.message))
  .finally(() => window.dispatchEvent(new Event('portfolio:sound-ready')));
