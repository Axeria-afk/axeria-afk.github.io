import { checkedLinks, connectPortfolio, mediaBucket, requireResult } from './portfolio-cloud.mjs';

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
const fields = ['title', 'categoryId', 'projectRole', 'desc', 'en', 'details'];
let client;
let draft;
let revision;
let published;
let selected;
let busy = false;
let isAdmin = false;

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
  get('revisions').textContent = 'Brouillon ' + revision +
    (published === null ? ' · Publication en attente' : ' · Version en ligne ' + published);
}

function showMedia(project) {
  const list = mediaTypes.filter(kind => project.media?.[kind]);
  get('mediaStatus').textContent = list.length
    ? 'Ajoutés : ' + list.map(kind => ({ cover: 'pochette', audio: 'audio', video: 'vidéo' })[kind]).join(', ')
    : 'Aucun média ajouté.';
  get('removePlayback').hidden = !project.media?.audio && !project.media?.video;
  get('removeCover').hidden = !project.media?.cover;
}

function syncProjectList() {
  const list = get('projects');
  list.replaceChildren(...draft.projects.map((project, index) => {
    const row = node('li');
    const open = button(project.title || 'Projet sans titre', () => {
      try { captureProject(true); } catch (error) { announce(error.message); return; }
      selected = project;
      paintProject();
    });
    open.className = 'project-choice';
    open.setAttribute('aria-pressed', String(project === selected));
    const up = button('↑', () => moveProject(index, index - 1), 'Monter ce projet');
    const down = button('↓', () => moveProject(index, index + 1), 'Descendre ce projet');
    up.disabled = index === 0;
    down.disabled = index === draft.projects.length - 1;
    row.append(open, up, down);
    return row;
  }));
}

function moveProject(from, to) {
  if (busy || to < 0 || to >= draft.projects.length) return;
  const [project] = draft.projects.splice(from, 1);
  draft.projects.splice(to, 0, project);
  syncProjectList();
}

function paintProject() {
  syncProjectList();
  editor.hidden = !selected;
  get('empty').hidden = Boolean(selected);
  if (!selected) return;
  editor.reset();
  const selector = editor.elements.categoryId;
  selector.replaceChildren(new Option('Sans catégorie', ''), ...draft.categories.map(category => new Option(category.fr, category.id)));
  for (const field of fields) editor.elements[field].value = selected[field] ?? '';
  editor.elements.links.value = (selected.links ?? []).join('\n');
  editor.elements.clipStart.value = selected.clipStart ?? '';
  editor.elements.clipEnd.value = selected.clipEnd ?? '';
  showMedia(selected);
}

function captureProject(allowBlank = false) {
  if (!selected) return;
  const values = Object.fromEntries(fields.map(field => [field, editor.elements[field].value.trim()]));
  if (!allowBlank && !values.title) throw new Error('Donne un titre au projet.');
  const links = checkedLinks(editor.elements.links.value);
  const clipStart = Number(editor.elements.clipStart.value) || 0;
  const clipEnd = editor.elements.clipEnd.value ? Number(editor.elements.clipEnd.value) : null;
  if (clipEnd !== null && clipEnd <= clipStart) throw new Error('La fin de l’aperçu doit suivre le début.');
  Object.assign(selected, values, { links, clipStart, clipEnd });
}

function paintHome() {
  const language = get('homeLanguage').value;
  const content = draft.home[language];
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
    });
    wrapper.append(input);
    return wrapper;
  }));
}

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
      if (!confirm('Supprimer cette catégorie du brouillon ?')) return;
      try {
        captureProject(true);
        draft.categories = draft.categories.filter(item => item !== category);
        for (const project of draft.projects) if (project.categoryId === category.id) project.categoryId = '';
        paintCategories();
        paintProject();
      } catch (error) { announce(error.message); }
    });
    form.append(name, save, remove);
    form.addEventListener('submit', event => {
      event.preventDefault();
      try {
        captureProject(true);
        if (!name.value.trim()) throw new Error('Indique le nom de la catégorie.');
        category.fr = name.value.trim();
        category.en = category.fr;
        paintProject();
      } catch (error) { announce(error.message); }
    });
    return form;
  }));
}

function withDraftDefaults(value, draftRevision) {
  return {
    projects: Array.isArray(value.projects) ? value.projects : [],
    categories: draftRevision > 0 && Array.isArray(value.categories) ? value.categories : structuredClone(initialCategories),
    home: { fr: value.home?.fr ?? {}, en: value.home?.en ?? {} },
  };
}

async function loadDraft() {
  if (!requireResult(await client.rpc('is_portfolio_admin'))) throw new Error('Ce compte n’a pas accès à l’administration.');
  const [draftResult, publicResult] = await Promise.all([
    client.from('portfolio_draft').select('revision,payload').eq('id', 1).single(),
    client.from('portfolio_published').select('revision').eq('id', 1).maybeSingle(),
  ]);
  const row = requireResult(draftResult);
  revision = Number(row.revision);
  draft = withDraftDefaults(row.payload, revision);
  published = requireResult(publicResult)?.revision ?? null;
  selected = draft.projects[0];
  isAdmin = true;
  login.hidden = true;
  workspace.hidden = false;
  get('signOut').hidden = false;
  syncRevisions();
  paintProject();
  paintCategories();
  paintHome();
}

function hideEditor() {
  isAdmin = false;
  draft = undefined;
  selected = undefined;
  workspace.hidden = true;
  get('projects').replaceChildren();
  get('categories').replaceChildren();
  get('homeFields').replaceChildren();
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
      ? 'Le brouillon a changé sur un autre appareil. Tes saisies sont encore affichées ici. Vérifie la dernière version avant de les reporter.'
      : error.message);
  } finally {
    workspace.inert = false;
    get('signOut').disabled = false;
    busy = false;
  }
}

async function saveDraft() {
  captureProject();
  for (const project of draft.projects) if (!project.title?.trim()) throw new Error('Tous les projets doivent avoir un titre.');
  const valid = requireResult(await client.rpc('save_portfolio_draft', {
    expected_revision: revision, next_payload: draft,
  }));
  revision = Number(valid);
  syncRevisions();
  syncProjectList();
}

async function uploadMedia(project, kind, file) {
  const extension = file.name?.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase() || 'bin';
  const path = [project.id, kind, crypto.randomUUID() + '.' + extension].join('/');
  requireResult(await client.storage.from(mediaBucket).upload(path, file, {
    upsert: false, ...(file.type ? { contentType: file.type } : {}),
  }));
  project.media ??= {};
  project.media[kind] = path;
  if (kind === 'audio') delete project.media.video;
  if (kind === 'video') delete project.media.audio;
}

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
  captureProject(true);
  const saved = JSON.parse(localStorage.getItem('portfolioProjects') || '[]');
  if (!Array.isArray(saved) || !saved.length) throw new Error('Aucun projet local à cette adresse, dans ce navigateur.');
  const ids = new Set(draft.projects.map(project => project.id));
  const imported = [];
  for (const item of saved) {
    if (!Number.isSafeInteger(item.id) || !item.title || ids.has(item.id)) continue;
    ids.add(item.id);
    const { hasCover, hasVideo, hasAudio, ...metadata } = item;
    const project = { ...metadata, categoryId: item.categoryId ?? (item.tag === 'Trailer' ? 'trailer' : item.cat), media: {} };
    for (const [kind, exists] of [['cover', hasCover], ['audio', hasAudio], ['video', hasVideo]]) {
      if (!exists) continue;
      const file = await readLocalMedia(item.id + ':' + kind);
      if (file) await uploadMedia(project, kind, file);
    }
    imported.push(project);
  }
  draft.projects.push(...imported);
  selected ??= imported[0];
  paintProject();
  announce(imported.length + ' projet(s) récupéré(s). Enregistre le brouillon pour les retrouver sur un autre appareil.');
}));

get('newProject').addEventListener('click', () => {
  try {
    captureProject(true);
    const id = Math.max(Date.now(), ...draft.projects.map(project => project.id + 1));
    selected = { id, title: '', categoryId: '', media: {}, links: [] };
    draft.projects.push(selected);
    paintProject();
    editor.elements.title.focus();
  } catch (error) { announce(error.message); }
});
get('removeProject').addEventListener('click', () => {
  if (!selected || !confirm('Retirer ce projet du brouillon ?')) return;
  draft.projects = draft.projects.filter(project => project !== selected);
  selected = draft.projects[0];
  paintProject();
});
get('removePlayback').addEventListener('click', () => {
  delete selected.media.audio;
  delete selected.media.video;
  showMedia(selected);
});
get('removeCover').addEventListener('click', () => {
  delete selected.media.cover;
  showMedia(selected);
});
editor.addEventListener('submit', event => event.preventDefault());
editor.addEventListener('change', event => {
  const { media } = event.target.dataset;
  const file = event.target.files?.[0];
  if (!media || !file || !selected) return;
  run('Envoi du média privé…', async () => {
    await uploadMedia(selected, media, file);
    showMedia(selected);
    event.target.value = '';
    announce('Média ajouté au brouillon. Il sera visible après publication.');
  });
});
get('categoryForm').addEventListener('submit', event => {
  event.preventDefault();
  try {
    captureProject(true);
    const value = event.target.elements.name.value.trim();
    if (!value) return;
    if (draft.categories.some(category => category.fr.localeCompare(value, 'fr', { sensitivity: 'base' }) === 0)) {
      throw new Error('Cette catégorie existe déjà.');
    }
    draft.categories.push({ id: crypto.randomUUID(), fr: value, en: value });
    event.target.reset();
    paintCategories();
    paintProject();
  } catch (error) { announce(error.message); }
});
get('homeLanguage').addEventListener('change', paintHome);
get('saveDraft').addEventListener('click', () => run('Enregistrement…', async () => {
  await saveDraft();
  announce('Brouillon enregistré. Les visiteurs voient encore la dernière version publiée.');
}));
get('publish').addEventListener('click', () => run('Publication…', async () => {
  await saveDraft();
  published = requireResult(await client.rpc('publish_portfolio', { expected_revision: revision }));
  syncRevisions();
  announce('Version publiée. Les visiteurs voient les nouveaux contenus en rechargeant la page.');
}));
get('signOut').addEventListener('click', async () => {
  if (busy) return;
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
