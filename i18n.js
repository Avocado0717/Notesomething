'use strict';

const languageKey = 'notesomething.language';

const messages = {
  pageTitle: ['NoteSomething · 待办工作台', 'NoteSomething · My ideas'],
  pageDescription: ['用图谱整理待办，把想做的事拆成几步，做完就勾掉。', 'Jot down ideas, turn them into tasks, and check them off in a mind map.'],
  workspace: ['工作台', 'Workspace'],
  myIdeas: ['我的待办', 'My ideas'],
  allTasks: ['全部待办', 'All tasks'],
  allIdeas: ['全部', 'All ideas'],
  allFilter: ['全部', 'All'],
  toDo: ['待完成', 'To do'],
  completed: ['已完成', 'Done'],
  nextUp: ['接下来做', 'Up next'],
  nextHint: ['点待办旁的书签，把想先做的事放到这里。', 'Tap the bookmark beside a task to bring it up here.'],
  showAllNext: ['查看全部', 'Show all'],
  showLessNext: ['收起', 'Show less'],
  addNext: ['加入「接下来做」', 'Add to Up next'],
  removeNext: ['移出「接下来做」', 'Remove from Up next'],
  markNext: ['将「{0}」标记为接下来做', 'Mark “{0}” as up next'],
  completeNamedItem: ['完成「{0}」', 'Complete “{0}”'],
  workspaceData: ['数据', 'Data'],
  exportData: ['导出待办', 'Export tasks'],
  exportHint: ['Markdown 方便阅读。JSON 另含时间记录和回收站内容。', 'Markdown is easy to read. JSON also includes timestamps and items in the trash.'],
  backupJson: ['JSON 备份', 'JSON backup'],
  trash: ['回收站', 'Trash'],
  trashEmpty: ['回收站是空的。', 'The trash is empty.'],
  trashParentFirst: ['请先恢复上一级待办。', 'Restore the parent task first.'],
  restore: ['恢复', 'Restore'],
  restoreNamedItem: ['恢复「{0}」', 'Restore “{0}”'],
  restored: ['已恢复待办。', 'Task restored.'],
  sentToTrash: ['已移到回收站。', 'Moved to trash.'],
  undo: ['撤销', 'Undo'],
  newIdea: ['新建待办', 'New idea'],
  addSubtask: ['添加子项', 'Add subtask'],
  editItem: ['编辑事项', 'Edit item'],
  deleteItem: ['删除事项', 'Delete item'],
  search: ['搜索待办', 'Search ideas and tasks'],
  searchShortcut: ['搜索待办', 'Search ideas'],
  openNavigation: ['打开导航', 'Open navigation'],
  closeNavigation: ['关闭导航', 'Close navigation'],
  viewMode: ['显示方式', 'View mode'],
  completionStatus: ['完成状态', 'Filter by status'],
  mindMap: ['图谱', 'Idea map'],
  outline: ['大纲', 'Outline'],
  expandAll: ['全部展开', 'Expand all'],
  collapseAll: ['全部折叠', 'Collapse all'],
  expandBranch: ['展开：{0}', 'Expand: {0}'],
  collapseBranch: ['折叠：{0}', 'Collapse: {0}'],
  addSubtaskTo: ['添加子项：{0}', 'Add subtask to “{0}”'],
  editNamedItem: ['编辑：{0}', 'Edit: {0}'],
  deleteNamedItem: ['删除：{0}', 'Delete: {0}'],
  ideaCount: [count => `${count} 条待办`, count => `${count} ${count === 1 ? 'idea' : 'ideas'}`],
  itemCount: [count => `${count} 个事项`, count => `${count} ${count === 1 ? 'item' : 'items'}`],
  subtaskCount: [count => `${count} 个子项`, count => `${count} ${count === 1 ? 'subtask' : 'subtasks'}`],
  emptyAll: ['还没有待办。先写一件想做的事。', 'No ideas yet. Add your first one.'],
  emptyActive: ['眼下没有待办。', 'You’re all caught up.'],
  emptyDone: ['做完的事项会留在这里。', 'Nothing marked done yet.'],
  canvasHint: ['点标题看详情，点数字展开分支，做完就勾掉。', 'Click a title for details or a number to expand a branch.'],
  mapProgress: ['图谱完成进度', 'Idea map progress'],
  workspaceOverview: ['工作区概览', 'Workspace overview'],
  progress: ['完成进度', 'Progress'],
  completionRatio: ['已完成事项比例', 'Percent complete'],
  completedItems: ['已完成 {0} / {1} 项', '{0} of {1} done'],
  completedShort: ['已完成 {0} / {1}', '{0}/{1} done'],
  shortcuts: ['快捷键', 'Keyboard shortcuts'],
  heroLabel: ['待办工作台', 'My workspace'],
  heroTitle: ['想做的事，随手记下', 'Turn ideas into action'],
  heroPunctuation: ['。', '.'],
  heroDescription: ['把想做的事拆成几步，做完一步，就勾掉一步。', 'Jot down an idea, then break it into steps you can check off.'],
  title: ['标题', 'Title'],
  titlePlaceholder: ['写下想做的事', 'What do you want to do?'],
  titleRequired: ['请输入标题。', 'Enter a title.'],
  content: ['内容', 'Details'],
  contentPlaceholder: ['记下细节或下一步（选填）', 'Add a note (optional)'],
  deadline: ['DDL（选填）', 'Deadline (optional)'],
  deadlineShort: ['DDL', 'Deadline'],
  createdAt: ['创建于 {0}', 'Created {0}'],
  creationTimeUnknown: ['创建时间未知', 'Creation time unknown'],
  deadlineNext: ['DDL 待完成', 'Deadline task'],
  scheduleSettings: ['设置日期或循环', 'Set deadline or recurrence'],
  hideScheduleSettings: ['收起日期和循环设置', 'Hide date and recurrence settings'],
  repeatWeekly: ['每周循环（选填）', 'Repeat weekly (optional)'],
  weekdayNames: [
    ['日', '一', '二', '三', '四', '五', '六'],
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ],
  repeatDayLabel: ['每周{0}自动重置为未完成并加入接下来做', 'Reset to incomplete and add to Up next every {0}'],
  noContent: ['还没写详情。', 'No notes yet.'],
  childContext: ['添加到「{0}」', 'Add to “{0}”'],
  draftHint: ['每行一条，可粘贴多行。拖动左侧手柄调整顺序或层级。', 'One task per row. Paste a list or drag the handles to move rows and create subtasks.'],
  addRow: ['加一行', 'Add a row'],
  indent: ['缩进', 'Indent'],
  outdent: ['减少缩进', 'Outdent'],
  removeDraft: ['删除这一行及其子项', 'Remove this row and its subtasks'],
  draftTitle: ['第 {0} 行，层级 {1}', 'Row {0}, level {1}'],
  draftTitleTooLong: ['标题最多 180 个字符。', 'Titles can be up to 180 characters.'],
  draftParentRequired: ['请先填写这一组子项的上一级标题。', 'Enter a title for the parent task.'],
  parentRemoved: ['上一级待办已删除。请复制草稿后重新选择添加位置。', 'The parent task was deleted. Copy your draft before choosing where to add it.'],
  moveItem: ['移动「{0}」。拖动或使用方向键。', 'Move “{0}” by dragging or using the arrow keys.'],
  moveDraft: ['移动第 {0} 行。拖动或使用方向键。', 'Move row {0} by dragging or using the arrow keys.'],
  moveToRoot: ['拖到这里移到最外层', 'Drop here to move to the top level'],
  moveSaved: ['已移动「{0}」', 'Moved “{0}”'],
  confirmDelete: ['将「{0}」移到回收站？', 'Move “{0}” to the trash?'],
  confirmDeleteBranch: ['将「{0}」及其 {1}移到回收站？', 'Move “{0}” and its {1} to the trash?'],
  keywords: ['按标题搜索', 'Search by title'],
  searchPlaceholder: ['输入标题关键词', 'Search by title…'],
  noResults: ['没找到匹配的事项，换个词试试。', 'No results found.'],
  close: ['关闭', 'Close'],
  cancel: ['取消', 'Cancel'],
  save: ['保存', 'Save'],
  delete: ['删除', 'Delete'],
  retry: ['重新加载', 'Reload'],
  localWorkspace: ['本地工作区', 'Local workspace'],
  localSaved: ['保存在当前浏览器', 'Saved in this browser'],
  localReadFailed: ['本地记录暂时无法读取', 'Couldn’t load ideas from this browser'],
  localSaveFailed: ['保存失败，请保持页面打开', 'Couldn’t save. Keep this page open.'],
  saving: ['正在保存…', 'Saving…'],
  saveFailed: ['保存失败', 'Couldn’t save'],
  cloudSaveFailed: ['云端保存失败，请检查网络后重试。', 'Couldn’t save your changes. Check your connection and try again.'],
  cloudSchemaOutdated: ['云端数据库尚未更新，暂时无法保存这项修改。', 'The cloud database needs an update before this change can be saved.'],
  cloudWorkspace: ['云端工作区', 'Cloud workspace'],
  cloudSynced: ['已同步到云端', 'All changes synced'],
  cloudConnecting: ['正在连接…', 'Connecting…'],
  cloudConnected: ['已连接云端', 'Connected'],
  cloudLoading: ['正在加载云端工作区…', 'Loading your ideas…'],
  cloudConnectionFailed: ['连接失败', 'Couldn’t connect'],
  cloudLoadFailed: ['暂时无法加载云端记录，请检查网络后重试。', 'Couldn’t load your ideas. Check your connection and try again.'],
  signedIn: ['已登录', 'Signed in'],
  accountTitle: ['我的账号', 'Your account'],
  accountDescription: ['用 Google 登录，换台设备也能接着写、接着做。', 'Sign in with Google to keep your ideas in sync across devices.'],
  signIn: ['登录', 'Sign in'],
  googleSignIn: ['使用 Google 登录', 'Sign in with Google'],
  googleRedirect: ['正在前往 Google…', 'Opening Google sign-in…'],
  googleRedirectFailed: ['暂时无法打开 Google 登录，请稍后重试。', 'Couldn’t open Google sign-in. Try again in a moment.'],
  googleNotConfigured: ['Google 登录尚未配置。', 'Google sign-in isn’t set up here.'],
  googleSignInFailed: ['Google 登录未完成，请重试。', 'Google sign-in didn’t finish. Try signing in again.'],
  authUnavailable: ['登录服务暂时无法连接，请刷新页面重试。', 'Sign-in is temporarily unavailable. Refresh the page and try again.'],
  signOut: ['退出登录', 'Sign out'],
  switchAccount: ['切换账号', 'Switch account'],
  signOutFailed: ['退出登录失败，请稍后重试。', 'Couldn’t sign you out. Try again in a moment.'],
  importLocal: ['导入本地待办', 'Import from this browser'],
  importDescription: ['把这个浏览器里的 {0} 连同子项一起复制到你的账号。', 'Copy {0} from this browser to your account, along with any subtasks.'],
  importReadFailed: ['暂时无法读取本地记录。', 'Couldn’t load ideas from this browser.'],
  importing: ['正在导入…', 'Importing…'],
  imported: ['已导入到云端工作区。', 'Your ideas are now in your cloud workspace.'],
  importedReload: ['已导入，请重新加载工作区查看。', 'Your ideas were imported. Reload to see them.'],
  importFailed: ['导入暂未完成，请检查网络和浏览器存储后重试。', 'Couldn’t import your ideas. Check your connection and make sure browser storage is enabled, then try again.'],
  sampleSite: ['做个网站，随手记下想法', 'Build my own idea tracker'],
  sampleSiteContent: ['闪过的想法先记下来，再拆成能做的小事。在一张导图里看清进度，也知道下一步做什么。', 'Make a site where I can jot down ideas, break them into tasks, and keep track of everything in one mind map.'],
  sampleResearch: ['看看有哪些大纲和待办工具', 'Try a few outliners and to-do apps'],
  sampleFeatures: ['梳理首版功能', 'Plan the first release'],
  sampleNesting: ['给想法添加子项', 'Support nested tasks'],
  sampleCompletion: ['勾选完成后划掉对应事项', 'Cross out completed tasks'],
  samplePublish: ['把网站接到 notesomething.com', 'Launch at notesomething.com'],
  samplePublishContent: ['先发布网站，再绑定域名。上线后确认网站能用 HTTPS 打开。', 'Publish the site, point the domain to it, and make sure it loads over HTTPS.'],
  sampleTrip: ['计划周末去走走', 'Plan a weekend trip'],
  sampleDestinations: ['列出想去的地方', 'List places to visit'],
  sampleRoute: ['选一条当天能来回的路线', 'Find a route I can do in a day'],
  sampleBooks: ['列一份想读的书单', 'Organize my reading list'],
  sampleReading: ['把收藏夹里的书加入清单', 'Add the books I’ve bookmarked'],
};

let language = 'zh-CN';
try {
  if (localStorage.getItem(languageKey) === 'en') language = 'en';
} catch {
  // Keep the default when browser storage is unavailable.
}

function translate(locale, key, ...values) {
  const message = messages[key][locale === 'en' ? 1 : 0];
  if (typeof message === 'function') return message(...values);
  return message.replace(/\{(\d+)\}/g, (_, index) => values[index]);
}

function t(key, ...values) {
  return translate(language, key, ...values);
}

function applyLanguage() {
  document.documentElement.lang = language;
  document.title = t('pageTitle');
  document.querySelector('meta[name="description"]').content = t('pageDescription');
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of document.querySelectorAll('[data-i18n-label]')) node.setAttribute('aria-label', t(node.dataset.i18nLabel));
  for (const node of document.querySelectorAll('[data-i18n-placeholder]')) node.placeholder = t(node.dataset.i18nPlaceholder);
  document.getElementById('top-add').title = t('newIdea');
  document.dispatchEvent(new Event('languagechange'));

  const button = document.getElementById('language-toggle');
  const english = language === 'en';
  button.lang = english ? 'zh-CN' : 'en';
  button.textContent = english ? '中文' : 'EN';
  button.title = english ? '切换到中文' : 'Switch to English';
  button.setAttribute('aria-label', button.title);
}
