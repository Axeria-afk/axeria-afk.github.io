import { checkedConfig, checkedLinks, connectPortfolio, mediaBucket, requireResult, normalizeSound } from './portfolio-cloud.mjs?v=liens-1';
import { synthSound, soundSlots, soundVolumes } from './portfolio-sound.mjs';
import { astrenServices, profileIcon, profileServices, profileValue, projectServices, readProfileLinks } from './portfolio-links.mjs?v=linkedin-1';

const get = id => document.getElementById(id);
const workspace = get('workspace');
const login = get('login');
const editor = get('project');
const notifications = get('status');
const initialCategories = [
  ['sound', 'Sound design', 'Sound design'], ['music', 'Musique', 'Music'],
  ['film', 'Film', 'Film'], ['trailer', 'Bande-annonce', 'Trailer'],
  ['feature', 'Long métrage', 'Feature film'], ['short', 'Court métrage', 'Short film'],
  ['cartoon', 'Cartoon', 'Cartoon'], ['animation', 'Animation', 'Animation'],
  ['documentary', 'Documentaire', 'Documentary'],
].map(([id, fr, en]) => ({ id, fr, en }));
const homeFields = {
  heroEyebrow: 'Surtitre de présentation', firstName: 'Prénom', lastName: 'Nom',
  heroTitle: 'Métier', specialties: 'Spécialités', heroText: 'Présentation',
  seeProjects: 'Bouton des projets', contactMe: 'Bouton de contact',
  featuredLabel: 'Surtitre des projets à la une', featuredTitle: 'Titre des projets à la une',
  allProjects: 'Bouton de tous les projets', artistLabel: 'Surtitre de l’espace artiste',
  artistName: 'Nom d’artiste', artistText: 'Présentation artistique',
  discoverArtist: 'Bouton de l’espace artiste',
};
const mediaTypes = ['cover', 'audio', 'video'];
const fields = ['title', 'categoryId', 'projectRole', 'desc', 'details'];
const starterPublicCount = 3;
let client;
let draft;
let saved;
let revision;
let published;
let publishedProjectCount = 0;
let selected;
let removedProject;
let busy = false;
let isAdmin = false;
let activePanel = 'workProjects';
const changes = new Set();
const pendingProjectForms = new Map();
const pendingProjectLinks = new Map();
const editableProjectFields = [...fields, 'clipStart', 'clipEnd'];
const editKinds = { workHome: 'home', workLinks: 'profileLinks', workCategories: 'categories', workSound: 'sound' };
let publishedSound = normalizeSound();
let mediaPreviewVersion = 0;
let soundPreviewVersion = 0;
let stopBuiltInSound;
let dragging;
let profileActive;

const announce = message => { notifications.textContent = message; };

function node(tag, value) {
  const element = document.createElement(tag);
  if (value !== undefined) element.textContent = value;
  return element;
}

function button(text, handler, label) {
  const element = node('button', text);
  element.type = 'button';
  if (label) element.setAttribute('aria-label', label);
  element.addEventListener('click', handler);
  return element;
}

function syncRevisions() {
  get('revisions').textContent = published === null ? 'Cartes de départ en ligne' : 'Version en ligne ' + published;
  get('draftCount').textContent = draft.projects.length;
  get('publicCount').textContent = publishedProjectCount;
  get('categoryCount').textContent = draft.categories.length;
  get('draftState').hidden = changes.size === 0;
  get('saveOrder').hidden = activePanel !== 'workProjects' || !changes.has('order');
  get('saveChanges').hidden = activePanel === 'workInbox';
  get('saveChanges').disabled = activePanel === 'workProjects' && !selected;
}

function markDirty(kind = activePanel === 'workProjects' ? 'project:' + selected?.id : editKinds[activePanel]) {
  if (kind) changes.add(kind);
  syncRevisions();
}

function markSoundDirty() {
  markDirty('sound');
  paintSoundStatus();
}

for (const tab of document.querySelectorAll('[data-panel]')) {
  tab.addEventListener('click', () => {
    activePanel = tab.dataset.panel;
    for (const item of document.querySelectorAll('[data-panel]')) {
      item.setAttribute('aria-pressed', String(item === tab));
      get(item.dataset.panel).hidden = item !== tab;
    }
    if (tab.dataset.panel !== 'workSound') closeSoundPreview();
    if (tab.dataset.panel !== 'workHome') get('homeDemoPreview')?.pause();
    if (tab.dataset.panel !== 'workProjects') get('mediaPreview').querySelector('audio,video')?.pause();
    if (tab.dataset.panel === 'workInbox') loadInbox();
    if (tab.dataset.panel === 'workAstren' && draft) paintAstren();
    if (draft) syncRevisions();
  });
}

window.addEventListener('beforeunload', event => {
  if (!changes.size) return;
  event.preventDefault();
  event.returnValue = '';
});

let inboxOffset = 0;
const pageSize = 20;
function inboxEntry(row) {
  const article = node('article');
  article.className = 'inbox-entry';
  const message = row.payload;
  article.append(node('h3', row.kind === 'contact' ? message.subject : message.name));
  const details = [row.kind === 'contact' ? message.name : [message.role, message.company].filter(Boolean).join(' · '),
    new Date(row.created_at).toLocaleString('fr')].filter(Boolean);
  const metadata = node('p', details.join(' · '));
  metadata.className = 'hint';
  article.append(metadata, node('p', message.message));
  if (row.kind === 'contact' && message.email) {
    const reply = node('a', 'Répondre à ' + message.email);
    reply.href = 'mailto:' + encodeURIComponent(message.email);
    article.append(reply);
  }
  const actions = node('div');
  actions.className = 'inline-actions';
  if (row.kind === 'review' && row.status !== 'published') {
    actions.append(button('Publier l’avis', () => updateInbox(row.id, 'published')));
  }
  if (row.status !== 'archived') actions.append(button(row.status === 'published' ? 'Retirer du site et archiver' : 'Archiver', () => updateInbox(row.id, 'archived')));
  else actions.append(button('Remettre en attente', () => updateInbox(row.id, 'pending')));
  article.append(actions);
  return article;
}

async function fetchInbox(append) {
  const kind = get('inboxKind').value;
  const status = get('inboxFilter').value;
  const list = get('inboxItems');
  const offset = append ? inboxOffset : 0;
  let query = client.from('portfolio_inbox').select('id,kind,status,payload,created_at')
    .eq('status', status).order('created_at', { ascending: false }).range(offset, offset + pageSize - 1);
  if (kind !== 'all') query = query.eq('kind', kind);
  const rows = requireResult(await query);
  if (!append) list.replaceChildren();
  for (const row of rows) list.append(inboxEntry(row));
  if (!append && !rows.length) list.append(node('p', 'Aucun élément dans cette vue.'));
  inboxOffset = offset + rows.length;
  get('moreInbox').hidden = rows.length < pageSize;
}

function loadInbox(append = false) {
  run('Chargement des messages…', async () => {
    await fetchInbox(append);
    announce('Messages et avis à jour.');
  });
}

function updateInbox(id, nextStatus) {
  run('Mise à jour…', async () => {
    requireResult(await client.rpc('set_portfolio_inbox_status', { entry_id: id, next_status: nextStatus }));
    await fetchInbox(false);
    announce(nextStatus === 'published' ? 'Avis publié sur le site.' : 'État mis à jour.');
  });
}

get('refreshInbox').addEventListener('click', () => loadInbox());
get('moreInbox').addEventListener('click', () => loadInbox(true));
get('inboxKind').addEventListener('change', () => loadInbox());
get('inboxFilter').addEventListener('change', () => loadInbox());

async function mediaUrl(path) {
  return requireResult(await client.storage.from(mediaBucket).createSignedUrl(path, 3600)).signedUrl;
}

function showMedia(project) {
  const list = mediaTypes.filter(kind => project.media?.[kind]);
  get('mediaStatus').textContent = list.length
    ? 'Ajoutés : ' + list.map(kind => ({ cover: 'pochette', audio: 'audio', video: 'vidéo' })[kind]).join(', ')
    : 'Aucun média ajouté.';
  get('removePlayback').hidden = !project.media?.audio && !project.media?.video;
  get('removeCover').hidden = !project.media?.cover;
}

function showMediaTransfer(message = '') {
  const transfer = get('mediaTransfer');
  transfer.hidden = !message;
  transfer.textContent = message;
}

async function paintMediaPreview(project) {
  const version = ++mediaPreviewVersion;
  const area = get('mediaPreview');
  const buttons = ['markClipStart', 'markClipEnd', 'playClip'].map(get);
  area.replaceChildren();
  area.hidden = true;
  for (const element of buttons) element.hidden = true;
  if (!project?.media) return;

  const playback = project.media.video ? 'video' : project.media.audio ? 'audio' : null;
  const images = project.media.cover ? ['cover'] : [];
  const kinds = playback ? [...images, playback] : images;
  const media = await Promise.all(kinds.map(kind => mediaUrl(project.media[kind]).catch(() => null)));
  if (version !== mediaPreviewVersion || selected !== project) return;

  for (const [index, kind] of kinds.entries()) {
    if (!media[index]) {
      if (kind === playback) showMediaTransfer('Le fichier est associé au projet, mais son aperçu est indisponible. Réimporte-le si nécessaire.');
      continue;
    }
    const element = node(kind === 'cover' ? 'img' : kind);
    if (kind === 'cover') {
      element.alt = 'Pochette du projet';
      element.decoding = 'async';
    } else {
      element.controls = true;
      element.preload = 'metadata';
      element.playsInline = true;
      const coverAt = kinds.indexOf('cover');
      if (kind === 'video' && coverAt !== -1 && media[coverAt]) element.poster = media[coverAt];
      element.addEventListener('loadedmetadata', () => {
        for (const button of buttons) button.hidden = false;
      });
      element.addEventListener('error', () => {
        if (version !== mediaPreviewVersion || selected !== project) return;
        showMediaTransfer(kind === 'audio'
          ? 'Le fichier a été reçu, mais le navigateur ne peut pas le lire. Essaie un WAV PCM ou un MP3.'
          : 'Le fichier a été reçu, mais le navigateur ne peut pas le lire. Essaie un MP4 H.264/AAC.');
      });
      element.addEventListener('timeupdate', () => {
        if (element.previewEnd != null && element.currentTime >= element.previewEnd) {
          element.pause();
          element.previewEnd = undefined;
        }
      });
    }
    element.src = media[index];
    area.append(element);
  }
  area.hidden = !area.children.length;
}

function syncProjectList() {
  const list = get('projects');
  const search = get('projectSearch').value.trim().toLocaleLowerCase('fr');
  const visible = draft.projects.map((project, index) => ({ project, index })).filter(({ project }) => {
    const category = draft.categories.find(item => item.id === project.categoryId)?.fr;
    return [project.title, project.projectRole, category].some(value =>
      String(value ?? '').toLocaleLowerCase('fr').includes(search));
  });
  get('projectListHint').textContent = search
    ? 'Efface la recherche pour déplacer les projets.'
    : 'Glisse les poignées ou utilise ↑ et ↓ au clavier.';
  list.replaceChildren(...visible.map(({ project, index }) => {
    const row = node('li');
    row.dataset.projectIndex = String(index);
    const open = button(project.title || 'Projet sans titre', () => {
      stashProjectForm();
      selected = project;
      paintProject();
    });
    open.className = 'project-choice';
    open.setAttribute('aria-pressed', String(project === selected));
    const grip = button('', () => {}, 'Déplacer ' + (project.title || 'le projet') + ' avec les flèches haut et bas');
    grip.className = 'project-grip';
    grip.disabled = Boolean(search) || draft.projects.length < 2;
    grip.dataset.sort = String(index);
    row.append(open, grip);
    return row;
  }));
  if (!visible.length) {
    const empty = node('li', search ? 'Aucun résultat.' : 'Ajoute un projet ou récupère tes projets locaux.');
    empty.className = 'empty-row';
    list.append(empty);
  }
}

function moveProject(from, to) {
  if (busy || from === to || to < 0 || to >= draft.projects.length) return;
  const [project] = draft.projects.splice(from, 1);
  draft.projects.splice(to, 0, project);
  markDirty('order');
  syncProjectList();
  paintProjectPosition();
}

const projectList = get('projects');
get('projectSearch').addEventListener('input', syncProjectList);
projectList.addEventListener('keydown', event => {
  const grip = event.target.closest('[data-sort]');
  if (!grip || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
  const index = Number(grip.dataset.sort);
  const next = index + (event.key === 'ArrowUp' ? -1 : 1);
  event.preventDefault();
  moveProject(index, next);
  projectList.querySelector('[data-sort="' + next + '"]')?.focus();
});
projectList.addEventListener('pointerdown', event => {
  const grip = event.target.closest('[data-sort]');
  if (!grip || grip.disabled || event.button !== 0 || !event.isPrimary) return;
  const row = grip.closest('[data-project-index]');
  dragging = { index: Number(grip.dataset.sort), pointer: event.pointerId, row };
  projectList.setPointerCapture(event.pointerId);
  row.classList.add('dragging');
});
projectList.addEventListener('pointermove', event => {
  if (dragging?.pointer !== event.pointerId) return;
  dragging.target?.classList.remove('drop-before', 'drop-after');
  dragging.target = undefined;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-project-index]');
  if (!target || target === dragging.row || !projectList.contains(target)) return;
  const rectangle = target.getBoundingClientRect();
  dragging.target = target;
  dragging.after = event.clientY > rectangle.top + rectangle.height / 2;
  target.classList.add(dragging.after ? 'drop-after' : 'drop-before');
});
function finishDrag(event) {
  if (event.pointerId !== dragging?.pointer) return;
  const { index, target, after, row } = dragging;
  dragging = undefined;
  target?.classList.remove('drop-before', 'drop-after');
  row.classList.remove('dragging');
  if (target && event.type === 'pointerup') {
    const targetIndex = Number(target.dataset.projectIndex);
    const insertion = targetIndex + Number(after);
    moveProject(index, insertion - Number(index < insertion));
  }
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) projectList.addEventListener(type, finishDrag);

function paintProjectPosition() {
  get('editorTitle').textContent = selected?.title || 'Fiche du projet';
  get('projectPosition').hidden = !selected;
  get('projectPosition').textContent = selected ? 'Projet ' + (draft.projects.indexOf(selected) + 1) : '';
  get('removeProject').hidden = !selected;
  get('undoRemoveProject').hidden = !removedProject;
}

function paintProject() {
  showMediaTransfer();
  syncRevisions();
  syncProjectList();
  paintProjectPosition();
  editor.hidden = !selected;
  get('empty').hidden = Boolean(selected);
  if (!selected) {
    paintMediaPreview(null);
    return;
  }
  editor.reset();
  paintProjectCategories(selected.categoryId);
  for (const field of fields) editor.elements[field].value = selected[field] ?? '';
  if (editor.elements.links) editor.elements.links.value = (selected.links ?? []).join('\n');
  paintProjectPlatforms(selected);
  editor.elements.clipStart.value = selected.clipStart ?? '';
  editor.elements.clipEnd.value = selected.clipEnd ?? '';
  const pending = pendingProjectForms.get(selected.id);
  if (pending) for (const field of editableProjectFields) editor.elements[field].value = pending[field];
  showMedia(selected);
  paintMediaPreview(selected);
}

function paintProjectCategories(value = editor.elements.categoryId.value) {
  const selector = editor.elements.categoryId;
  selector.replaceChildren(new Option('Sans catégorie', ''), ...draft.categories.map(category => new Option(category.fr, category.id)));
  selector.value = value ?? '';
}

function stashProjectForm() {
  if (selected && changes.has('project:' + selected.id)) {
    pendingProjectForms.set(selected.id, Object.fromEntries(editableProjectFields.map(field => [field, editor.elements[field].value])));
  }
}

function captureProject() {
  if (!selected) return;
  const values = Object.fromEntries(fields.map(field => [field, editor.elements[field].value.trim()]));
  if (!values.title) throw new Error('Donne un titre au projet.');
  const links = editor.elements.links ? checkedLinks(editor.elements.links.value) : [...(selected.links ?? [])];
  for (const [service, value] of pendingProjectLinks.get(selected.id) ?? []) {
    let updated;
    try { updated = profileValue(service, value); }
    catch (error) { throw new Error(service.name + ' : ' + error.message); }
    const matches = links.map(link => platformLink(service, link));
    const index = matches.indexOf(true);
    for (let i = links.length - 1; i >= 0; i--) if (matches[i]) links.splice(i, 1);
    if (updated) links.splice(index < 0 ? links.length : index, 0, updated);
  }
  const clipStart = Number(editor.elements.clipStart.value) || 0;
  const clipEnd = editor.elements.clipEnd.value ? Number(editor.elements.clipEnd.value) : null;
  if (clipEnd !== null && clipEnd <= clipStart) throw new Error('La fin de l’aperçu doit suivre le début.');
  if (selected.isStarter && (fields.some(field => (selected[field] ?? '') !== values[field]) ||
      JSON.stringify(selected.links ?? []) !== JSON.stringify(links) ||
      (selected.clipStart ?? 0) !== clipStart || (selected.clipEnd ?? null) !== clipEnd)) {
    selected.isStarter = false;
  }
  Object.assign(selected, values, { links, clipStart, clipEnd });
}

const playerElement = () => get('mediaPreview').querySelector('audio,video');
for (const [id, field] of [['markClipStart', 'clipStart'], ['markClipEnd', 'clipEnd']]) {
  get(id).addEventListener('click', () => {
    const player = playerElement();
    if (!player) return;
    editor.elements[field].value = String(Math.round(player.currentTime * 10) / 10);
    markDirty();
  });
}
get('playClip').addEventListener('click', async () => {
  const player = playerElement();
  if (!player) return;
  const start = Number(editor.elements.clipStart.value) || 0;
  const end = editor.elements.clipEnd.value === '' ? player.duration : Number(editor.elements.clipEnd.value);
  if (!Number.isFinite(player.duration) || start >= player.duration || end <= start || end > player.duration + .1) {
    announce('Choisis un début et une fin dans la durée du média.');
    return;
  }
  player.currentTime = start;
  player.previewEnd = end;
  try { await player.play(); } catch { announce('Impossible de lire cet extrait dans le navigateur.'); }
});

function paintHomeDemo(message) {
  const player = get('homeDemoPreview');
  if (!player) return;
  const demo = draft?.home.demoAudio;
  get('homeDemoStatus').textContent = message ?? (demo?.name || 'Aucun fichier audio ajouté.');
  get('removeHomeDemo').hidden = !demo?.path;
  player.pause();
  player.hidden = true;
  player.removeAttribute('src');
  player.load();
  if (!demo?.path) return;
  mediaUrl(demo.path).then(url => {
    if (draft?.home.demoAudio !== demo) return;
    player.src = url;
    player.hidden = false;
  }).catch(() => {
    if (draft?.home.demoAudio === demo) get('homeDemoStatus').textContent = 'Aperçu indisponible. Réimporte le fichier si nécessaire.';
  });
}

function paintHome() {
  paintHomeDemo();
  const content = draft.home.fr;
  get('homeFields').replaceChildren(...Object.entries(homeFields).map(([field, label]) => {
    const wrapper = node('label', label);
    const input = node(['heroText', 'artistText', 'specialties'].includes(field) ? 'textarea' : 'input');
    input.value = content[field] ?? '';
    input.placeholder = 'Texte par défaut';
    input.maxLength = ['firstName', 'lastName'].includes(field) ? 24 : 800;
    input.addEventListener('input', () => {
      const value = input.value.trim();
      if (value) content[field] = value;
      else delete content[field];
      markDirty();
    });
    wrapper.append(input);
    return wrapper;
  }));
}

const profileButtons = get('profileLinkButtons');
const profileInput = get('profileLinkInput');
const profileHelp = get('profileLinkHelp');
const profileControls = new Map(profileServices.map(service => {
  const control = button('', () => editProfile(service), service.name);
  control.className = 'profile-icon';
  control.dataset.service = service.id;
  control.title = service.name;
  control.setAttribute('aria-pressed', 'false');
  control.setAttribute('aria-controls', 'profileLinkField');
  control.append(profileIcon(service));
  profileButtons.append(control);
  return [service.id, control];
}));

function paintProfileLinks() {
  for (const [id, control] of profileControls) {
    const active = profileActive?.id === id;
    control.setAttribute('aria-pressed', String(active));
    control.classList.toggle('has-link', Boolean(draft.profileLinks[id]));
  }
}

function editProfile(service) {
  profileActive = service;
  get('profileLinkField').hidden = false;
  get('profileLinkLabel').textContent = service.name;
  profileInput.type = service.id === 'email' ? 'email' : service.id === 'linkedin' ? 'text' : 'url';
  profileInput.inputMode = service.id === 'email' ? 'email' : 'url';
  profileInput.placeholder = service.id === 'email' ? 'contact@exemple.fr' : 'https://' + service.hosts[0] + '/…';
  profileInput.value = draft.profileLinks[service.id] ?? '';
  profileInput.removeAttribute('aria-invalid');
  profileHelp.textContent = '';
  paintProfileLinks();
  profileInput.focus();
}

function paintPlatformEditor(container, services, read, write) {
  const group = node('div');
  group.className = 'profile-buttons';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Plateformes');
  const field = node('div');
  field.className = 'profile-field';
  field.hidden = true;
  const label = node('label');
  const name = node('span');
  const input = node('input');
  input.type = 'url';
  input.maxLength = 1000;
  const feedback = node('p');
  feedback.setAttribute('role', 'status');
  label.append(name, input);
  let active;
  const controls = new Map(services.map(service => {
    const control = button('', () => {
      active = service;
      name.textContent = service.name;
      input.placeholder = 'https://' + service.hosts[0] + '/…';
      input.value = read(service);
      feedback.textContent = '';
      input.removeAttribute('aria-invalid');
      field.hidden = false;
      refresh();
      input.focus();
    }, service.name);
    control.title = service.name;
    control.className = 'profile-icon';
    control.append(profileIcon(service));
    group.append(control);
    return [service, control];
  }));
  function refresh() {
    for (const [service, control] of controls) {
      control.setAttribute('aria-pressed', String(service === active));
      control.classList.toggle('has-link', Boolean(platformLink(service, read(service))));
    }
  }
  input.oninput = () => {
    write(active, input.value);
    input.removeAttribute('aria-invalid');
    feedback.textContent = '';
    refresh();
  };
  input.onblur = () => {
    try { profileValue(active, input.value); }
    catch (error) {
      input.setAttribute('aria-invalid', 'true');
      feedback.textContent = error.message;
    }
  };
  field.append(label, button('Retirer le lien', () => {
    input.value = '';
    input.dispatchEvent(new Event('input'));
    input.focus();
  }), feedback);
  container.replaceChildren(group, field);
  refresh();
}

function platformLink(service, input) {
  try { return profileValue(service, input); } catch { return ''; }
}

function paintProjectPlatforms(project) {
  const container = get('projectPlatforms');
  if (!container) return;
  const values = pendingProjectLinks.get(project.id) ?? new Map();
  paintPlatformEditor(container, projectServices, service => values.get(service) ??
    (project.links ?? []).map(link => platformLink(service, link)).find(Boolean) ?? '', (service, value) => {
    values.set(service, value);
    pendingProjectLinks.set(project.id, values);
    markDirty('project:' + project.id);
  });
}

profileInput.addEventListener('input', () => {
  if (!profileActive) return;
  if (profileInput.value.trim()) draft.profileLinks[profileActive.id] = profileInput.value.trim();
  else delete draft.profileLinks[profileActive.id];
  profileInput.removeAttribute('aria-invalid');
  profileHelp.textContent = '';
  paintProfileLinks();
  markDirty();
});
profileInput.addEventListener('blur', () => {
  if (!profileActive) return;
  try { profileValue(profileActive, profileInput.value); }
  catch (error) {
    profileInput.setAttribute('aria-invalid', 'true');
    profileHelp.textContent = error.message;
  }
});
get('clearProfileLink').addEventListener('click', () => {
  if (!profileActive || !draft.profileLinks[profileActive.id]) return;
  profileInput.value = '';
  profileInput.dispatchEvent(new Event('input'));
});

function paintCategories() {
  get('categories').replaceChildren(...draft.categories.map(category => {
    const form = node('form');
    const name = node('input');
    name.value = category.fr;
    name.maxLength = 60;
    name.required = true;
    name.setAttribute('aria-label', 'Nom de la catégorie');
    const save = node('button', 'Renommer');
    const remove = button('Supprimer', () => {
      if (!confirm('Retirer cette catégorie ?')) return;
      try {
        draft.categories = draft.categories.filter(item => item !== category);
        for (const project of draft.projects) if (project.categoryId === category.id) project.categoryId = '';
        markDirty();
        paintCategories();
        paintProjectCategories();
      } catch (error) { announce(error.message); }
    });
    form.append(name, save, remove);
    form.addEventListener('submit', event => {
      event.preventDefault();
      try {
        if (!name.value.trim()) throw new Error('Indique le nom de la catégorie.');
        category.fr = name.value.trim();
        category.en = category.fr;
        markDirty();
        paintProjectCategories();
      } catch (error) { announce(error.message); }
    });
    return form;
  }));
}

const releaseTypes = [['single', 'Single'], ['ep', 'EP'], ['album', 'Album']];

function paintAstren() {
  if (!get('astrenFr')) return;
  const section = draft.home.astren;
  for (const [language, id] of [['fr', 'astrenNewsFr'], ['en', 'astrenNewsEn']]) {
    const input = get(id);
    if (!input) continue;
    input.value = section.news[language] ?? '';
    input.oninput = () => {
      section.news[language] = input.value;
      markDirty('astren');
    };
  }
  for (const [language, id] of [['fr', 'astrenFr'], ['en', 'astrenEn']]) {
    const input = get(id);
    if (!input) continue;
    input.value = section[language] ?? '';
    input.oninput = event => {
      section[language] = event.target.value;
      markDirty('astren');
    };
  }
  paintPlatformEditor(get('astrenLinks'), astrenServices, service => section.links[service.id] ?? '', (service, value) => {
    section.links[service.id] = value;
    markDirty('astren');
  });
  const releases = draft.projects.map(project => {
    const label = node('label', project.title || 'Projet sans titre');
    const select = node('select');
    select.replaceChildren(new Option('Masqué sur Astrën', ''), ...releaseTypes.map(([id, name]) => new Option(name, id)));
    select.value = section.releases[project.id] ?? '';
    select.onchange = () => {
      if (select.value) section.releases[project.id] = select.value;
      else delete section.releases[project.id];
      markDirty('astren');
    };
    label.append(select);
    return label;
  });
  get('astrenReleases').replaceChildren(...(releases.length ? releases : [node('p', 'Ajoute et enregistre un projet pour le proposer dans la discographie.')]));
}

function withDraftDefaults(value, draftRevision) {
  return {
    projects: Array.isArray(value.projects) ? value.projects : [],
    categories: draftRevision > 0 && Array.isArray(value.categories) ? value.categories : structuredClone(initialCategories),
    home: {
      ...value.home, fr: value.home?.fr ?? {}, en: value.home?.en ?? {},
      astren: { ...value.home?.astren, links: value.home?.astren?.links ?? {}, releases: value.home?.astren?.releases ?? {},
        news: value.home?.astren?.news ?? {} },
    },
    profileLinks: readProfileLinks(value.profileLinks),
    sound: normalizeSound(value.sound),
  };
}

async function refreshPublicLikes() {
  const total = get('publicLikes');
  if (!total || !isAdmin || document.hidden) return;
  try {
    const rows = requireResult(await client.rpc('read_portfolio_likes'));
    if (isAdmin) total.textContent = rows.reduce((sum, row) => sum + Number(row.total), 0);
  } catch {
    total.textContent = '—';
  }
}

document.addEventListener('visibilitychange', refreshPublicLikes);
setInterval(refreshPublicLikes, 30000);

async function loadDraft() {
  if (!requireResult(await client.rpc('is_portfolio_admin'))) throw new Error('Ce compte n’a pas accès à l’administration.');
  const [draftResult, publicResult] = await Promise.all([
    client.from('portfolio_draft').select('revision,payload').eq('id', 1).single(),
    client.from('portfolio_published').select('revision,payload').eq('id', 1).maybeSingle(),
  ]);
  const row = requireResult(draftResult);
  revision = Number(row.revision);
  saved = structuredClone(row.payload);
  draft = withDraftDefaults(structuredClone(row.payload), revision);
  const publicRow = requireResult(publicResult);
  published = Array.isArray(publicRow?.payload?.projects) ? publicRow.revision : null;
  publishedProjectCount = published === null ? starterPublicCount : publicRow.payload.projects.length;
  publishedSound = normalizeSound(publicRow?.payload?.sound);
  changes.clear();
  pendingProjectForms.clear();
  pendingProjectLinks.clear();
  selected = draft.projects[0];
  removedProject = undefined;
  isAdmin = true;
  login.hidden = true;
  workspace.hidden = false;
  refreshPublicLikes();
  get('signOut').hidden = false;
  syncRevisions();
  paintProject();
  paintCategories();
  paintHome();
  paintAstren();
  profileActive = undefined;
  get('profileLinkField').hidden = true;
  paintProfileLinks();
  paintSound();
}

function hideEditor() {
  isAdmin = false;
  changes.clear();
  pendingProjectForms.clear();
  pendingProjectLinks.clear();
  closeSoundPreview();
  draft = undefined;
  saved = undefined;
  selected = undefined;
  removedProject = undefined;
  workspace.hidden = true;
  get('projects').replaceChildren();
  get('categories').replaceChildren();
  get('homeFields').replaceChildren();
  profileActive = undefined;
  profileInput.value = '';
  get('profileLinkField').hidden = true;
  get('inboxItems').replaceChildren();
  editor.reset();
  get('signOut').hidden = true;
  login.hidden = false;
}

async function run(message, operation) {
  if (busy || !isAdmin) return;
  busy = true;
  workspace.inert = true;
  get('signOut').disabled = true;
  announce(message);
  try { await operation(); }
  catch (error) {
    announce(error.code === '40001'
      ? 'Cet élément a changé sur un autre appareil. Tes saisies sont encore affichées. Vérifie la dernière version avant de les reporter.'
      : error.message === 'A media file for this project is missing'
        ? 'Un média de cette fiche est indisponible. Retire-le ou importe-le à nouveau pour enregistrer ce projet.'
        : error.message);
  } finally {
    workspace.inert = false;
    get('signOut').disabled = false;
    busy = false;
  }
}

function checkedProfileLinks() {
  const profileLinks = {};
  for (const service of profileServices) {
    try {
      const value = profileValue(service, draft.profileLinks[service.id]);
      if (value) profileLinks[service.id] = value;
    } catch (error) {
      document.querySelector('[data-panel="workLinks"]').click();
      editProfile(service);
      profileInput.setAttribute('aria-invalid', 'true');
      profileHelp.textContent = error.message;
      throw error;
    }
  }
  return profileLinks;
}

function expectedEdit(kind, value) {
  if (kind === 'project' || kind === 'remove_project') {
    return saved.projects.find(project => project.id === value.id) ?? null;
  }
  if (kind === 'order') return saved.projects.map(project => project.id);
  return saved[kind] ?? null;
}

async function commitEdit(kind, value) {
  const record = requireResult(await client.rpc('save_portfolio_edit', {
    edit_kind: kind, next_value: value, expected_value: expectedEdit(kind, value),
  }));
  revision = Number(record.revision);
  published = revision;
  if (record.project_count !== null) {
    publishedProjectCount = record.project_count;
  }

  if (kind === 'project') {
    const index = saved.projects.findIndex(project => project.id === value.id);
    if (index < 0) saved.projects.push(structuredClone(value));
    else saved.projects[index] = structuredClone(value);
    changes.delete('project:' + value.id);
    pendingProjectForms.delete(value.id);
    pendingProjectLinks.delete(value.id);
  } else if (kind === 'remove_project') {
    saved.projects = saved.projects.filter(project => project.id !== value.id);
    changes.delete('project:' + value.id);
    pendingProjectForms.delete(value.id);
    pendingProjectLinks.delete(value.id);
  } else if (kind === 'order') {
    const positions = new Map(value.map((id, index) => [id, index]));
    saved.projects.sort((a, b) => (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity));
    changes.delete(kind);
  } else {
    saved[kind] = structuredClone(value);
    changes.delete(kind);
  }
  syncRevisions();
}

function saveChanges() {
  run('Enregistrement des modifications…', async () => {
    if (activePanel === 'workAstren') {
      const { fr, en, links, releases, news } = draft.home.astren;
      const checked = Object.fromEntries(astrenServices.map(service => {
        try { return [service.id, profileValue(service, links[service.id])]; }
        catch (error) { throw new Error(service.name + ' : ' + error.message); }
      }).filter(([, value]) => value));
      const pendingHome = changes.has('home');
      await commitEdit('home', { ...saved.home, astren: { fr: fr?.trim(), en: en?.trim(), links: checked, releases,
        news: { fr: news.fr?.trim(), en: news.en?.trim() } } });
      if (pendingHome) changes.add('home');
      changes.delete('astren');
      syncRevisions();
      announce('Page Astrën mise à jour sur le site.');
      return;
    }
    if (activePanel === 'workProjects') {
      if (!selected) return;
      captureProject();
      const project = { ...selected, media: selected.media ?? {} };
      await commitEdit('project', project);
      syncProjectList();
      paintProjectPosition();
      announce('Projet enregistré et mis à jour sur le site.');
      return;
    }

    const kind = editKinds[activePanel];
    if (!kind) return;
    if (kind === 'profileLinks') draft.profileLinks = checkedProfileLinks();
    if (kind === 'sound') draft.sound = normalizeSound(draft.sound);
    if (kind === 'home') {
      await commitEdit('home', { ...saved.home, fr: draft.home.fr, en: draft.home.en, demoAudio: draft.home.demoAudio ?? null });
    } else {
      await commitEdit(kind, draft[kind]);
    }
    if (kind === 'sound') {
      publishedSound = normalizeSound(draft.sound);
      paintSound();
    }
    announce('Modifications enregistrées et mises en ligne.');
  });
}

const audioContentTypes = {
  mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac', m4a: 'audio/mp4',
  aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg',
  aif: 'audio/aiff', aiff: 'audio/aiff', webm: 'audio/webm',
};
const uploadChunkSize = 6 * 1024 * 1024;

async function uploadProjectAudio(path, file, contentType, onProgress) {
  if (!file.size) throw new Error('Le fichier audio est vide.');
  try {
    if (file.size <= uploadChunkSize) {
      requireResult(await client.storage.from(mediaBucket).upload(path, file.slice(0, file.size, contentType), {
        upsert: false, contentType,
      }));
      return;
    }

    const config = checkedConfig();
    const { session } = requireResult(await client.auth.getSession());
    if (!session) throw new Error('Reconnecte-toi pour envoyer le fichier audio.');
    const { Upload } = await import('https://cdn.jsdelivr.net/npm/tus-js-client@4.3.1/+esm');
    const endpoint = config.url.replace('.supabase.co', '.storage.supabase.co') + '/storage/v1/upload/resumable';
    await new Promise((resolve, reject) => {
      const upload = new Upload(file, {
        endpoint,
        headers: { authorization: 'Bearer ' + session.access_token, apikey: config.key },
        metadata: { bucketName: mediaBucket, objectName: path, contentType, cacheControl: '3600' },
        chunkSize: uploadChunkSize,
        retryDelays: [0, 1000, 3000, 5000],
        storeFingerprintForResuming: false,
        onError: reject,
        onSuccess: resolve,
        onProgress: (sent, total) => onProgress?.(Math.floor(sent / total * 100)),
      });
      upload.start();
    });
  } catch (error) {
    const status = Number(error.originalResponse?.getStatus() ?? error.statusCode ?? error.status);
    if (status === 413 || /maximum allowed size|payload too large|file size limit/i.test(error.message)) {
      throw new Error('Ce fichier dépasse la limite de stockage du site. Exporte une version MP3 plus légère et réessaie.');
    }
    if (status === 415) throw new Error('Le stockage a refusé ce format audio. Essaie un fichier MP3.');
    if (status === 401 || status === 403) throw new Error('L’envoi audio a été refusé. Reconnecte-toi à l’administration et réessaie.');
    throw new Error('Échec de l’envoi audio. ' + (error.originalResponse ? 'Réessaie après avoir vérifié ta connexion.' : error.message));
  }
}

async function uploadMedia(project, kind, file, onProgress) {
  const extension = file.name?.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase() || 'bin';
  const path = [project.id, kind, crypto.randomUUID() + '.' + extension].join('/');
  if (kind === 'audio') {
    await uploadProjectAudio(path, file, audioContentTypes[extension] ?? (file.type || 'application/octet-stream'), onProgress);
  } else {
    requireResult(await client.storage.from(mediaBucket).upload(path, file, {
      upsert: false, ...(file.type ? { contentType: file.type } : {}),
    }));
  }
  project.media ??= {};
  project.media[kind] = path;
  project.isStarter = false;
  if (kind === 'audio') delete project.media.video;
  if (kind === 'video') delete project.media.audio;
}

get('homeDemoFile')?.addEventListener('change', event => {
  const file = event.target.files?.[0];
  if (!file) return;
  event.target.value = '';
  run('Envoi de la bande démo…', async () => {
    const status = get('homeDemoStatus');
    status.textContent = 'Envoi de « ' + file.name + ' »…';
    const extension = file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase() || 'bin';
    const path = 'home-demo/audio/' + crypto.randomUUID() + '.' + extension;
    try {
      await uploadProjectAudio(path, file, audioContentTypes[extension] ?? (file.type || 'application/octet-stream'), percent => {
        status.textContent = 'Envoi de la bande démo… ' + percent + ' %';
      });
    } catch (error) {
      status.textContent = error.message;
      throw error;
    }
    draft.home.demoAudio = { path, name: file.name.slice(0, 180) };
    markDirty('home');
    paintHomeDemo('Audio chargé. Enregistre les modifications pour le mettre en ligne.');
    announce('Bande démo chargée.');
  });
});
get('removeHomeDemo')?.addEventListener('click', () => {
  draft.home.demoAudio = null;
  markDirty('home');
  paintHomeDemo('Enregistre les modifications pour retirer la bande démo du site.');
});

const soundSelector = get('soundSlot');
soundSelector.replaceChildren(...Object.entries(soundSlots).map(([id, label]) => new Option(label, id)));

function closeSoundPreview() {
  soundPreviewVersion++;
  stopBuiltInSound?.();
  stopBuiltInSound = undefined;
  const preview = get('soundPreview');
  preview.querySelector('audio')?.pause();
  preview.replaceChildren();
  preview.hidden = true;
  get('playSound').textContent = 'Écouter les réglages';
}

function paintSound() {
  closeSoundPreview();
  const sound = draft.sound.slots[soundSelector.value];
  get('soundVolume').value = sound.volume;
  get('soundVolumeValue').textContent = sound.volume + ' %';
  get('soundFade').value = draft.sound.fade / 1000;
  get('soundFadeValue').textContent = (draft.sound.fade / 1000).toLocaleString('fr') + ' s';
  get('removeSound').disabled = !sound.path;
  paintSoundStatus();
}

function paintSoundStatus() {
  const slot = soundSelector.value;
  const draftSlot = draft.sound.slots[slot];
  const liveSlot = publishedSound.slots[slot];
  const label = sound => (sound.path ? 'fichier personnalisé' : 'son intégré') + ', ' + sound.volume + ' %';
  const pending = draftSlot.path !== liveSlot.path || draftSlot.volume !== liveSlot.volume ||
    draft.sound.fade !== publishedSound.fade;
  get('soundStatus').textContent = 'Réglages : ' + label(draftSlot) + ' · En ligne : ' +
    label(liveSlot) + (pending ? ' · Modifications à enregistrer' : '');
}

soundSelector.addEventListener('change', paintSound);
get('soundVolume').addEventListener('input', event => {
  const volume = Number(event.target.value);
  draft.sound.slots[soundSelector.value].volume = volume;
  get('soundVolumeValue').textContent = volume + ' %';
  const preview = get('soundPreview').querySelector('audio');
  if (preview) preview.volume = volume / 100;
  markSoundDirty();
});
get('soundFade').addEventListener('input', event => {
  draft.sound.fade = Math.round(Number(event.target.value) * 1000);
  get('soundFadeValue').textContent = Number(event.target.value).toLocaleString('fr') + ' s';
  markSoundDirty();
});
get('soundFile').addEventListener('change', event => {
  const file = event.target.files[0];
  if (!file) return;
  const slot = soundSelector.value;
  run('Envoi du son…', async () => {
    const extension = file.name.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase() || 'bin';
    const path = 'ambience/' + slot + '/' + crypto.randomUUID() + '.' + extension;
    requireResult(await client.storage.from(mediaBucket).upload(path, file, {
      upsert: false, ...(file.type ? { contentType: file.type } : {}),
    }));
    draft.sound.slots[slot].path = path;
    markSoundDirty();
    event.target.value = '';
    paintSound();
    announce('Son ajouté. Enregistre les modifications pour le mettre en ligne.');
  });
});
get('removeSound').addEventListener('click', () => {
  delete draft.sound.slots[soundSelector.value].path;
  markSoundDirty();
  paintSound();
});
get('playSound').addEventListener('click', async () => {
  const button = get('playSound');
  if (button.textContent === 'Arrêter') {
    closeSoundPreview();
    return;
  }
  const slot = soundSelector.value;
  const sound = draft.sound.slots[slot];
  const version = ++soundPreviewVersion;
  button.textContent = 'Arrêter';
  try {
    if (sound.path) {
      const url = await mediaUrl(sound.path);
      if (version !== soundPreviewVersion) return;
      const audio = node('audio');
      audio.controls = true;
      audio.volume = sound.volume / 100;
      audio.src = url;
      audio.addEventListener('ended', closeSoundPreview, { once: true });
      const preview = get('soundPreview');
      preview.replaceChildren(audio);
      preview.hidden = false;
      await audio.play();
    } else {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) throw new Error('Ce navigateur ne permet pas l’écoute du son intégré.');
      const context = new AudioContext();
      await context.resume();
      if (version !== soundPreviewVersion) { await context.close(); return; }
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = synthSound(context, slot);
      gain.gain.value = sound.volume / 100;
      source.connect(gain).connect(context.destination);
      source.addEventListener('ended', () => {
        if (version === soundPreviewVersion) closeSoundPreview();
      }, { once: true });
      stopBuiltInSound = () => { if (context.state !== 'closed') context.close().catch(() => {}); };
      source.start();
    }
  } catch (error) {
    if (version !== soundPreviewVersion) return;
    closeSoundPreview();
    announce(error.message || 'Impossible de lire ce son.');
  }
});

async function readLocalMedia(key) {
  if (!window.indexedDB) return undefined;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('portfolio-project-media', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const read = db.transaction('files').objectStore('files').get(key);
      read.onsuccess = () => { db.close(); resolve(read.result); };
      read.onerror = () => { db.close(); reject(read.error); };
    };
  });
}

get('importLocal').addEventListener('click', () => run('Récupération des projets de ce navigateur…', async () => {
  stashProjectForm();
  const localProjects = JSON.parse(localStorage.getItem('portfolioProjects') || '[]');
  if (!Array.isArray(localProjects) || !localProjects.length) throw new Error('Aucun projet local à cette adresse, dans ce navigateur.');
  const existing = new Map(draft.projects.map(project => [project.id, project]));
  const imported = [];
  const replacements = new Map();
  for (const item of localProjects) {
    if (!Number.isSafeInteger(item.id) || !item.title) continue;
    const previous = existing.get(item.id);
    if (previous && (!previous.isStarter || changes.has('project:' + item.id))) continue;
    const { hasCover, hasVideo, hasAudio, ...metadata } = item;
    const project = { ...metadata, categoryId: item.categoryId ?? (item.tag === 'Trailer' ? 'trailer' : item.cat), media: {}, isStarter: false };
    for (const [kind, exists] of [['cover', hasCover], ['audio', hasAudio], ['video', hasVideo]]) {
      if (!exists) continue;
      const file = await readLocalMedia(item.id + ':' + kind);
      if (file) await uploadMedia(project, kind, file);
    }
    if (previous) replacements.set(item.id, project);
    else imported.push(project);
    existing.set(item.id, project);
  }
  draft.projects = draft.projects.map(project => replacements.get(project.id) ?? project);
  draft.projects.push(...imported);
  for (const project of [...imported, ...replacements.values()]) markDirty('project:' + project.id);
  selected = (selected && replacements.get(selected.id)) ?? selected ?? imported[0];
  paintProject();
  announce(imported.length + replacements.size + ' projet(s) récupéré(s). Ouvre chaque fiche récupérée et enregistre ses modifications pour la mettre en ligne.');
}));

get('newProject').addEventListener('click', () => {
  try {
    stashProjectForm();
    const id = Math.max(Date.now(), ...draft.projects.map(project => project.id + 1));
    selected = { id, title: '', categoryId: '', media: {}, links: [] };
    draft.projects.push(selected);
    markDirty();
    paintProject();
    editor.elements.title.focus();
  } catch (error) { announce(error.message); }
});
get('removeProject').addEventListener('click', () => {
  if (!selected || busy) return;
  const project = selected;
  const title = project.title || 'ce projet';
  if (!confirm('Supprimer « ' + title + ' » du portfolio ?')) return;
  run('Suppression…', async () => {
    const index = draft.projects.indexOf(project);
    if (index < 0) return;
    stashProjectForm();
    const form = pendingProjectForms.get(project.id);
    if (saved.projects.some(item => item.id === project.id) || project.id <= starterPublicCount) {
      await commitEdit('remove_project', { id: project.id });
    }
    removedProject = { project, index, form };
    draft.projects.splice(index, 1);
    changes.delete('project:' + project.id);
    pendingProjectForms.delete(project.id);
    selected = draft.projects[index] ?? draft.projects[index - 1];
    paintProject();
    announce('Projet supprimé du portfolio.');
    get('undoRemoveProject').focus();
  });
});
get('undoRemoveProject').addEventListener('click', () => {
  if (!removedProject || busy) return;
  const { project, index, form } = removedProject;
  draft.projects.splice(Math.min(index, draft.projects.length), 0, project);
  removedProject = undefined;
  selected = project;
  if (form) pendingProjectForms.set(project.id,form);
  markDirty();
  paintProject();
  announce('Projet restauré dans l’éditeur. Enregistre la fiche pour la remettre en ligne.');
  editor.elements.title.focus();
});
get('removePlayback').addEventListener('click', () => {
  delete selected.media.audio;
  delete selected.media.video;
  markDirty();
  showMedia(selected);
  paintMediaPreview(selected);
});
get('removeCover').addEventListener('click', () => {
  delete selected.media.cover;
  markDirty();
  showMedia(selected);
  paintMediaPreview(selected);
});
editor.addEventListener('submit', event => { event.preventDefault(); saveChanges(); });
editor.addEventListener('input', event => { if (!event.target.dataset.media) markDirty(); });
editor.addEventListener('change', event => {
  const { media } = event.target.dataset;
  const file = event.target.files?.[0];
  if (!media || !file || !selected) return;
  event.target.value = '';
  run(media === 'audio' ? 'Envoi du son…' : 'Envoi du média privé…', async () => {
    const sending = 'Envoi de « ' + file.name + ' »';
    showMediaTransfer(sending + '…');
    try {
      await uploadMedia(selected, media, file, percent => showMediaTransfer(sending + ' — ' + percent + ' %'));
    } catch (error) {
      showMediaTransfer(error.message || 'L’envoi a échoué. Sélectionne à nouveau le fichier pour réessayer.');
      throw error;
    }
    markDirty();
    showMedia(selected);
    paintMediaPreview(selected);
    const message = media === 'audio'
      ? 'Son chargé. Clique sur « Enregistrer les modifications » pour le mettre en ligne.'
      : 'Média ajouté. Enregistre les modifications pour le mettre en ligne.';
    showMediaTransfer(message);
    announce(message);
  });
});
get('categoryForm').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const value = event.target.elements.name.value.trim();
    if (!value) return;
    if (draft.categories.some(category => category.fr.localeCompare(value, 'fr', { sensitivity: 'base' }) === 0)) {
      throw new Error('Cette catégorie existe déjà.');
    }
    draft.categories.push({ id: crypto.randomUUID(), fr: value, en: value });
    markDirty();
    event.target.reset();
    paintCategories();
    paintProjectCategories();
  } catch (error) { announce(error.message); }
});
get('saveChanges').addEventListener('click', saveChanges);
get('saveAstren')?.addEventListener('click', saveChanges);
get('saveOrder').addEventListener('click', () => run('Enregistrement de l’ordre…', async () => {
  await commitEdit('order', draft.projects.map(project => project.id));
  announce('Ordre des projets mis à jour sur le site.');
}));
get('signOut').addEventListener('click', async () => {
  if (busy) return;
  if (changes.size && !confirm('Quitter la session sans enregistrer tes modifications ?')) return;
  const { error } = await client.auth.signOut({ scope: 'local' });
  if (error) { announce(error.message); return; }
  hideEditor();
  announce('Tu es déconnecté.');
});
login.addEventListener('submit', async event => {
  event.preventDefault();
  const submit = login.querySelector('button');
  submit.disabled = true;
  try {
    requireResult(await client.auth.signInWithPassword({
      email: login.elements.email.value.trim(), password: login.elements.password.value,
    }));
    await loadDraft();
    announce('Connecté à ton espace privé.');
  } catch (error) {
    await client.auth.signOut({ scope: 'local' });
    hideEditor();
    announce(error.message);
  } finally {
    login.reset();
    submit.disabled = false;
  }
});

async function start() {
  client = await connectPortfolio();
  if (!client) {
    announce('Supabase reste à connecter avant de pouvoir utiliser cet espace.');
    return;
  }
  client.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') hideEditor(); });
  const { session } = requireResult(await client.auth.getSession());
  if (session) {
    try { await loadDraft(); }
    catch (error) {
      await client.auth.signOut({ scope: 'local' });
      hideEditor();
      announce(error.message);
      return;
    }
    announce('Connecté à ton espace privé.');
  } else {
    hideEditor();
    announce('Connecte-toi avec ton compte administrateur.');
  }
}

start().catch(error => announce(error.message));
