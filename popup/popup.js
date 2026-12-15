import {
  addClip,
  clearReadClips,
  getClips,
  getSettings,
  removeClip,
  setClipRead,
  toggleClipRead
} from '../utils/storage.js';

const saveTabBtn = document.getElementById('saveTabBtn');
const noticeBox = document.getElementById('noticeBox');
const searchInput = document.getElementById('searchInput');
const filterGroup = document.getElementById('filterGroup');
const clipsList = document.getElementById('clipsList');
const statsLabel = document.getElementById('statsLabel');
const clearReadBtn = document.getElementById('clearReadBtn');
const exportJsonBtn = document.getElementById('exportJsonBtn');
const openOptionsBtn = document.getElementById('openOptionsBtn');

let currentFilter = 'all';
let searchQuery = '';
let cachedClips = [];
let cachedSettings = null;
let noticeTimer = null;

function showNotice(message, variant = 'info') {
  noticeBox.textContent = message;
  noticeBox.className = `notice notice--${variant}`;

  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => {
    noticeBox.className = 'notice hidden';
    noticeBox.textContent = '';
  }, 2500);
}

function isRestrictedUrl(url = '') {
  return (
    url.startsWith('chrome://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('moz-extension://')
  );
}

function getHostname(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function formatDate(isoString) {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function getFilteredClips() {
  const q = searchQuery.trim().toLowerCase();

  return cachedClips.filter((clip) => {
    if (currentFilter === 'unread' && clip.read) return false;
    if (currentFilter === 'quotes' && clip.type !== 'quote') return false;

    if (!q) return true;
    const haystack = `${clip.text || ''} ${clip.title || ''} ${clip.url || ''}`.toLowerCase();
    return haystack.includes(q);
  });
}

function createClipElement(clip) {
  const article = document.createElement('article');
  article.className = `clip-card${clip.read ? ' is-read' : ''}`;
  article.dataset.id = clip.id;

  const meta = document.createElement('div');
  meta.className = 'clip-card__meta';

  const badge = document.createElement('span');
  badge.className = `badge ${clip.type === 'quote' ? 'badge--quote' : 'badge--page'}`;
  badge.textContent = clip.type === 'quote' ? 'Цитата' : 'Страница';

  const dateSpan = document.createElement('span');
  dateSpan.textContent = formatDate(clip.createdAt);

  meta.append(badge, dateSpan);

  const content = document.createElement('p');
  content.className = 'clip-card__content';
  content.textContent = clip.type === 'quote' ? clip.text : clip.title;

  const link = document.createElement('a');
  link.className = 'clip-card__link';
  link.href = clip.url;
  link.dataset.action = 'open';
  link.textContent = `${getHostname(clip.url)} — ${clip.title}`;
  link.title = clip.url;

  const actions = document.createElement('div');
  actions.className = 'clip-card__actions';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = 'action-btn';
  toggleBtn.dataset.action = 'toggle-read';
  toggleBtn.textContent = clip.read ? 'Не прочитано' : 'Прочитано';

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'action-btn';
  copyBtn.dataset.action = 'copy';
  copyBtn.textContent = 'Копировать';

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'action-btn action-btn--danger';
  deleteBtn.dataset.action = 'delete';
  deleteBtn.textContent = 'Удалить';

  actions.append(toggleBtn, copyBtn, deleteBtn);
  article.append(meta, content, link, actions);

  return article;
}

function render() {
  const unreadCount = cachedClips.filter((c) => !c.read).length;
  statsLabel.textContent = `Всего: ${cachedClips.length} · Непрочитано: ${unreadCount}`;

  const visibleClips = getFilteredClips();
  clipsList.replaceChildren();

  if (visibleClips.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent =
      cachedClips.length === 0
        ? 'Пока нет сохранённых записей. Выделите текст на странице или нажмите кнопку выше.'
        : 'Ничего не найдено по текущему фильтру или запросу.';
    clipsList.appendChild(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const clip of visibleClips) {
    fragment.appendChild(createClipElement(clip));
  }
  clipsList.appendChild(fragment);
}

async function refreshData() {
  [cachedClips, cachedSettings] = await Promise.all([getClips(), getSettings()]);
  render();
}

saveTabBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

  if (!tab?.url || isRestrictedUrl(tab.url)) {
    showNotice('Системные страницы (chrome://, edge:// и др.) сохранять нельзя.', 'warn');
    return;
  }

  const title = tab.title || tab.url;
  const res = await addClip({
    type: 'page',
    text: title,
    title,
    url: tab.url
  });

  if (res.added) {
    showNotice('Страница сохранена.', 'info');
  } else if (res.reason === 'duplicate') {
    showNotice('Эта страница уже есть в списке.', 'warn');
  }
});

searchInput.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  render();
});

filterGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('.filter-btn');
  if (!btn) return;

  currentFilter = btn.dataset.filter;
  filterGroup.querySelectorAll('.filter-btn').forEach((el) => {
    el.classList.toggle('is-active', el === btn);
  });
  render();
});

clipsList.addEventListener('click', async (e) => {
  const card = e.target.closest('.clip-card');
  if (!card) return;

  const clipId = card.dataset.id;
  const clip = cachedClips.find((item) => item.id === clipId);
  if (!clip) return;

  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;

  const action = actionEl.dataset.action;

  if (action === 'open') {
    e.preventDefault();
    await chrome.tabs.create({ url: clip.url });
    if (cachedSettings?.autoMarkRead && !clip.read) {
      await setClipRead(clip.id, true);
    }
    return;
  }

  if (action === 'toggle-read') {
    await toggleClipRead(clip.id);
    return;
  }

  if (action === 'copy') {
    const payload = clip.type === 'quote' ? `${clip.text}\n${clip.url}` : clip.url;
    await navigator.clipboard.writeText(payload);
    showNotice('Скопировано в буфер обмена.', 'info');
    return;
  }

  if (action === 'delete') {
    await removeClip(clip.id);
  }
});

clearReadBtn.addEventListener('click', async () => {
  await clearReadClips();
  showNotice('Прочитанные записи удалены.', 'info');
});

exportJsonBtn.addEventListener('click', () => {
  const jsonText = JSON.stringify(cachedClips, null, 2);
  const blob = new Blob([jsonText], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = 'web-clipper-export.json';
  a.click();

  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
});

openOptionsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.clips) {
    cachedClips = changes.clips.newValue || [];
    render();
  }
  if (areaName === 'sync' && changes.settings) {
    cachedSettings = changes.settings.newValue || cachedSettings;
  }
});

refreshData();