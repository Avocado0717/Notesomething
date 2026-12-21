'use strict';

const storageKey = 'notesomething.workspace.v1';
const byId = (id) => document.getElementById(id);
const editor = byId('editor');
const titleInput = byId('item-title');
const contentInput = byId('item-content');
const detailsDialog = byId('details-dialog');
const searchDialog = byId('search-dialog');
const searchInput = byId('search-input');
const deleteDialog = byId('delete-dialog');
const accountDialog = byId('account-dialog');
const viewNames = { all: '全部点子', active: '待完成', done: '已完成' };
const statusButtons = document.querySelectorAll('[data-status]');
const colors = ['#427764', '#ad7659', '#77719d', '#527d8a'];
const icons = {
  sprout: '✿', search: '⌕', plus: '+', 'hard-drive': '▤', panel: '◫',
  menu: '☰', fold: '⊟', chart: '◔', keyboard: '⌨', close: '×',
  all: '▤', map: '⑂', active: '◷', done: '✓', right: '›', edit: '✎', remove: '×', account: '◎',
};

function idea(id, title, children = [], done = false, content = '') {
  return { id, title, children, done, content };
}

const sample = [
  idea('site', '做一个自己的点子网站', [
    idea('research', '看看有哪些大纲和待办工具', [], true),
    idea('features', '梳理首版功能', [
      idea('nesting', '支持在点子下继续添加子项', [], true),
      idea('completion', '勾选完成后划掉对应事项', [], true),
    ]),
    idea('publish', '把网站接到 notesomething.com', [], false, '把站点发布到静态托管，再绑定域名。上线后检查 HTTPS 是否可用。'),
  ], false, '做一个可以随时记点子的网站。每个点子都能拆成待办，在同一张导图上查看和推进。'),
  idea('trip', '计划一次周末短途旅行', [
    idea('destinations', '列出想去的地方', [], true),
    idea('route', '选一条当天能来回的路线'),
  ]),
  idea('books', '整理想读的书', [
    idea('reading', '把收藏夹里的书加入清单'),
  ]),
];

let selected = { type: 'all' };
let editTarget;
let detailsTarget;
let deleteTarget;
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
    if (saved === null) return withSample ? { items: structuredClone(sample), folded: [] } : null;
    const data = JSON.parse(saved);
    if (Array.isArray(data.items) && Array.isArray(data.folded)) return data;
  } catch {
    if (withSample) byId('save-status').textContent = '本地记录暂时无法读取';
  }
  return null;
}

let workspace = readWorkspace() ?? { items: [], folded: [] };
let localWorkspace = workspace;

function update(change) {
  if (account) {
    change();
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
  change();
  try {
    localStorage.setItem(storageKey, JSON.stringify(workspace));
    byId('save-status').textContent = '保存在当前浏览器';
    saveFailed = false;
  } catch {
    byId('save-status').textContent = '保存失败，请保持页面打开';
    saveFailed = true;
  }
  render();
}

function setMessage(id, message) {
  const node = byId(id);
  node.textContent = message;
  node.hidden = !message;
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
  if (owner) {
    cloudWriting = true;
    workspaceVersion++;
    byId('save-status').textContent = '正在保存…';
    syncNotice('');
    if (errorId) setMessage(errorId, '');
    renderAccount();
    try {
      await write(owner);
    } catch {
      if (account?.id === owner) {
        const message = '云端保存失败，请检查网络后重试。';
        byId('save-status').textContent = '保存失败';
        if (errorId) setMessage(errorId, message);
        else syncNotice(message);
      }
      return false;
    } finally {
      cloudWriting = false;
      renderAccount();
    }
    if (account?.id !== owner) return false;
    byId('save-status').textContent = '已同步到云端';
  }
  update(change);
  return true;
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
  button.addEventListener('click', onClick);
  return button;
}

function setMenu(open) {
  byId('sidebar').classList.toggle('open', open);
  byId('mobile-menu').setAttribute('aria-expanded', open);
  byId('mobile-menu').setAttribute('aria-label', open ? '关闭导航' : '打开导航');
}

function selectView(selection) {
  selected = selection;
  setMenu(false);
  render();
  byId('tree').scrollTo(0, 0);
}

function projectButton(item, color) {
  const button = element('button', undefined, 'nav-link');
  if (selected.type === 'project' && selected.id === item.id) {
    button.setAttribute('aria-current', 'page');
  }
  const icon = element('span', undefined, 'project-dot');
  icon.setAttribute('aria-hidden', 'true');
  icon.style.setProperty('--dot', color);
  button.append(icon, element('span', item.title, 'name'));
  button.addEventListener('click', () => {
    selectView({ type: 'project', id: item.id });
    byId('outline-title').focus({ preventScroll: true });
  });
  return button;
}

function activeProjects() {
  return workspace.items.filter((item) => !item.done);
}

function scope() {
  if (selected.type === 'active') return activeProjects();
  const project = workspace.items.find(({ id }) => id === selected.id);
  if (selected.type === 'project' && !project) selected = { type: 'all' };
  return project ? [project] : workspace.items;
}

function visibleNodes(items) {
  const nodes = [];
  for (const item of items) {
    const children = visibleNodes(item.children);
    const matches = selected.type === 'active' ? !item.done : selected.type === 'done' ? item.done : true;
    if (matches || children.length) nodes.push({ item, children, matches });
  }
  return nodes;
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
  if (map) container.style.setProperty('--branch-color', color);
  const row = element('div', undefined, 'row');
  row.classList.toggle('root', depth === 0);
  row.classList.toggle('context', !matches);
  row.id = 'item-' + item.id;
  row.tabIndex = -1;
  const expanded = isExpanded(item.id);

  if (children.length) {
    const disclosureWord = expanded ? '折叠：' : '展开：';
    const disclosure = iconButton('right', disclosureWord + item.title, () => toggleBranch(item.id));
    disclosure.classList.add('disclosure');
    disclosure.id = 'disclosure-' + item.id;
    disclosure.setAttribute('aria-expanded', expanded);
    disclosure.setAttribute('aria-controls', 'children-' + item.id);
    if (map) {
      disclosure.title = disclosureWord + children.length + ' 个子项';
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
    const saved = await saveItems(() => {
      const current = find(item.id);
      if (current) current.item.done = done;
    }, (owner) => patchCloudItem(owner, item.id, { done }));
    if (!saved) {
      check.checked = !done;
      check.disabled = false;
    }
    if (check.isConnected || saved) (byId(check.id) ?? byId('outline-title')).focus({ preventScroll: true });
  });
  const label = element('button', item.title, 'item-label');
  label.type = 'button';
  label.title = item.title;
  label.setAttribute('aria-haspopup', 'dialog');
  label.addEventListener('click', () => openDetails(item.id));
  const actions = element('div', undefined, 'row-actions');
  actions.append(iconButton('plus', '添加子项：' + item.title, () => openEditor('child', item.id)));
  if (!map) {
    actions.append(
      iconButton('edit', '编辑：' + item.title, () => openEditor('rename', item.id)),
      iconButton('remove', '删除：' + item.title, () => openDelete(item.id))
    );
  }
  row.append(check, label, actions);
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
  canvas.width = bounds.width;
  canvas.height = bounds.height;
  const pen = canvas.getContext('2d');
  pen.lineWidth = 1.6;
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
  const current = scope();
  const all = [...walk(workspace.items)];
  const completed = all.filter(({ item }) => item.done).length;
  const active = [...walk(activeProjects())].filter(({ item }) => !item.done).length;
  const counts = { all: workspace.items.length, active, done: completed };
  const title = selected.type === 'project' ? current[0].title : viewNames[selected.type];
  const entries = selected.type === 'project' ? [...walk(current)] : all;
  const done = entries.filter(({ item }) => item.done).length;
  const nodes = visibleNodes(current);
  const map = isMap();
  byId('workspace').dataset.layout = map ? 'map' : 'outline';
  byId('show-map').setAttribute('aria-pressed', map);
  byId('show-outline').setAttribute('aria-pressed', !map);

  for (const button of statusButtons) {
    const type = button.dataset.status;
    button.setAttribute('aria-pressed', type === selected.type);
    button.querySelector('.status-count').textContent = counts[type];
  }
  byId('projects').replaceChildren(...workspace.items.map((item, index) =>
    projectButton(item, colors[index % colors.length])
  ));
  byId('breadcrumb').textContent = title;
  byId('outline-title').textContent = title;
  const summaryCount = selected.type in counts && selected.type !== 'all' ? counts[selected.type] : entries.length;
  byId('outline-description').textContent =
    (selected.type === 'all' ? counts.all + ' 个点子 · ' : '') + summaryCount + ' 个事项';

  const tree = byId('tree');
  connectorObserver?.disconnect();
  tree.tabIndex = map ? 0 : -1;
  if (map) {
    tree.setAttribute('role', 'region');
    tree.setAttribute('aria-label', '点子导图');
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
      if (selected.type !== 'project') {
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
    const empty = { all: '还没有点子，先记下你想做的事。', active: '没有待完成的事项。', done: '还没有完成的事项。' };
    tree.replaceChildren(element('p', empty[selected.type], 'empty'));
  }
  const branches = branchIds(nodes);
  byId('collapse').hidden = !branches.length;
  byId('collapse-label').textContent =
    branches.some(isExpanded) ? '全部折叠' : '全部展开';
  byId('bottom-add').hidden = selected.type === 'done';
  byId('bottom-add-label').textContent = selected.type === 'project' ? '添加子项' : '添加一个点子';
  const ratio = entries.length ? done / entries.length : 0;
  byId('progress').value = ratio;
  byId('map-meter').value = ratio;
  byId('progress-number').textContent = Math.round(ratio * 100) + '%';
  byId('progress-description').textContent = done + ' / ' + entries.length + ' 个事项已完成';
  byId('map-progress').textContent = done + ' / ' + entries.length + ' 已完成';
  decorateIcons();
}

function openDetails(id) {
  const entry = find(id);
  if (!entry) return;
  detailsTarget = id;
  const content = entry.item.content ?? '';
  byId('details-title').textContent = entry.item.title;
  const body = byId('details-content');
  body.textContent = content || '还没有内容。';
  body.classList.toggle('missing-content', !content);
  detailsDialog.showModal();
}

function openEditor(mode, id) {
  if (!canEdit()) return;
  const entry = id ? find(id) : undefined;
  if (id && !entry) return;
  const titles = { root: '新建点子', child: '添加子项', rename: '编辑事项' };
  editTarget = { mode, id };
  setMessage('editor-error', '');
  byId('editor-title').textContent = titles[mode];
  byId('editor-context').textContent = mode === 'child' ? '添加到「' + entry.item.title + '」' : '';
  byId('editor-context').hidden = mode !== 'child';
  titleInput.value = mode === 'rename' ? entry.item.title : '';
  contentInput.value = mode === 'rename' ? entry.item.content ?? '' : '';
  titleInput.setCustomValidity('');
  setMenu(false);
  editor.showModal();
  titleInput.select();
}

function openDelete(id) {
  if (!canEdit()) return;
  const entry = find(id);
  if (!entry) return;
  deleteTarget = id;
  setMessage('delete-error', '');
  const count = [...walk(entry.item.children)].length;
  byId('delete-description').textContent = '删除「' + entry.item.title + '」'
    + (count ? '及其 ' + count + ' 个子项？' : '？');
  deleteDialog.returnValue = 'cancel';
  deleteDialog.showModal();
}

function focusItem(id) {
  const row = byId('item-' + id);
  row?.focus({ preventScroll: true });
  row?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function renderSearch() {
  const query = searchInput.value.trim().toLocaleLowerCase();
  const results = byId('search-results');
  results.replaceChildren();
  if (!query) return;
  for (const { item, ancestors } of walk(workspace.items)) {
    if (!item.title.toLocaleLowerCase().includes(query)) continue;
    const button = element('button', item.title, 'search-result');
    button.append(element('small', ['全部点子', ...ancestors.map((parent) => parent.title)].join(' / ')));
    button.addEventListener('click', () => {
      selected = { type: 'project', id: (ancestors[0] ?? item).id };
      searchDialog.close();
      update(() => setBranches(ancestors.map(({ id }) => id), true));
      focusItem(item.id);
    });
    results.append(button);
  }
  if (!results.children.length) results.append(element('p', '没有匹配的事项。', 'empty'));
}

function openSearch() {
  if (!authReady || (account && !cloudReady)) return;
  setMenu(false);
  searchInput.value = '';
  renderSearch();
  searchDialog.showModal();
}

async function patchCloudItem(owner, id, patch) {
  const row = await cloudResult(cloud.from('ideas').update(patch).eq('user_id', owner).eq('id', id).select('id').maybeSingle());
  if (!row) throw new Error('事项已从云端移除');
}

byId('editor-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!canEdit()) return;
  const title = titleInput.value.trim();
  if (!title) {
    titleInput.setCustomValidity('请输入标题。');
    titleInput.reportValidity();
    return;
  }
  const { mode, id } = editTarget;
  const content = contentInput.value.trim();
  const targetId = mode === 'rename' ? id : (editTarget.newId ??= crypto.randomUUID?.() ?? Date.now() + '-' + Math.random().toString(36).slice(2));
  const form = event.currentTarget;
  form.inert = Boolean(account);
  const saved = await saveItems(() => {
    if (mode === 'root') {
      workspace.items.push(idea(targetId, title, [], false, content));
      selected = { type: 'all' };
      return;
    }
    const entry = find(id);
    if (!entry) return;
    if (mode === 'rename') {
      entry.item.title = title;
      entry.item.content = content;
      return;
    }
    entry.item.children.push(idea(targetId, title, [], false, content));
    setBranches([...entry.ancestors.map((parent) => parent.id), id], true);
    if (selected.type === 'done') selected = { type: 'project', id: (entry.ancestors[0] ?? entry.item).id };
  }, async (owner) => {
    if (mode === 'rename') return patchCloudItem(owner, id, { title, content });
    const row = { user_id: owner, id: targetId, parent_id: id ?? null, title, content, done: false };
    const created = await cloudResult(cloud.from('ideas')
      .upsert(row, { onConflict: 'user_id,id', ignoreDuplicates: true }).select('id').maybeSingle());
    if (!created) await patchCloudItem(owner, targetId, { title, content });
  }, 'editor-error');
  form.inert = false;
  if (!saved) {
    byId('submit-editor').focus();
    return;
  }
  editor.close();
  focusItem(targetId);
});

deleteDialog.querySelector('form').addEventListener('submit', async (event) => {
  if (event.submitter?.value !== 'delete') return;
  event.preventDefault();
  if (!canEdit()) return;
  const form = event.currentTarget;
  const id = deleteTarget;
  form.inert = Boolean(account);
  const saved = await saveItems(() => {
    const entry = find(id);
    if (!entry) return;
    const parent = entry.ancestors.at(-1);
    const siblings = parent ? parent.children : workspace.items;
    siblings.splice(siblings.indexOf(entry.item), 1);
    const removed = new Set([id, ...[...walk(entry.item.children)].map(({ item }) => item.id)]);
    workspace.folded = workspace.folded.filter((id) => !removed.has(id));
    workspace.mapExpanded = (workspace.mapExpanded ?? []).filter((id) => !removed.has(id));
  }, (owner) => cloudResult(cloud.from('ideas').delete().eq('user_id', owner).eq('id', id)), 'delete-error');
  form.inert = false;
  if (!saved) {
    event.submitter.focus();
    return;
  }
  deleteDialog.close();
  byId('outline-title').focus({ preventScroll: true });
});

byId('collapse').addEventListener('click', () => {
  update(() => {
    const ids = branchIds(visibleNodes(scope()));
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

for (const button of statusButtons) {
  button.addEventListener('click', () => selectView({ type: button.dataset.status }));
}

for (const id of ['top-add', 'sidebar-add']) byId(id).addEventListener('click', () => openEditor('root'));
byId('bottom-add').addEventListener('click', () => selected.type === 'project'
  ? openEditor('child', selected.id) : openEditor('root'));
byId('search-trigger').addEventListener('click', openSearch);
byId('mobile-menu').addEventListener('click', () => setMenu(!byId('sidebar').classList.contains('open')));
searchInput.addEventListener('input', renderSearch);
titleInput.addEventListener('input', () => titleInput.setCustomValidity(''));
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
  byId('account-label').textContent = signedIn ? '账号' : '登录';
  byId('account-guest').hidden = signedIn;
  byId('account-member').hidden = !signedIn;
  byId('account-email').textContent = account?.email ?? '';
  byId('google-login').disabled = !cloud || !authReady || accountBusy;
  byId('google-logout').disabled = accountBusy || cloudWriting;
  byId('import-panel').hidden = !signedIn || !importCandidate;
  byId('import-local').disabled = locked || accountBusy || cloudWriting || cloudLoading;
  byId('workspace').inert = locked;
  byId('projects').inert = locked;
  for (const id of ['search-trigger', 'top-add', 'sidebar-add']) byId(id).disabled = locked;
}

function showImportOption() {
  importCandidate = null;
  if (!account) return;
  try {
    const key = storageKey + '.import.' + account.id;
    const receipt = JSON.parse(localStorage.getItem(key));
    const items = readWorkspace(false)?.items;
    if (receipt?.complete || !items?.length || JSON.stringify(items) === JSON.stringify(sample)) return;
    importCandidate = { items, key, id: receipt?.id };
    byId('import-copy').textContent = `把当前浏览器里的 ${items.length} 个点子及其子项复制到此账号。`;
  } catch {
    setMessage('account-message', '暂时无法读取本地记录。');
  }
}

async function refreshCloud() {
  if (!account || cloudLoading || cloudWriting) return false;
  const owner = account.id;
  const version = workspaceVersion;
  const initial = !cloudReady;
  cloudLoading = true;
  renderAccount();
  if (initial) syncNotice('正在加载云端工作区…');
  try {
    const items = await loadCloudItems(cloud, owner);
    if (version !== workspaceVersion || (cloudReady && (editor.open || deleteDialog.open || detailsDialog.open))) return false;
    workspace.items = items;
    cloudReady = true;
    byId('save-status').textContent = '已连接云端';
    syncNotice('');
    render();
    if (searchDialog.open) renderSearch();
    return true;
  } catch {
    if (initial && version === workspaceVersion) {
      byId('save-status').textContent = '连接失败';
      syncNotice('暂时无法加载云端点子，请检查网络后重试。', true);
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
  selected = { type: 'all' };
  for (const dialog of [editor, detailsDialog, searchDialog, deleteDialog]) dialog.close();
  setMessage('account-message', '');
  syncNotice('');
  if (account) {
    workspace = { items: [], folded: [] };
    try {
      const view = JSON.parse(localStorage.getItem(storageKey + '.view.' + account.id));
      if (Array.isArray(view?.folded)) Object.assign(workspace, view, { items: [] });
    } catch {
      // Start with the default view when preferences cannot be read.
    }
    byId('save-mode').textContent = '云端工作区';
    byId('save-status').textContent = '正在连接…';
    showImportOption();
    if (importCandidate && !accountDialog.open) accountDialog.showModal();
    void refreshCloud();
  } else {
    workspace = saveFailed ? localWorkspace : readWorkspace() ?? localWorkspace;
    byId('save-mode').textContent = '本地工作区';
    byId('save-status').textContent = saveFailed ? '保存失败，请保持页面打开' : '保存在当前浏览器';
  }
  renderAccount();
  render();
}

let authMessage = '';

byId('open-account').addEventListener('click', () => {
  setMessage('account-message', authMessage);
  showImportOption();
  renderAccount();
  accountDialog.showModal();
});

byId('google-login').addEventListener('click', async () => {
  accountBusy = true;
  renderAccount();
  setMessage('account-message', '正在前往 Google…');
  try {
    const next = new URL(location.href);
    next.search = '';
    next.hash = '';
    await cloudResult(cloud.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: next.href } }));
  } catch {
    accountBusy = false;
    setMessage('account-message', '暂时无法打开 Google 登录，请稍后重试。');
    renderAccount();
  }
});

byId('google-logout').addEventListener('click', async () => {
  accountBusy = true;
  renderAccount();
  try {
    await cloudResult(cloud.auth.signOut({ scope: 'local' }));
    useAccount(null);
    accountDialog.close();
  } catch {
    setMessage('account-message', '退出登录失败，请稍后重试。');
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
  setMessage('account-message', '正在导入…');
  try {
    localStorage.setItem(key, JSON.stringify({ id }));
    const ids = new Map();
    const rows = [];
    for (const { item, ancestors } of walk(items)) {
      const id = crypto.randomUUID();
      ids.set(item.id, id);
      rows.push({ id, parent_id: ids.get(ancestors.at(-1)?.id) ?? null, title: item.title, content: item.content ?? '', done: item.done });
    }
    await cloudResult(cloud.rpc('import_ideas', { owner, import_id: id, items: rows }));
    localStorage.setItem(key, JSON.stringify({ id, complete: true }));
    if (account?.id === owner) {
      showImportOption();
      const refreshed = await refreshCloud();
      if (account?.id === owner) {
        setMessage('account-message', refreshed ? '已导入到云端工作区。' : '已导入，请重新加载工作区查看。');
        if (!refreshed) syncNotice('导入已完成，重新加载即可查看。', true);
      }
    }
  } catch {
    if (account?.id === owner) {
      showImportOption();
      setMessage('account-message', '导入暂未完成，请检查网络和浏览器存储后重试。');
    }
  } finally {
    accountBusy = false;
    renderAccount();
  }
});

byId('retry-sync').addEventListener('click', refreshCloud);
window.addEventListener('focus', () => {
  if (cloudReady && !document.querySelector('dialog[open]')) void refreshCloud();
});

async function startAuth() {
  if (!cloudConfig.url || !cloudConfig.publishableKey) {
    authReady = true;
    authMessage = 'Google 登录尚未配置。';
    renderAccount();
    return;
  }
  const query = new URLSearchParams(location.search);
  if (query.has('error') || new URLSearchParams(location.hash.slice(1)).has('error')) {
    authMessage = 'Google 登录未完成，请重试。';
    history.replaceState(null, '', location.pathname);
  }
  renderAccount();
  try {
    cloud = await connectCloud(cloudConfig);
    cloud.auth.onAuthStateChange((event, session) => {
      // Supabase awaits auth listeners before releasing its session lock.
      setTimeout(() => {
        if (event === 'INITIAL_SESSION' && query.has('code') && !session) {
          authMessage = 'Google 登录未完成，请重试。';
          history.replaceState(null, '', location.pathname);
          setMessage('account-message', authMessage);
          if (!accountDialog.open) accountDialog.showModal();
        }
        useAccount(session?.user);
      }, 0);
    });
  } catch {
    authReady = true;
    authMessage = '登录服务暂时无法连接，请刷新页面重试。';
    renderAccount();
  }
}

render();
void startAuth();
