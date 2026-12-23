'use strict';

const storageKey = 'notesomething.workspace.v1';
const byId = (id) => document.getElementById(id);
const editor = byId('editor');
const editorForm = byId('editor-form');
const draftList = byId('draft-list');
const titleInput = byId('item-title');
const contentInput = byId('item-content');
const deadlineInput = byId('item-deadline');
const detailsDialog = byId('details-dialog');
const searchDialog = byId('search-dialog');
const searchInput = byId('search-input');
const deleteDialog = byId('delete-dialog');
const dataDialog = byId('data-dialog');
const accountDialog = byId('account-dialog');
const viewNames = { all: 'allIdeas', active: 'toDo', done: 'completed' };
const statusButtons = document.querySelectorAll('[data-status]');
const colors = ['#427764', '#ad7659', '#77719d', '#527d8a'];
const icons = {
  sprout: '✿', search: '⌕', plus: '+', 'hard-drive': '▤', panel: '◫',
  menu: '☰', fold: '⊟', chart: '◔', keyboard: '⌨', close: '×',
  all: '▤', map: '⑂', active: '◷', done: '✓', right: '›', edit: '✎', remove: '×', account: '◎',
  grip: '⠿', indent: '→', outdent: '←', note: '▤',
};

function idea(id, title, children = [], done = false, content = '') {
  return { id, title, children, done, content };
}

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isDeadlineNext(item) {
  return Boolean(item.deadline && !item.done);
}

function isNext(item) {
  return Boolean((item.nextAt || isDeadlineNext(item)) && !item.done);
}

function sampleIdeas(locale, labels = {}) {
  const label = (key) => labels[key] ?? translate(locale, key);
  return [
    idea('site', label('sampleSite'), [
      idea('research', label('sampleResearch'), [], true),
      idea('features', label('sampleFeatures'), [
        idea('nesting', label('sampleNesting'), [], true),
        idea('completion', label('sampleCompletion'), [], true),
      ]),
      idea('publish', label('samplePublish'), [], false, label('samplePublishContent')),
    ], false, label('sampleSiteContent')),
    idea('trip', label('sampleTrip'), [
      idea('destinations', label('sampleDestinations'), [], true),
      idea('route', label('sampleRoute')),
    ]),
    idea('books', label('sampleBooks'), [
      idea('reading', label('sampleReading')),
    ]),
  ];
}

const sampleSnapshots = new Set(['zh-CN', 'en'].map((locale) => JSON.stringify(sampleIdeas(locale))));
// Older versions saved the unedited examples whenever users changed the view.
const previousChineseSample = {
  sampleSite: '做个随手记点子的网站',
  sampleNesting: '支持在点子下继续添加子项',
};
sampleSnapshots.add(JSON.stringify(sampleIdeas('zh-CN', previousChineseSample)));
sampleSnapshots.add(JSON.stringify(sampleIdeas('zh-CN', {
  ...previousChineseSample,
  sampleSite: '做一个自己的点子网站',
  sampleSiteContent: '做一个可以随时记点子的网站。每个点子都能拆成待办，在同一张导图上查看和推进。',
  samplePublishContent: '把站点发布到静态托管，再绑定域名。上线后检查 HTTPS 是否可用。',
  sampleTrip: '计划一次周末短途旅行',
  sampleBooks: '整理想读的书',
})));
sampleSnapshots.add(JSON.stringify(sampleIdeas('en', {
  sampleSite: 'Build a personal ideas website',
  sampleSiteContent: 'Build a site to capture ideas anytime. Break ideas into tasks and track them on one mind map.',
  sampleResearch: 'Explore outliners and to-do apps',
  samplePublish: 'Connect the site to notesomething.com',
  samplePublishContent: 'Deploy to a static host, connect the domain, and verify that HTTPS works.',
  sampleRoute: 'Pick a route for a day trip',
  sampleBooks: 'Organize a reading list',
  sampleReading: 'Add bookmarked books to the list',
})));

function isSample(items) {
  return sampleSnapshots.has(JSON.stringify(items));
}

let selectedProjectId;
let statusFilter = 'all';
let editTarget;
let detailsTarget;
let deleteTarget;
let undoTarget;
let saveFailed = false;
let cloud;
let account;
let accountBusy = false;
let authReady = false;
let cloudReady = false;
let cloudLoading = false;
let cloudWriting = false;
let workspaceVersion = 0;
let importCandidate;

function readWorkspace(withSample = true) {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === null) return withSample ? { items: sampleIdeas(language), folded: [] } : null;
    const data = JSON.parse(saved);
    if (Array.isArray(data.items) && Array.isArray(data.folded)) {
      if (withSample && isSample(data.items)) data.items = sampleIdeas(language);
      const roots = [...data.items, ...(data.trash ?? []).map(({ item }) => item)];
      for (const { item } of walk(roots)) {
        if (item.done && item.nextAt) item.nextAt = null;
      }
      return data;
    }
  } catch {
    if (withSample) setText('save-status', 'localReadFailed');
  }
  return null;
}

let workspace = readWorkspace() ?? { items: [], folded: [] };
let localWorkspace = workspace;

function update(change) {
  if (account) {
    if (change() === false) return false;
    const { layout, folded, mapExpanded } = workspace;
    try {
      localStorage.setItem(storageKey + '.view.' + account.id, JSON.stringify({ layout, folded, mapExpanded }));
    } catch {
      // View preferences can stay in memory when browser storage is unavailable.
    }
    render();
    return;
  }
  if (!saveFailed) workspace = readWorkspace() ?? workspace;
  if (change() === false) return false;
  try {
    localStorage.setItem(storageKey, JSON.stringify(workspace));
    setText('save-status', 'localSaved');
    saveFailed = false;
  } catch {
    setText('save-status', 'localSaveFailed');
    saveFailed = true;
  }
  render();
}

function setText(id, key) {
  const node = byId(id);
  if (key) node.dataset.i18n = key;
  else delete node.dataset.i18n;
  node.textContent = key ? t(key) : '';
}

function setMessage(id, key) {
  setText(id, key);
  byId(id).hidden = !key;
}

function syncNotice(message, retry = false) {
  setMessage('sync-message', message);
  byId('sync-notice').hidden = !message;
  byId('retry-sync').hidden = !retry;
}

function canEdit() {
  return authReady && (!account || cloudReady) && !accountBusy && !cloudWriting;
}

async function saveItems(change, write, errorId) {
  if (!canEdit()) return false;
  const owner = account?.id;
  let result;
  if (owner) {
    cloudWriting = true;
    workspaceVersion++;
    setText('save-status', 'saving');
    syncNotice('');
    if (errorId) setMessage(errorId, '');
    renderAccount();
    try {
      result = await write(owner);
    } catch (error) {
      if (account?.id === owner) {
        const message = ['42703', 'PGRST202', 'PGRST204'].includes(error?.code) ? 'cloudSchemaOutdated' : 'cloudSaveFailed';
        setText('save-status', 'saveFailed');
        if (errorId) setMessage(errorId, message);
        else syncNotice(message);
      }
      return false;
    } finally {
      cloudWriting = false;
      renderAccount();
    }
    if (account?.id !== owner) return false;
    setText('save-status', 'cloudSynced');
  }
  return update(() => change(result)) !== false;
}

function* walk(branch, ancestors = []) {
  for (const item of branch) {
    yield { item, ancestors };
    yield* walk(item.children, [...ancestors, item]);
  }
}

function find(id) {
  for (const entry of walk(workspace.items)) {
    if (entry.item.id === id) return entry;
  }
}

function isMap() {
  return workspace.layout !== 'outline';
}

function isExpanded(id) {
  if (isMap()) return (workspace.mapExpanded ?? []).includes(id);
  return !workspace.folded.includes(id);
}

function setBranches(ids, expanded) {
  const key = isMap() ? 'mapExpanded' : 'folded';
  const stored = new Set(workspace[key]);
  const shouldStore = isMap() === expanded;
  for (const id of ids) {
    if (shouldStore) stored.add(id);
    else stored.delete(id);
  }
  workspace[key] = [...stored];
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

const createdAtFormats = Object.fromEntries(['zh-CN', 'en'].map((locale) => [
  locale, new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }),
]));

function creationTime(item) {
  const date = new Date(item.createdAt ?? NaN);
  if (Number.isNaN(date.getTime())) return element('span', t('creationTimeUnknown'), 'creation-time');
  const label = element('time', t('createdAt', createdAtFormats[language].format(date)), 'creation-time');
  label.dateTime = date.toISOString();
  return label;
}

function decorateIcons() {
  for (const node of document.querySelectorAll('[data-icon]:empty')) {
    const glyph = element('span', icons[node.dataset.icon], 'glyph');
    glyph.setAttribute('aria-hidden', 'true');
    node.append(glyph);
  }
}

function iconButton(icon, label, onClick) {
  const button = element('button', undefined, 'icon-button');
  button.type = 'button';
  button.dataset.icon = icon;
  button.setAttribute('aria-label', label);
  button.title = label;
  if (onClick) button.addEventListener('click', onClick);
  return button;
}

function setMenu(open) {
  byId('sidebar').classList.toggle('open', open);
  const menu = byId('mobile-menu');
  const label = open ? 'closeNavigation' : 'openNavigation';
  menu.dataset.i18nLabel = label;
  menu.setAttribute('aria-expanded', open);
  menu.setAttribute('aria-label', t(label));
}

function refreshView() {
  setMenu(false);
  render();
  byId('tree').scrollTo(0, 0);
}

function projectButton(item, color) {
  const button = element('button', undefined, 'nav-link');
  if (selectedProjectId === item.id) {
    button.setAttribute('aria-current', 'page');
  }
  const icon = element('span', undefined, 'project-dot');
  icon.setAttribute('aria-hidden', 'true');
  icon.style.setProperty('--dot', color);
  button.append(icon, element('span', item.title, 'name'));
  button.addEventListener('click', () => {
    selectProject(item.id);
  });
  return button;
}

function selectProject(id) {
  selectedProjectId = id;
  refreshView();
  byId('outline-title').focus({ preventScroll: true });
}

function activeProjects() {
  return workspace.items.filter((item) => !item.done);
}

function scope() {
  const project = workspace.items.find(({ id }) => id === selectedProjectId);
  if (!project) selectedProjectId = undefined;
  return { project, roots: project ? [project] : statusFilter === 'active' ? activeProjects() : workspace.items };
}

function unfinishedFirst({ item: first }, { item: second }) {
  return Number(Boolean(first.done)) - Number(Boolean(second.done));
}

function matchesStatus(item) {
  return statusFilter === 'all' || Boolean(item.done) === (statusFilter === 'done');
}

function visibleNodes(items) {
  const nodes = [];
  for (const item of items) {
    const children = visibleNodes(item.children);
    const matches = matchesStatus(item);
    if (matches || children.length) nodes.push({ item, children, matches });
  }
  return statusFilter === 'done' ? nodes : nodes.sort(unfinishedFirst);
}

function branchIds(nodes) {
  return nodes.flatMap(({ item, children }) => children.length ? [item.id, ...branchIds(children)] : []);
}

function toggleBranch(id) {
  update(() => {
    const expanded = isExpanded(id);
    const ids = [id];
    if (isMap() && expanded) {
      const entry = find(id);
      if (entry) {
        for (const { item } of walk(entry.item.children)) ids.push(item.id);
      }
    }
    setBranches(ids, !expanded);
  });
  byId('disclosure-' + id)?.focus({ preventScroll: true });
  if (isMap() && isExpanded(id)) {
    byId('children-' + id)?.firstElementChild?.firstElementChild?.scrollIntoView({
      block: 'nearest', inline: 'nearest',
    });
  }
}

function renderNode({ item, children, matches }, depth, color) {
  const map = isMap();
  const container = element('li', undefined, depth === 0 && !map ? 'branch' : '');
  if (map || depth === 0) container.style.setProperty('--branch-color', color);
  const row = element('div', undefined, 'row');
  row.classList.toggle('root', depth === 0);
  row.classList.toggle('context', !matches);
  row.id = 'item-' + item.id;
  row.dataset.moveId = item.id;
  row.tabIndex = -1;
  const expanded = isExpanded(item.id);

  if (children.length) {
    const disclosureWord = expanded ? 'collapseBranch' : 'expandBranch';
    const disclosure = iconButton('right', t(disclosureWord, item.title), () => toggleBranch(item.id));
    disclosure.classList.add('disclosure');
    disclosure.id = 'disclosure-' + item.id;
    disclosure.setAttribute('aria-expanded', expanded);
    disclosure.setAttribute('aria-controls', 'children-' + item.id);
    if (map) {
      disclosure.title = t(disclosureWord, t('subtaskCount', children.length));
      disclosure.append(element('span', expanded ? '−' : children.length));
    }
    row.append(disclosure);
  } else if (!map) {
    row.append(element('span', undefined, 'disclosure-space'));
  }

  const check = element('input', undefined, 'check');
  check.type = 'checkbox';
  check.id = 'check-' + item.id;
  check.checked = item.done;
  check.setAttribute('aria-label', item.title);
  check.addEventListener('change', async () => {
    const done = check.checked;
    check.disabled = true;
    const saved = await saveItemDone(item.id, done);
    if (!saved) {
      check.checked = !done;
      check.disabled = false;
    }
    if (check.isConnected || saved) (byId(check.id) ?? byId('outline-title')).focus({ preventScroll: true });
  });
  const label = element('button', undefined, 'item-label');
  label.type = 'button';
  label.title = item.title;
  label.setAttribute('aria-haspopup', 'dialog');
  label.append(element('span', item.title, 'item-title'));
  if (item.deadline) label.append(element('small', `${t('deadlineShort')}: ${item.deadline}`));
  label.append(creationTime(item));
  label.addEventListener('click', () => openDetails(item.id));
  const actions = element('div', undefined, 'row-actions');
  if (!item.done) {
    const button = nextButton(item, () => {
      byId('next-' + item.id)?.focus({ preventScroll: true });
    });
    button.id = 'next-' + item.id;
    actions.append(button);
  }
  actions.append(iconButton('plus', t('addSubtaskTo', item.title), () => openEditor('child', item.id)));
  if (!map) {
    actions.append(
      iconButton('edit', t('editNamedItem', item.title), () => openEditor('rename', item.id)),
      iconButton('remove', t('deleteNamedItem', item.title), () => openDelete(item.id))
    );
  }
  row.append(check, label, actions);
  row.prepend(moveGrip(row, t('moveItem', item.title), (event) => moveWithKeys(event, item.id)));
  container.append(row);

  if (children.length) {
    const list = element('ul', undefined, map || depth < 5 ? 'child-list' : 'child-list compact');
    list.id = 'children-' + item.id;
    list.hidden = !expanded;
    if (!map || expanded) {
      list.append(...children.map((child) => renderNode(child, depth + 1, color)));
    }
    container.append(list);
  }
  return container;
}

let connectorObserver;

function drawConnectors(diagram, canvas) {
  const bounds = diagram.getBoundingClientRect();
  const scale = Math.min(window.devicePixelRatio, 8192 / Math.max(bounds.width, bounds.height));
  canvas.width = Math.ceil(bounds.width * scale);
  canvas.height = Math.ceil(bounds.height * scale);
  const pen = canvas.getContext('2d');
  if (!pen) return;
  pen.scale(scale, scale);
  pen.lineWidth = 1.8;
  pen.lineCap = 'round';
  for (const row of diagram.querySelectorAll('.row')) {
    const parent = row.parentElement.parentElement;
    const source = parent.previousElementSibling;
    if (!source?.matches('.row, .map-hub')) continue;
    const from = source.getBoundingClientRect();
    const to = row.getBoundingClientRect();
    const startX = from.right - bounds.left;
    const startY = from.top + from.height / 2 - bounds.top;
    const endX = to.left - bounds.left;
    const endY = to.top + to.height / 2 - bounds.top;
    const curveX = (startX + endX) / 2;
    pen.strokeStyle = row.parentElement.style.getPropertyValue('--branch-color');
    pen.globalAlpha = source.classList.contains('map-hub') ? .83 : .58;
    pen.beginPath();
    pen.moveTo(startX, startY);
    pen.bezierCurveTo(curveX, startY, curveX, endY, endX, endY);
    pen.stroke();
  }
}

function render() {
  stopDrag();
  const { project, roots } = scope();
  const all = [...walk(workspace.items)];
  const title = project ? project.title : t(viewNames[statusFilter]);
  const entries = project ? [...walk(roots)] : all;
  const done = entries.filter(({ item }) => item.done).length;
  const active = project ? entries.length - done : [...walk(activeProjects())].filter(({ item }) => !item.done).length;
  const counts = { all: project ? entries.length : workspace.items.length, active, done };
  const nodes = visibleNodes(roots);
  const map = isMap();
  byId('workspace').dataset.layout = map ? 'map' : 'outline';
  byId('show-map').setAttribute('aria-pressed', map);
  byId('show-outline').setAttribute('aria-pressed', !map);

  for (const button of statusButtons) {
    const type = button.dataset.status;
    button.setAttribute('aria-pressed', type === statusFilter);
    button.querySelector('.status-count').textContent = counts[type];
  }
  const projects = workspace.items.map((item, index) => ({ item, color: colors[index % colors.length] }));
  projects.sort(unfinishedFirst);
  if (project) byId('all-projects').removeAttribute('aria-current');
  else byId('all-projects').setAttribute('aria-current', 'page');
  byId('projects').replaceChildren(...projects.map(({ item, color }) => projectButton(item, color)));
  byId('breadcrumb').textContent = title;
  byId('outline-title').textContent = title;
  const allWorkspace = !project && statusFilter === 'all';
  byId('map-intro').hidden = !map || !allWorkspace;
  const summaryCount = statusFilter === 'all' ? entries.length : counts[statusFilter];
  byId('outline-description').textContent =
    (allWorkspace ? t('ideaCount', counts.all) + ' · ' : '') + t('itemCount', summaryCount);

  const tree = byId('tree');
  connectorObserver?.disconnect();
  tree.tabIndex = map ? 0 : -1;
  if (map) {
    tree.setAttribute('role', 'region');
    tree.setAttribute('aria-label', t('mindMap'));
  } else {
    tree.removeAttribute('role');
    tree.removeAttribute('aria-label');
  }
  if (nodes.length) {
    const list = element('ul', undefined, 'tree-list');
    list.append(...nodes.map((node) => {
      const index = workspace.items.indexOf(node.item);
      return renderNode(node, 0, colors[index % colors.length]);
    }));
    if (map) {
      const diagram = element('div', undefined, 'map-diagram');
      const connectors = element('canvas', undefined, 'map-connectors');
      connectors.setAttribute('aria-hidden', 'true');
      diagram.append(connectors);
      if (!project) {
        const hub = element('div', undefined, 'map-hub');
        const icon = element('span', undefined, 'map-hub-icon');
        icon.dataset.icon = 'sprout';
        hub.append(icon, element('strong', title));
        diagram.append(hub);
      }
      diagram.append(list);
      tree.replaceChildren(diagram);
      connectorObserver = new ResizeObserver(() => drawConnectors(diagram, connectors));
      connectorObserver.observe(diagram);
      for (const node of diagram.querySelectorAll('.row, .map-hub')) connectorObserver.observe(node);
    } else {
      tree.replaceChildren(list);
    }
  } else {
    const empty = { all: 'emptyAll', active: 'emptyActive', done: 'emptyDone' };
    tree.replaceChildren(element('p', t(empty[statusFilter]), 'empty'));
  }
  const branches = branchIds(nodes);
  byId('collapse').hidden = !branches.length;
  byId('collapse-label').textContent =
    t(branches.some(isExpanded) ? 'collapseAll' : 'expandAll');
  const ratio = entries.length ? done / entries.length : 0;
  byId('progress').value = ratio;
  byId('map-meter').value = ratio;
  byId('progress-number').textContent = Math.round(ratio * 100) + '%';
  byId('progress-description').textContent = t('completedItems', done, entries.length);
  byId('map-progress').textContent = t('completedShort', done, entries.length);
  renderNext(all);
  renderUndo();
  if (dataDialog.open) renderTrash();
  decorateIcons();
}

function revealItem(item, ancestors) {
  selectedProjectId = (ancestors[0] ?? item).id;
  if (!matchesStatus(item)) statusFilter = 'all';
  update(() => setBranches(ancestors.map(({ id }) => id), true));
  focusItem(item.id);
}

async function toggleNext(id, button, errorId) {
  const entry = find(id);
  if (!entry || entry.item.done || !canEdit()) return false;
  button.disabled = true;
  const next_at = entry.item.nextAt ? null : new Date().toISOString();
  const saved = await saveItemPatch(id, { next_at }, errorId);
  button.disabled = false;
  return saved;
}

function nextButton(item, onSaved) {
  const button = iconButton('next', t('markNext', item.title), async () => {
    if (await toggleNext(item.id, button)) onSaved();
  });
  button.classList.add('next-toggle');
  button.title = t(isDeadlineNext(item) ? 'deadlineNext' : item.nextAt ? 'removeNext' : 'addNext');
  button.setAttribute('aria-pressed', Boolean(item.nextAt || isDeadlineNext(item)));
  button.disabled = isDeadlineNext(item);
  return button;
}

const nextPreviewLimit = 4;
let nextExpanded = false;

function renderNext(entries) {
  const pending = entries.filter(({ item }) => isNext(item))
    .sort((a, b) => Number(Boolean(b.item.deadline)) - Number(Boolean(a.item.deadline))
      || Date.parse(a.item.nextAt ?? a.item.deadline) - Date.parse(b.item.nextAt ?? b.item.deadline));
  const list = byId('next-list');
  const expand = byId('next-expand');
  expand.hidden = pending.length <= nextPreviewLimit;
  if (expand.hidden) nextExpanded = false;
  expand.setAttribute('aria-expanded', nextExpanded);
  setText('next-expand-label', nextExpanded ? 'showLessNext' : 'showAllNext');
  list.hidden = !pending.length;
  byId('next-hint').hidden = Boolean(pending.length);
  byId('next-count').hidden = !pending.length;
  byId('next-count').textContent = pending.length;
  const visible = nextExpanded ? pending : pending.slice(0, nextPreviewLimit);
  list.replaceChildren(...visible.map(({ item, ancestors }, index) => {
    const card = element('li', undefined, 'next-item');
    const check = element('input', undefined, 'check');
    check.type = 'checkbox';
    check.setAttribute('aria-label', t('completeNamedItem', item.title));
    check.addEventListener('change', async () => {
      check.disabled = true;
      if (await saveItemDone(item.id, true)) {
        const next = list.children[Math.min(index, list.children.length - 1)]?.querySelector('input');
        (next ?? byId('next-title')).focus({ preventScroll: true });
      } else {
        check.checked = false;
        check.disabled = false;
      }
    });
    const link = element('button', undefined, 'next-link');
    link.type = 'button';
    link.title = item.title;
    link.append(element('span', item.title, 'next-item-title'));
    if (item.deadline || ancestors.length) {
      const meta = element('small', undefined, 'next-meta');
      if (item.deadline) meta.append(element('span', `${t('deadlineShort')}: ${item.deadline}`, 'next-date'));
      if (ancestors.length) meta.append(element('span', ancestors.map((parent) => parent.title).join(' / '), 'next-path'));
      link.append(meta);
    }
    link.append(creationTime(item));
    link.addEventListener('click', () => revealItem(item, ancestors));
    const remove = nextButton(item, () => {
      const row = list.children[Math.min(index, list.children.length - 1)];
      const next = row?.querySelector('.next-toggle:not(:disabled)') ?? row?.querySelector('.next-link');
      (next ?? byId('next-title')).focus({ preventScroll: true });
    });
    card.append(check, link, remove);
    return card;
  }));
}

byId('next-expand').addEventListener('click', () => {
  nextExpanded = !nextExpanded;
  renderNext([...walk(workspace.items)]);
  decorateIcons();
});

function renderDetailsNext(item) {
  const button = byId('next-details');
  button.hidden = item.done;
  button.setAttribute('aria-pressed', Boolean(item.nextAt || isDeadlineNext(item)));
  button.disabled = isDeadlineNext(item);
  setText('next-details-label', isDeadlineNext(item) ? 'deadlineNext' : item.nextAt ? 'removeNext' : 'addNext');
}

function openDetails(id) {
  const entry = find(id);
  if (!entry) return;
  detailsTarget = id;
  const content = entry.item.content ?? '';
  byId('details-title').textContent = entry.item.title;
  const body = byId('details-content');
  body.textContent = content || t('noContent');
  body.classList.toggle('missing-content', !content);
  setMessage('details-error', '');
  renderDetailsNext(entry.item);
  detailsDialog.showModal();
}

function openEditor(mode, id) {
  if (!canEdit()) return;
  const entry = id ? find(id) : undefined;
  if (id && !entry) return;
  const titles = { root: 'newIdea', child: 'addSubtask', rename: 'editItem' };
  editTarget = { mode, id };
  const batch = mode !== 'rename';
  editor.classList.toggle('batch', batch);
  byId('single-editor').hidden = batch;
  byId('batch-editor').hidden = !batch;
  setMessage('editor-error', '');
  byId('editor-title').textContent = t(titles[mode]);
  byId('editor-context').textContent = mode === 'child' ? t('childContext', entry.item.title) : '';
  byId('editor-context').hidden = mode !== 'child';
  titleInput.value = mode === 'rename' ? entry.item.title : '';
  contentInput.value = mode === 'rename' ? entry.item.content ?? '' : '';
  deadlineInput.value = mode === 'rename' ? entry.item.deadline ?? '' : '';
  renderRepeatDays(mode === 'rename' ? entry.item.repeatDays ?? [] : []);
  titleInput.setCustomValidity('');
  drafts = batch ? [newDraft()] : [];
  renderDrafts();
  setMenu(false);
  editor.showModal();
  if (batch) draftList.querySelector('input').focus();
  else titleInput.select();
}

function renderRepeatDays(selectedDays) {
  const names = messages.weekdayNames[language === 'en' ? 1 : 0];
  const list = byId('repeat-days');
  list.replaceChildren(...names.map((name, day) => {
    const label = element('label', undefined, 'weekday-option');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    checkbox.value = day;
    checkbox.checked = selectedDays.includes(day);
    checkbox.setAttribute('aria-label', t('repeatDayLabel', name));
    label.append(checkbox, element('span', name));
    return label;
  }));
}

document.addEventListener('languagechange', () => {
  const entry = editTarget?.mode === 'rename' ? find(editTarget.id) : undefined;
  renderRepeatDays(entry?.item.repeatDays ?? []);
});

let drafts = [];

function newDraft(depth = 0, title = '') {
  const id = crypto.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2);
  return { id, depth, title, content: '', showNote: false, showSchedule: false, deadline: '', repeatDays: [] };
}

function draftEnd(index) {
  const next = drafts.findIndex(({ depth }, i) => i > index && depth <= drafts[index].depth);
  return next < 0 ? drafts.length : next;
}

function previousDraftSibling(index) {
  const depth = drafts[index].depth;
  let previous = index - 1;
  while (previous >= 0 && drafts[previous].depth > depth) previous--;
  return drafts[previous]?.depth === depth ? previous : -1;
}

function draftParent(index) {
  return drafts.findLastIndex(({ depth }, i) => i < index && depth < drafts[index].depth);
}

function draftDestination(index, targetIndex, placement) {
  if (index < 0) return;
  const end = draftEnd(index);
  if (placement === 'root') return { end, position: drafts.length, depth: 0 };
  if (targetIndex < 0 || (targetIndex >= index && targetIndex < end)) return;
  const target = drafts[targetIndex];
  const inside = placement === 'inside';
  return {
    end,
    position: placement === 'before' ? targetIndex : draftEnd(targetIndex),
    depth: target.depth + Number(inside),
  };
}

function moveDraft(index, targetIndex, placement, focusField = 'input') {
  const destination = draftDestination(index, targetIndex, placement);
  if (!destination) return false;
  const { end, position, depth } = destination;
  const branch = drafts.splice(index, end - index);
  const offset = depth - branch[0].depth;
  for (const draft of branch) draft.depth += offset;
  drafts.splice(position > index ? position - branch.length : position, 0, ...branch);
  renderDrafts(branch[0].id, focusField);
  return true;
}

function changeDraftDepth(index, direction, focusField) {
  return direction === 1
    ? moveDraft(index, previousDraftSibling(index), 'inside', focusField)
    : moveDraft(index, draftParent(index), 'after', focusField);
}

function moveDraftWithKeys(event, index) {
  const focusField = '.move-grip';
  const next = draftEnd(index);
  const { key } = event;
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    changeDraftDepth(index, key === 'ArrowRight' ? 1 : -1, focusField);
  } else if (key === 'ArrowUp') {
    moveDraft(index, previousDraftSibling(index), 'before', focusField);
  } else if (key === 'ArrowDown') {
    if (drafts[next]?.depth === drafts[index].depth) moveDraft(index, next, 'after', focusField);
  } else return;
  event.preventDefault();
}

function addDraft(index) {
  const draft = newDraft(index < 0 ? 0 : drafts[index].depth);
  const next = index < 0 ? drafts.length : draftEnd(index);
  drafts.splice(next, 0, draft);
  renderDrafts(draft.id);
}

function removeDraft(index) {
  drafts.splice(index, draftEnd(index) - index);
  if (!drafts.length) drafts.push(newDraft());
  renderDrafts(drafts[Math.min(index, drafts.length - 1)].id);
}

function pasteDrafts(event, index) {
  const draft = drafts[index];
  const lines = event.clipboardData.getData('text/plain').split(/\r\n?|\n/).filter(line => line.trim());
  if (draft.title.trim() || lines.length < 2) return;
  event.preventDefault();
  // Match leading tabs or spaces to the indentation levels seen in the list.
  const indentOf = (line) => line.match(/^[\t ]*/)[0].replaceAll('\t', '    ').length;
  const levels = [indentOf(lines[0])];
  const pasted = lines.slice(1).map((line) => {
    const indent = indentOf(line);
    while (levels.length > 1 && indent < levels.at(-1)) levels.pop();
    if (indent > levels.at(-1)) levels.push(indent);
    return newDraft(draft.depth + levels.length - 1, line.trim());
  });
  const end = draftEnd(index);
  draft.title = lines[0].trim();
  drafts.splice(end, 0, ...pasted);
  renderDrafts(pasted.at(-1).id);
}

function renderDrafts(focusId, focusField = 'input') {
  if (drag?.draft) stopDrag();
  draftList.replaceChildren(...drafts.map((draft, index) => {
    const group = element('div', undefined, 'draft-row');
    group.style.setProperty('--depth', Math.min(draft.depth, 6));
    group.id = 'draft-' + draft.id;
    const line = element('div', undefined, 'draft-line');
    line.dataset.moveId = draft.id;
    const title = element('input');
    title.type = 'text';
    title.maxLength = 180;
    title.value = draft.title;
    title.placeholder = t('titlePlaceholder');
    title.setAttribute('aria-label', t('draftTitle', index + 1, draft.depth + 1));
    title.addEventListener('input', () => {
      draft.title = title.value;
      title.setCustomValidity('');
    });
    title.addEventListener('paste', (event) => pasteDrafts(event, index));
    title.addEventListener('keydown', (event) => {
      if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.key === 'Enter') addDraft(index);
      else if (event.key === 'Tab' && changeDraftDepth(index, event.shiftKey ? -1 : 1)) {
        // Keep focus on the row while changing its level.
      } else if (event.key === 'Backspace' && !draft.title && !draft.content && draftEnd(index) === index + 1
          && drafts.length > 1) removeDraft(index);
      else return;
      event.preventDefault();
    });
    const note = iconButton('note', t('content'), () => {
      draft.showNote = !draft.showNote;
      renderDrafts(draft.id, draft.showNote ? 'textarea' : 'input');
    });
    note.setAttribute('aria-expanded', draft.showNote);
    note.setAttribute('aria-controls', 'draft-note-' + draft.id);
    note.classList.toggle('has-note', Boolean(draft.content));
    const scheduleLabel = t(draft.showSchedule ? 'hideScheduleSettings' : 'scheduleSettings');
    const schedule = element('button', undefined, 'icon-button draft-schedule-toggle');
    schedule.type = 'button';
    schedule.setAttribute('aria-label', scheduleLabel);
    schedule.title = scheduleLabel;
    schedule.addEventListener('click', () => {
      draft.showSchedule = !draft.showSchedule;
      renderDrafts(draft.id, '.draft-schedule-toggle');
    });
    schedule.classList.toggle('has-note', Boolean(draft.deadline || draft.repeatDays.length));
    schedule.setAttribute('aria-expanded', draft.showSchedule);
    schedule.setAttribute('aria-controls', 'draft-schedule-' + draft.id);
    const outdent = iconButton('outdent', t('outdent'), () => changeDraftDepth(index, -1));
    outdent.disabled = !draft.depth;
    const indent = iconButton('indent', t('indent'), () => changeDraftDepth(index, 1));
    indent.disabled = previousDraftSibling(index) < 0;
    const grip = moveGrip(line, t('moveDraft', index + 1), (event) => moveDraftWithKeys(event, index));
    grip.disabled = drafts.length === 1;
    line.append(grip, title, note, schedule, outdent, indent,
      iconButton('close', t('removeDraft'), () => removeDraft(index)));
    const content = element('textarea');
    content.id = 'draft-note-' + draft.id;
    content.rows = 2;
    content.value = draft.content;
    content.hidden = !draft.showNote;
    content.placeholder = t('contentPlaceholder');
    content.setAttribute('aria-label', t('content'));
    content.addEventListener('input', () => {
      draft.content = content.value;
      note.classList.toggle('has-note', Boolean(draft.content));
    });
    const settings = element('div', undefined, 'draft-schedule');
    settings.id = 'draft-schedule-' + draft.id;
    settings.hidden = !draft.showSchedule;
    const deadlineLabel = element('label', t('deadline'));
    const deadline = element('input');
    deadline.type = 'date';
    deadline.value = draft.deadline;
    deadline.setAttribute('aria-label', t('deadline'));
    deadline.addEventListener('input', () => {
      draft.deadline = deadline.value;
      schedule.classList.toggle('has-note', Boolean(draft.deadline || draft.repeatDays.length));
    });
    deadlineLabel.append(deadline);
    const repeatLabel = element('span', t('repeatWeekly'), 'draft-repeat-label');
    const weekdays = element('div', undefined, 'weekday-options');
    const dayNames = messages.weekdayNames[language === 'en' ? 1 : 0];
    for (const [day, name] of dayNames.entries()) {
      const option = element('label', undefined, 'weekday-option');
      const checkbox = element('input');
      checkbox.type = 'checkbox';
      checkbox.value = day;
      checkbox.checked = draft.repeatDays.includes(day);
      checkbox.setAttribute('aria-label', t('repeatDayLabel', name));
      checkbox.addEventListener('change', () => {
        draft.repeatDays = [...weekdays.querySelectorAll('input:checked')].map((input) => Number(input.value));
        schedule.classList.toggle('has-note', Boolean(draft.deadline || draft.repeatDays.length));
      });
      option.append(checkbox, element('span', name));
      weekdays.append(option);
    }
    settings.append(deadlineLabel, repeatLabel, weekdays);
    group.append(line, content, settings);
    return group;
  }));
  decorateIcons();
  if (focusId) {
    const control = byId('draft-' + focusId).querySelector(focusField);
    control.focus();
    if (control.setSelectionRange) control.setSelectionRange(control.value.length, control.value.length);
  }
}

function openDelete(id) {
  if (!canEdit()) return;
  const entry = find(id);
  if (!entry) return;
  deleteTarget = id;
  setMessage('delete-error', '');
  const count = [...walk(entry.item.children)].length;
  byId('delete-description').textContent = count
    ? t('confirmDeleteBranch', entry.item.title, t('subtaskCount', count))
    : t('confirmDelete', entry.item.title);
  deleteDialog.returnValue = 'cancel';
  deleteDialog.showModal();
}

function focusItem(id) {
  const row = byId('item-' + id);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function siblingsOf(parent) {
  return parent ? parent.children : workspace.items;
}

function moveDestination(id, targetId, placement) {
  const source = find(id);
  const target = targetId && find(targetId);
  if (!source || (targetId && !target) || id === targetId) return;
  const ancestors = target?.ancestors ?? [];
  if (ancestors.some((parent) => parent.id === id)) return;
  return {
    source,
    target,
    parents: placement === 'inside' ? [...ancestors, target.item] : ancestors,
  };
}

async function moveItem(id, targetId, placement, keyboard = false) {
  if (!moveDestination(id, targetId, placement)) return;
  const saved = await saveItems((rows) => {
    if (rows) {
      workspace.items = buildCloudItems(rows);
    } else {
      const move = moveDestination(id, targetId, placement);
      if (!move) return false;
      const { source, target, parents } = move;
      const from = siblingsOf(source.ancestors.at(-1));
      const into = siblingsOf(parents.at(-1));
      from.splice(from.indexOf(source.item), 1);
      const index = placement === 'before' || placement === 'after'
        ? into.indexOf(target.item) + Number(placement === 'after') : into.length;
      into.splice(index, 0, source.item);
    }
    const moved = find(id);
    if (!moved) return;
    const root = moved.ancestors[0] ?? moved.item;
    if (selectedProjectId) {
      selectedProjectId = root.id;
    } else if (statusFilter === 'active' && root.done) {
      statusFilter = 'all';
    }
    setBranches(moved.ancestors.map(parent => parent.id), true);
  }, (owner) => cloudResult(cloud.rpc('move_idea', { owner, item_id: id, target_id: targetId, placement })));
  if (!saved) return;
  focusItem(id);
  if (keyboard) byId('item-' + id)?.querySelector('.move-grip').focus({ preventScroll: true });
  const moved = find(id);
  if (moved) byId('move-status').textContent = t('moveSaved', moved.item.title);
}

function moveWithKeys(event, id) {
  if (!canEdit() || !['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  const { item, ancestors } = find(id);
  const parent = ancestors.at(-1);
  const siblings = siblingsOf(parent).filter(({ id }) => byId('item-' + id)?.getClientRects().length);
  const index = siblings.indexOf(item);
  let target;
  let placement;
  switch (event.key) {
    case 'ArrowUp':
    case 'ArrowDown': {
      const down = event.key === 'ArrowDown';
      const group = siblings.filter(sibling => sibling.done === item.done);
      target = group[group.indexOf(item) + (down ? 1 : -1)];
      placement = down ? 'after' : 'before';
      break;
    }
    case 'ArrowRight':
      target = siblings[index - 1];
      placement = 'inside';
      break;
    case 'ArrowLeft':
      target = parent;
      placement = 'after';
      break;
  }
  event.preventDefault();
  if (target) void moveItem(id, target.id, placement, true);
}

let drag;

function moveGrip(row, label, onKey) {
  const grip = iconButton('grip', label);
  grip.classList.add('move-grip');
  grip.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown ArrowLeft ArrowRight');
  grip.addEventListener('pointerdown', (event) => startDrag(event, row));
  grip.addEventListener('keydown', onKey);
  return grip;
}

function startDrag(event, row) {
  if (!canEdit() || drag || event.button !== 0 || !event.isPrimary) return;
  const grip = event.currentTarget;
  const draft = row.classList.contains('draft-line');
  grip.setPointerCapture(event.pointerId);
  drag = {
    id: row.dataset.moveId, pointerId: event.pointerId, row, grip, draft,
    root: byId(draft ? 'draft-move-root' : 'move-root'),
    x: event.clientX, y: event.clientY,
  };
}

function stopDrag() {
  if (!drag) return;
  const move = drag;
  drag = undefined;
  cancelAnimationFrame(move.frame);
  move.row.classList.remove('drag-source');
  delete document.body.dataset.dragging;
  move.root.hidden = true;
  if (move.target) delete move.target.dataset.drop;
  if (move.grip.hasPointerCapture(move.pointerId)) move.grip.releasePointerCapture(move.pointerId);
  return move;
}

function updateDropTarget() {
  const hit = document.elementFromPoint(drag.x, drag.y);
  const root = drag.root.contains(hit) ? drag.root : null;
  const row = hit?.closest(drag.draft ? '.draft-line' : '#tree .row');
  let target = root ?? row;
  let placement = 'root';
  let targetId = null;
  if (!root && row) {
    targetId = row.dataset.moveId;
    const bounds = row.getBoundingClientRect();
    const ratio = (drag.y - bounds.top) / bounds.height;
    placement = ratio < .26 ? 'before' : ratio > .74 ? 'after' : 'inside';
    if (drag.draft) {
      const source = drafts.findIndex(({ id }) => id === drag.id);
      const destination = drafts.findIndex(({ id }) => id === targetId);
      if (!draftDestination(source, destination, placement)) target = undefined;
    } else {
      const move = moveDestination(drag.id, targetId, placement);
      if (!move || (placement !== 'inside' && move.source.ancestors.at(-1) === move.parents.at(-1)
          && move.source.item.done !== move.target.item.done)) target = undefined;
    }
  }
  if (drag.target && drag.target !== target) delete drag.target.dataset.drop;
  if (target) target.dataset.drop = placement;
  Object.assign(drag, { target, targetId, placement });
}

function scrollDrag(now) {
  if (!drag?.active) return;
  const { x, y } = drag;
  if (now - drag.movedAt > 160) {
    const edge = (point, start, end) => point < start + 36 ? -10 : point > end - 36 ? 10 : 0;
    if (drag.draft) {
      const bounds = editor.getBoundingClientRect();
      editor.scrollBy(0, edge(y, bounds.top, bounds.bottom));
    } else {
      const tree = byId('tree');
      const bounds = tree.getBoundingClientRect();
      if (isMap() && x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom) {
        tree.scrollBy(edge(x, bounds.left, bounds.right), edge(y, bounds.top, bounds.bottom));
      }
      window.scrollBy(0, edge(y, 0, window.innerHeight));
    }
    updateDropTarget();
  }
  drag.frame = requestAnimationFrame(scrollDrag);
}

document.addEventListener('pointermove', (event) => {
  if (drag?.pointerId !== event.pointerId) return;
  if (!drag.active) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
    drag.active = true;
    drag.row.classList.add('drag-source');
    document.body.dataset.dragging = '';
    drag.root.hidden = false;
    drag.frame = requestAnimationFrame(scrollDrag);
  }
  drag.x = event.clientX;
  drag.y = event.clientY;
  drag.movedAt = performance.now();
  updateDropTarget();
});

document.addEventListener('pointerup', (event) => {
  if (drag?.pointerId !== event.pointerId) return;
  if (drag.active) {
    drag.x = event.clientX;
    drag.y = event.clientY;
    updateDropTarget();
  }
  const move = stopDrag();
  if (!move.target) return;
  if (move.draft) {
    const source = drafts.findIndex(({ id }) => id === move.id);
    const destination = drafts.findIndex(({ id }) => id === move.targetId);
    moveDraft(source, destination, move.placement, '.move-grip');
  } else {
    void moveItem(move.id, move.targetId, move.placement);
  }
});

for (const type of ['pointercancel', 'lostpointercapture']) {
  document.addEventListener(type, (event) => {
    if (drag?.pointerId === event.pointerId) stopDrag();
  });
}

function renderSearch() {
  const query = searchInput.value.trim().toLocaleLowerCase();
  const results = byId('search-results');
  results.replaceChildren();
  if (!query) return;
  for (const { item, ancestors } of walk(workspace.items)) {
    if (!item.title.toLocaleLowerCase().includes(query)) continue;
    const button = element('button', item.title, 'search-result');
    button.append(element('small', [t('allIdeas'), ...ancestors.map((parent) => parent.title)].join(' / ')));
    button.addEventListener('click', () => {
      searchDialog.close();
      revealItem(item, ancestors);
    });
    results.append(button);
  }
  if (!results.children.length) results.append(element('p', t('noResults'), 'empty'));
}

function openSearch() {
  if (!authReady || (account && !cloudReady)) return;
  setMenu(false);
  searchInput.value = '';
  renderSearch();
  searchDialog.showModal();
}

async function patchCloudItem(owner, id, patch) {
  // Return the columns available on this database, including before the scheduling migration.
  const row = await cloudResult(cloud.from('ideas').update(patch).eq('user_id', owner).eq('id', id).select().maybeSingle());
  if (!row) throw new Error('Item was removed from the cloud');
  const { title, content, done, updated_at, completed_at, next_at, deadline, repeat_days, repeat_last_on } = row;
  return {
    title, content, done, updatedAt: updated_at, completedAt: completed_at, nextAt: next_at,
    deadline: deadline ?? null, repeatDays: repeat_days ?? [], repeatLastOn: repeat_last_on ?? null,
  };
}

function saveItemDone(id, done) {
  return saveItems((rows) => {
    if (rows) {
      Object.assign(workspace, buildCloudWorkspace(rows));
      return;
    }
    const entry = find(id);
    if (!entry) return false;
    const now = new Date().toISOString();
    const setDone = (item, state) => {
      if (item.done !== state) {
        item.done = state;
        item.updatedAt = now;
        item.completedAt = state ? now : null;
      }
      if (state) item.nextAt = null;
    };
    setDone(entry.item, done);
    if (!done) return;
    for (let index = entry.ancestors.length - 1; index >= 0; index--) {
      const parent = entry.ancestors[index];
      if (!parent.children.every((child) => child.done)) break;
      setDone(parent, true);
    }
  }, (owner) => cloudResult(cloud.rpc('set_idea_done', { owner, item_id: id, completed: done })));
}

function saveItemPatch(id, patch, errorId) {
  const { next_at, deadline, repeat_days, repeat_last_on, ...fields } = patch;
  const cloudPatch = { ...fields };
  if (next_at !== undefined) cloudPatch.next_at = next_at;
  if (deadline !== undefined) cloudPatch.deadline = deadline;
  if (repeat_days !== undefined) cloudPatch.repeat_days = repeat_days;
  if (repeat_last_on !== undefined) cloudPatch.repeat_last_on = repeat_last_on;
  return saveItems((saved) => {
    const entry = find(id);
    if (!entry) return false;
    const { item } = entry;
    if (saved) {
      Object.assign(item, saved);
    } else {
      if (Object.entries(fields).some(([key, value]) => item[key] !== value)) {
        item.updatedAt = new Date().toISOString();
        if ('done' in fields && item.done !== fields.done) item.completedAt = fields.done ? item.updatedAt : null;
      }
      Object.assign(item, fields);
      if (next_at !== undefined) item.nextAt = next_at;
      if (deadline !== undefined) item.deadline = deadline;
      if (repeat_days !== undefined) item.repeatDays = repeat_days;
      if (repeat_last_on !== undefined) item.repeatLastOn = repeat_last_on;
    }
  }, (owner) => patchCloudItem(owner, id, cloudPatch), errorId);
}

let recurringRefreshRunning = false;

async function refreshRecurringItems() {
  if (recurringRefreshRunning || !canEdit() || document.querySelector('dialog[open]')) return;
  const today = localDateString();
  const weekday = new Date().getDay();
  const due = [...walk(workspace.items)]
    .filter(({ item }) => (item.repeatDays ?? []).includes(weekday) && item.repeatLastOn !== today);
  if (!due.length) return;
  recurringRefreshRunning = true;
  try {
    for (const { item } of due) {
      if (!find(item.id)) continue;
      await saveItemPatch(item.id, {
        done: false,
        next_at: new Date().toISOString(),
        repeat_last_on: today,
      });
    }
  } finally {
    recurringRefreshRunning = false;
  }
}

function draftRows(parentId) {
  const rows = [];
  const parents = [];
  for (const draft of drafts) {
    parents.length = draft.depth;
    const title = draft.title.trim();
    const content = draft.content.trim();
    const parent = parents.at(-1);
    const error = !title && content ? 'titleRequired' : [...title].length > 180 ? 'draftTitleTooLong'
      : title && draft.depth && !parent ? 'draftParentRequired' : '';
    if (error) {
      const input = byId('draft-' + draft.id).querySelector('input');
      input.setCustomValidity(t(error));
      input.reportValidity();
      return;
    }
    parents.push(title ? draft.id : null);
    if (title) rows.push({
      id: draft.id, parent_id: parent ?? parentId ?? null, title, content,
      deadline: draft.deadline || null, repeat_days: draft.repeatDays,
    });
  }
  if (rows.length) return rows;
  const input = draftList.querySelector('input');
  input.setCustomValidity(t('titleRequired'));
  input.reportValidity();
}

function saveNewItems(parentId, rows) {
  return saveItems((cloudRows) => {
    if (cloudRows) {
      workspace.items = buildCloudItems(cloudRows);
    } else {
      const parent = parentId ? find(parentId) : undefined;
      if (parentId && !parent) return false;
      const newItems = new Map();
      const now = new Date().toISOString();
      const additions = new Map();
      for (const { id, parent_id, title, content, deadline, repeat_days } of rows) {
        const item = idea(id, title, [], false, content);
        const parent = newItems.get(parent_id) ?? (parentId ? find(parentId)?.item : undefined);
        const siblings = siblingsOf(parent);
        if (!additions.has(siblings)) additions.set(siblings, []);
        additions.get(siblings).push(item);
        item.deadline = deadline;
        item.repeatDays = repeat_days;
        item.createdAt = now;
        item.updatedAt = now;
        newItems.set(id, item);
      }
      for (const [siblings, items] of additions) siblings.unshift(...items);
    }
    if (!parentId) {
      selectedProjectId = undefined;
      statusFilter = 'all';
    } else {
      const entry = find(parentId);
      if (entry) {
        const root = entry.ancestors[0] ?? entry.item;
        if (statusFilter === 'done') {
          selectedProjectId = root.id;
          statusFilter = 'all';
        } else if (!selectedProjectId && statusFilter === 'active' && root.done) {
          selectedProjectId = root.id;
        }
        setBranches([...entry.ancestors.map(parent => parent.id), parentId], true);
      }
    }
    setBranches(rows.map(({ parent_id }) => parent_id).filter(Boolean), true);
  }, (owner) => cloudResult(cloud.rpc('create_ideas', { owner, items: rows })), 'editor-error');
}

editorForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!canEdit()) return;
  const { mode, id } = editTarget;
  const batch = mode !== 'rename';
  const rows = batch ? draftRows(id) : undefined;
  if (batch && !rows) return;
  if (!batch && !titleInput.value.trim()) {
    titleInput.setCustomValidity(t('titleRequired'));
    titleInput.reportValidity();
    return;
  }
  editorForm.inert = Boolean(account);
  const repeatDays = [...byId('repeat-days').querySelectorAll('input:checked')].map((input) => Number(input.value));
  const current = !batch ? find(id)?.item : undefined;
  const deadline = deadlineInput.value || null;
  const repeatChanged = current && JSON.stringify(current.repeatDays ?? []) !== JSON.stringify(repeatDays);
  const saved = await (batch ? saveNewItems(id, rows) : saveItemPatch(id, {
    title: titleInput.value.trim(), content: contentInput.value.trim(),
    ...(deadline !== (current?.deadline ?? null) ? { deadline } : {}),
    ...(repeatChanged ? { repeat_days: repeatDays, repeat_last_on: null } : {}),
  }, 'editor-error'));
  editorForm.inert = false;
  if (!saved) {
    if (!account && batch && id && !find(id)) setMessage('editor-error', 'parentRemoved');
    byId('submit-editor').focus();
    return;
  }
  editor.close();
  focusItem(rows?.[0].id ?? id);
});

deleteDialog.querySelector('form').addEventListener('submit', async (event) => {
  if (event.submitter?.value !== 'delete') return;
  event.preventDefault();
  if (!canEdit()) return;
  const form = event.currentTarget;
  const id = deleteTarget;
  form.inert = Boolean(account);
  const saved = await saveItems((rows) => {
    if (rows) {
      Object.assign(workspace, buildCloudWorkspace(rows));
      return;
    }
    const entry = find(id);
    if (!entry) return false;
    const parent = entry.ancestors.at(-1);
    const siblings = siblingsOf(parent);
    const index = siblings.indexOf(entry.item);
    workspace.trash ??= [];
    workspace.trash.push({
      item: entry.item, parentId: parent?.id ?? null, deletedAt: new Date().toISOString(), index,
      previousId: siblings[index - 1]?.id, nextId: siblings[index + 1]?.id,
    });
    siblings.splice(index, 1);
  }, (owner) => setCloudDeletion(owner, id, true), 'delete-error');
  form.inert = false;
  if (!saved) {
    event.submitter.focus();
    return;
  }
  deleteDialog.close();
  undoTarget = id;
  renderUndo();
  byId('outline-title').focus({ preventScroll: true });
});

function setCloudDeletion(owner, id, deleted) {
  return cloudResult(cloud.rpc('set_idea_deleted', { owner, item_id: id, deleted }));
}

function renderUndo() {
  const entry = workspace.trash?.find(({ item }) => item.id === undoTarget);
  byId('undo-notice').hidden = !entry;
  byId('undo-delete').disabled = !canEdit() || Boolean(entry?.parentId && !find(entry.parentId));
}

function renderTrash() {
  const entries = [...(workspace.trash ?? [])].sort((a, b) => Date.parse(b.deletedAt) - Date.parse(a.deletedAt));
  const list = byId('trash-list');
  list.hidden = !entries.length;
  byId('trash-empty').hidden = Boolean(entries.length);
  const date = new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeStyle: 'short' });
  list.replaceChildren(...entries.map(({ item, deletedAt, parentId }) => {
    const row = element('li', undefined, 'trash-item');
    const copy = element('div');
    const blocked = Boolean(parentId && !find(parentId));
    const count = [...walk(item.children)].length;
    const metadata = [date.format(new Date(deletedAt))];
    if (count) metadata.push(t('subtaskCount', count));
    if (blocked) metadata.push(t('trashParentFirst'));
    copy.append(element('strong', item.title), element('small', metadata.join(' · ')));
    const button = element('button', t('restore'), 'button secondary');
    button.type = 'button';
    button.disabled = blocked || !canEdit();
    button.setAttribute('aria-label', t('restoreNamedItem', item.title));
    button.addEventListener('click', () => restoreItem(item.id));
    row.append(copy, button);
    return row;
  }));
}

async function restoreItem(id) {
  const inDialog = dataDialog.open;
  if (inDialog) setMessage('trash-message', '');
  const saved = await saveItems((rows) => {
    if (rows) {
      Object.assign(workspace, buildCloudWorkspace(rows));
      return;
    }
    const index = workspace.trash?.findIndex(({ item }) => item.id === id) ?? -1;
    if (index === -1) return false;
    const entry = workspace.trash[index];
    const parent = entry.parentId && find(entry.parentId);
    if (entry.parentId && !parent) return false;
    const siblings = siblingsOf(parent?.item);
    const next = siblings.findIndex(({ id }) => id === entry.nextId);
    const previous = siblings.findIndex(({ id }) => id === entry.previousId);
    const position = next !== -1 ? next : previous !== -1 ? previous + 1 : entry.index;
    siblings.splice(position, 0, entry.item);
    workspace.trash.splice(index, 1);
  }, (owner) => setCloudDeletion(owner, id, false), inDialog ? 'trash-message' : undefined);
  if (!saved) return;
  if (undoTarget === id) undoTarget = undefined;
  if (dataDialog.open) {
    setMessage('trash-message', 'restored');
    byId('trash-title').focus({ preventScroll: true });
  } else {
    const entry = find(id);
    if (entry) revealItem(entry.item, entry.ancestors);
  }
}

function markdownText(text) {
  return text.replace(/[\\`*_\[\]<>|~&]/g, '\\$&');
}

function exportMarkdown() {
  const lines = ['# NoteSomething', ''];
  for (const { item, ancestors } of walk(workspace.items)) {
    const indent = '    '.repeat(ancestors.length);
    const deadline = item.deadline ? ` (${t('deadlineShort')}: ${item.deadline})` : '';
    lines.push(`${indent}- [${item.done ? 'x' : ' '}] ${markdownText(item.title.replace(/\s+/g, ' '))}${deadline}`);
    if (item.content) {
      lines.push('', ...item.content.split(/\r\n?|\n/).map((line) => `${indent}    > ${markdownText(line)}`), '');
    }
  }
  return lines.join('\n').trimEnd() + '\n';
}

function backupItem({ id, title, content, done, createdAt, updatedAt, completedAt, nextAt, deadline, repeatDays, repeatLastOn, children }) {
  return {
    id, title, content: content ?? '', done, createdAt: createdAt ?? null, updatedAt: updatedAt ?? null,
    completedAt: completedAt ?? null, nextAt: nextAt ?? null, deadline: deadline ?? null,
    repeatDays: repeatDays ?? [], repeatLastOn: repeatLastOn ?? null, children: children.map(backupItem),
  };
}

function downloadWorkspace(format) {
  if (!canEdit()) return;
  const exportedAt = new Date().toISOString();
  const markdown = format === 'md';
  const content = markdown ? exportMarkdown() : JSON.stringify({
    format: 'notesomething', version: 1, exportedAt, items: workspace.items.map(backupItem),
    trash: (workspace.trash ?? []).map(({ item, ...entry }) => ({ ...entry, item: backupItem(item) })),
  }, null, 2) + '\n';
  const blob = new Blob([content], { type: markdown ? 'text/markdown;charset=utf-8' : 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = element('a');
  link.href = url;
  link.download = `notesomething-${exportedAt.slice(0, 10)}.${format}`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

byId('undo-delete').addEventListener('click', () => restoreItem(undoTarget));
byId('dismiss-undo').addEventListener('click', () => {
  undoTarget = undefined;
  renderUndo();
  byId('outline-title').focus({ preventScroll: true });
});
byId('open-data').addEventListener('click', () => {
  setMessage('trash-message', '');
  renderTrash();
  dataDialog.showModal();
});
byId('export-markdown').addEventListener('click', () => downloadWorkspace('md'));
byId('export-json').addEventListener('click', () => downloadWorkspace('json'));

byId('collapse').addEventListener('click', () => {
  update(() => {
    const ids = branchIds(visibleNodes(scope().roots));
    setBranches(ids, !ids.some(isExpanded));
  });
  if (isMap()) byId('tree').scrollLeft = 0;
});

for (const layout of ['map', 'outline']) {
  byId('show-' + layout).addEventListener('click', () => {
    if (isMap() === (layout === 'map')) return;
    update(() => { workspace.layout = layout; });
  });
}

byId('all-projects').addEventListener('click', () => selectProject());
for (const button of statusButtons) {
  button.addEventListener('click', () => {
    statusFilter = button.dataset.status;
    refreshView();
  });
}

byId('top-add').addEventListener('click', () => openEditor('root'));
byId('draft-add').addEventListener('click', () => addDraft(-1));
editor.addEventListener('close', () => {
  if (drag?.draft) stopDrag();
});
draftList.addEventListener('input', () => {
  for (const input of draftList.querySelectorAll('input:invalid')) input.setCustomValidity('');
});
byId('search-trigger').addEventListener('click', openSearch);
const mobileMenu = byId('mobile-menu');
mobileMenu.addEventListener('click', () => setMenu(!byId('sidebar').classList.contains('open')));
mobileMenu.closest('main').addEventListener('click', (event) => {
  if (mobileMenu.getAttribute('aria-expanded') !== 'true' || !mobileMenu.getClientRects().length
      || mobileMenu.contains(event.target)) return;
  event.preventDefault();
  event.stopPropagation();
  setMenu(false);
  mobileMenu.focus({ preventScroll: true });
}, { capture: true });
searchInput.addEventListener('input', renderSearch);
titleInput.addEventListener('input', () => titleInput.setCustomValidity(''));
byId('next-details').addEventListener('click', async (event) => {
  const id = detailsTarget;
  const button = event.currentTarget;
  const saved = await toggleNext(id, button, 'details-error');
  if (saved && detailsDialog.open && detailsTarget === id) {
    renderDetailsNext(find(id).item);
    (button.hidden ? byId('details-title') : button).focus({ preventScroll: true });
  }
});
byId('add-details').addEventListener('click', () => {
  if (!canEdit()) return;
  detailsDialog.close();
  openEditor('child', detailsTarget);
});
byId('edit-details').addEventListener('click', () => {
  detailsDialog.close();
  openEditor('rename', detailsTarget);
});
byId('delete-details').addEventListener('click', () => {
  detailsDialog.close();
  openDelete(detailsTarget);
});
for (const button of document.querySelectorAll('.close-dialog')) {
  button.addEventListener('click', () => button.closest('dialog').close());
}
for (const dialog of [editor, deleteDialog]) {
  dialog.addEventListener('cancel', (event) => {
    if (dialog.querySelector('form').inert) event.preventDefault();
  });
}

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && drag) {
    stopDrag();
    event.preventDefault();
  }
  if (event.key === 'Escape' && byId('sidebar').classList.contains('open')) {
    setMenu(false);
    byId('mobile-menu').focus();
  }
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey
      || event.target.closest('input, textarea, [contenteditable]') || document.querySelector('dialog[open]')) return;
  if (event.key === '/') {
    event.preventDefault();
    openSearch();
  }
  if (event.key.toLowerCase() === 'n') {
    event.preventDefault();
    openEditor('root');
  }
});

window.addEventListener('storage', (event) => {
  if (account || (event.key !== storageKey && event.key !== null) || saveFailed) return;
  workspace = readWorkspace() ?? workspace;
  render();
  if (searchDialog.open) renderSearch();
});

function renderAccount() {
  const signedIn = Boolean(account);
  const locked = !authReady || (signedIn && !cloudReady);
  byId('open-account').classList.toggle('is-signed-in', signedIn);
  setText('account-label', signedIn ? 'signedIn' : 'signIn');
  byId('account-guest').hidden = signedIn;
  byId('account-member').hidden = !signedIn;
  byId('account-email').textContent = account?.email ?? '';
  byId('google-login').disabled = !cloud || !authReady || accountBusy;
  byId('google-switch').disabled = !cloud || !authReady || accountBusy || cloudWriting;
  byId('google-logout').disabled = accountBusy || cloudWriting;
  byId('import-panel').hidden = !signedIn || !importCandidate;
  byId('import-local').disabled = locked || accountBusy || cloudWriting || cloudLoading;
  if (importCandidate) byId('import-copy').textContent = t('importDescription', t('ideaCount', importCandidate.items.length));
  byId('workspace').inert = locked;
  byId('projects').inert = locked;
  byId('search-trigger').disabled = locked;
  byId('top-add').disabled = locked;
  byId('export-markdown').disabled = !canEdit();
  byId('export-json').disabled = !canEdit();
  renderUndo();
}

function showImportOption() {
  importCandidate = null;
  if (!account) return;
  try {
    const key = storageKey + '.import.' + account.id;
    const receipt = JSON.parse(localStorage.getItem(key));
    const items = readWorkspace(false)?.items;
    if (receipt?.complete || !items?.length || isSample(items)) return;
    importCandidate = { items, key, id: receipt?.id };
  } catch {
    setMessage('account-message', 'importReadFailed');
  }
}

async function refreshCloud() {
  if (!account || cloudLoading || cloudWriting) return false;
  const owner = account.id;
  const version = workspaceVersion;
  const initial = !cloudReady;
  cloudLoading = true;
  renderAccount();
  if (initial) syncNotice('cloudLoading');
  try {
    const data = await loadCloudWorkspace(cloud, owner);
    if (version !== workspaceVersion || (cloudReady && (drag || editor.open || deleteDialog.open || detailsDialog.open))) return false;
    Object.assign(workspace, data);
    cloudReady = true;
    setText('save-status', 'cloudConnected');
    syncNotice('');
    render();
    if (searchDialog.open) renderSearch();
    void refreshRecurringItems();
    return true;
  } catch {
    if (initial && version === workspaceVersion) {
      setText('save-status', 'cloudConnectionFailed');
      syncNotice('cloudLoadFailed', true);
    }
    return false;
  } finally {
    if (account?.id === owner) {
      cloudLoading = false;
      renderAccount();
    }
  }
}

function useAccount(user) {
  authReady = true;
  if (account?.id === user?.id) {
    account = user;
    renderAccount();
    return;
  }
  if (!account) localWorkspace = workspace;
  workspaceVersion++;
  account = user;
  cloudLoading = false;
  cloudReady = false;
  selectedProjectId = undefined;
  statusFilter = 'all';
  undoTarget = undefined;
  for (const dialog of [editor, detailsDialog, searchDialog, deleteDialog, dataDialog]) dialog.close();
  setMessage('account-message', '');
  syncNotice('');
  if (account) {
    workspace = { items: [], folded: [], trash: [] };
    try {
      const view = JSON.parse(localStorage.getItem(storageKey + '.view.' + account.id));
      if (Array.isArray(view?.folded)) Object.assign(workspace, view, { items: [] });
    } catch {
      // Start with the default view when preferences cannot be read.
    }
    setText('save-mode', 'cloudWorkspace');
    setText('save-status', 'cloudConnecting');
    showImportOption();
    if (importCandidate && !accountDialog.open) accountDialog.showModal();
    void refreshCloud();
  } else {
    workspace = saveFailed ? localWorkspace : readWorkspace() ?? localWorkspace;
    setText('save-mode', 'localWorkspace');
    setText('save-status', saveFailed ? 'localSaveFailed' : 'localSaved');
  }
  renderAccount();
  render();
  if (!account) void refreshRecurringItems();
}

let authMessage = '';

byId('open-account').addEventListener('click', () => {
  setMessage('account-message', authMessage);
  showImportOption();
  renderAccount();
  accountDialog.showModal();
});

async function signInWithGoogle() {
  if (!cloud || !authReady || accountBusy || cloudWriting) return;
  accountBusy = true;
  renderAccount();
  setMessage('account-message', 'googleRedirect');
  try {
    const next = new URL(location.href);
    next.search = '';
    next.hash = '';
    await cloudResult(cloud.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: next.href, queryParams: { prompt: 'select_account' } },
    }));
  } catch {
    accountBusy = false;
    setMessage('account-message', 'googleRedirectFailed');
    renderAccount();
  }
}

byId('google-login').addEventListener('click', signInWithGoogle);
byId('google-switch').addEventListener('click', signInWithGoogle);

window.addEventListener('pageshow', (event) => {
  if (!event.persisted || byId('account-message').dataset.i18n !== 'googleRedirect') return;
  accountBusy = false;
  setMessage('account-message', '');
  renderAccount();
});

byId('google-logout').addEventListener('click', async () => {
  accountBusy = true;
  renderAccount();
  try {
    await cloudResult(cloud.auth.signOut({ scope: 'local' }));
    useAccount(null);
    accountDialog.close();
  } catch {
    setMessage('account-message', 'signOutFailed');
  } finally {
    accountBusy = false;
    renderAccount();
  }
});

byId('import-local').addEventListener('click', async () => {
  if (!canEdit() || cloudLoading) return;
  showImportOption();
  if (!importCandidate) {
    renderAccount();
    return;
  }
  const { id = crypto.randomUUID(), items, key } = importCandidate;
  const owner = account.id;
  accountBusy = true;
  renderAccount();
  setMessage('account-message', 'importing');
  try {
    localStorage.setItem(key, JSON.stringify({ id }));
    const ids = new Map();
    const rows = [];
    for (const { item, ancestors } of walk(items)) {
      const id = crypto.randomUUID();
      ids.set(item.id, id);
      rows.push({
        id, parent_id: ids.get(ancestors.at(-1)?.id) ?? null, title: item.title,
        content: item.content ?? '', done: item.done, next_at: item.nextAt ?? null,
        deadline: item.deadline ?? null, repeat_days: item.repeatDays ?? [], repeat_last_on: item.repeatLastOn ?? null,
      });
    }
    await cloudResult(cloud.rpc('import_ideas', { owner, import_id: id, items: rows }));
    localStorage.setItem(key, JSON.stringify({ id, complete: true }));
    if (account?.id === owner) {
      showImportOption();
      const refreshed = await refreshCloud();
      if (account?.id === owner) {
        setMessage('account-message', refreshed ? 'imported' : 'importedReload');
        if (!refreshed) syncNotice('importedReload', true);
      }
    }
  } catch {
    if (account?.id === owner) {
      showImportOption();
      setMessage('account-message', 'importFailed');
    }
  } finally {
    accountBusy = false;
    renderAccount();
  }
});

byId('retry-sync').addEventListener('click', refreshCloud);
window.addEventListener('focus', () => {
  if (cloudReady && !drag && !document.querySelector('dialog[open]')) void refreshCloud();
  void refreshRecurringItems();
});
window.setInterval(() => void refreshRecurringItems(), 60_000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) void refreshRecurringItems();
});

async function startAuth() {
  if (!cloudConfig.url || !cloudConfig.publishableKey) {
    authReady = true;
    authMessage = 'googleNotConfigured';
    renderAccount();
    void refreshRecurringItems();
    return;
  }
  const query = new URLSearchParams(location.search);
  if (query.has('error') || new URLSearchParams(location.hash.slice(1)).has('error')) {
    authMessage = 'googleSignInFailed';
    history.replaceState(null, '', location.pathname);
  }
  renderAccount();
  try {
    cloud = await connectCloud(cloudConfig);
    cloud.auth.onAuthStateChange((event, session) => {
      // Supabase awaits auth listeners before releasing its session lock.
      setTimeout(() => {
        if (event === 'INITIAL_SESSION' && query.has('code') && !session) {
          authMessage = 'googleSignInFailed';
          history.replaceState(null, '', location.pathname);
          setMessage('account-message', authMessage);
          if (!accountDialog.open) accountDialog.showModal();
        }
        useAccount(session?.user);
      }, 0);
    });
  } catch {
    authReady = true;
    authMessage = 'authUnavailable';
    renderAccount();
    void refreshRecurringItems();
  }
}

byId('language-toggle').addEventListener('click', () => {
  language = language === 'en' ? 'zh-CN' : 'en';
  try {
    localStorage.setItem(languageKey, language);
  } catch {
    // The selected language still applies to the open page.
  }
  if (!account && isSample(workspace.items)) workspace.items = sampleIdeas(language);
  applyLanguage();
  render();
  renderAccount();
});

applyLanguage();
render();
void startAuth();
