import { addClip, getClips, getSettings } from './utils/storage.js';

const MENU_SAVE_SELECTION = 'save-selection';
const MENU_SAVE_PAGE = 'save-page';
const CMD_SAVE_CURRENT_TAB = 'save-current-tab';

let flashTimerId = null;

function isSupportedWebUrl(url) {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    if (chrome.runtime.lastError) { console.error('removeAll error:', chrome.runtime.lastError.message) }

    chrome.contextMenus.create({
      id: MENU_SAVE_SELECTION,
      title: 'Сохранить цитату в Web Clipper',
      contexts: ['selection']
    });

    chrome.contextMenus.create({
      id: MENU_SAVE_PAGE,
      title: 'Сохранить страницу в Web Clipper',
      contexts: ['page']
    });
  });
}

export async function updateBadge() {
  const [clips, settings] = await Promise.all([getClips(), getSettings()]);
  const unreadCount = clips.filter((clip) => !clip.read).length;

  await chrome.action.setBadgeBackgroundColor({ color: settings.badgeColor });

  if (unreadCount <= 0) {
    await chrome.action.setBadgeText({ text: '' });
    return;
  }

  const text = unreadCount > 99 ? '99+' : String(unreadCount);
  await chrome.action.setBadgeText({ text });
}

async function flashBadge(text, color, durationMs = 800) {
  if (flashTimerId) {
    clearTimeout(flashTimerId);
    flashTimerId = null;
  }

  await chrome.action.setBadgeBackgroundColor({ color });
  await chrome.action.setBadgeText({ text });

  flashTimerId = setTimeout(async () => {
    flashTimerId = null;
    await updateBadge();
  }, durationMs);
}

async function handleSaveResult(result) {
  if (result.added) {
    await flashBadge('OK', '#1b7f4b', 800);
  } else if (result.reason === 'duplicate') {
    await flashBadge('DUP', '#8a5a00', 800);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
  updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  updateBadge();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const url = tab?.url || info.pageUrl || '';
  const title = tab?.title || url || 'Без заголовка';

  if (info.menuItemId === MENU_SAVE_SELECTION && info.selectionText) {
    const res = await addClip({
      type: 'quote',
      text: info.selectionText.trim(),
      title,
      url
    });
    await handleSaveResult(res);
  }

  if (info.menuItemId === MENU_SAVE_PAGE && isSupportedWebUrl(url)) {
    const res = await addClip({
      type: 'page',
      text: title,
      title,
      url
    });
    await handleSaveResult(res);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== CMD_SAVE_CURRENT_TAB) return;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || !isSupportedWebUrl(tab.url)) return;

  const title = tab.title || tab.url;
  const res = await addClip({
    type: 'page',
    text: title,
    title,
    url: tab.url
  });
  await handleSaveResult(res);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (flashTimerId) return;

  if (areaName === 'local' && changes.clips) { updateBadge() }

  if (areaName === 'sync' && changes.settings) { updateBadge() }
});