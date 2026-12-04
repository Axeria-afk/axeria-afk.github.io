import { connectPortfolio, mediaBucket, publicDocument, requireResult } from './portfolio-cloud.mjs';

async function loadPublishedPortfolio() {
  const client = await connectPortfolio(undefined, { publicOnly: true });
  if (!client) return;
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
  const objects = new Map(content.projects.flatMap(project =>
    Object.entries(project.media).map(([kind, path]) => [project.id + ':' + kind, path])));
  for (const [slot, sound] of Object.entries(content.sound.slots)) {
    if (sound.path) objects.set('site-audio:' + slot, sound.path);
  }
  const signed = new Map();
  window.portfolioOnlineMedia = key => {
    const path = objects.get(key);
    if (!path) return Promise.resolve('');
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
  window.dispatchEvent(new CustomEvent('portfolio:published', { detail: content }));
}

loadPublishedPortfolio().catch(error => console.error('Chargement du portfolio partagé', error.message));
