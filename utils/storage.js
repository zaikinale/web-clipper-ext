const CLIPS_KEY = 'clips';
const SETTINGS_KEY = 'settings';

export const DEFAULT_SETTINGS = Object.freeze({
  badgeColor: '#1f1f1f',
  maxItems: 50,
  autoMarkRead: true
});

export async function getSettings() {
  const result = await chrome.storage.sync.get({ [SETTINGS_KEY]: DEFAULT_SETTINGS });
  const raw = result[SETTINGS_KEY] || {};

  const parsedMax = Number(raw.maxItems);
  const maxItems = Number.isFinite(parsedMax) ? Math.min(200, Math.max(10, Math.round(parsedMax))) : DEFAULT_SETTINGS.maxItems;

  return {
    badgeColor: typeof raw.badgeColor === 'string' && raw.badgeColor ? raw.badgeColor : DEFAULT_SETTINGS.badgeColor,
    maxItems,
    autoMarkRead: typeof raw.autoMarkRead === 'boolean' ? raw.autoMarkRead : DEFAULT_SETTINGS.autoMarkRead
  };
}

export async function saveSettings(partialSettings) {
  const current = await getSettings();
  const next = { ...current, ...partialSettings };

  const parsedMax = Number(next.maxItems);
  next.maxItems = Number.isFinite(parsedMax) ? Math.min(200, Math.max(10, Math.round(parsedMax))) : DEFAULT_SETTINGS.maxItems;
  next.autoMarkRead = Boolean(next.autoMarkRead);

  await chrome.storage.sync.set({ [SETTINGS_KEY]: next });

  const clips = await getClips();
  if (clips.length > next.maxItems) { await chrome.storage.local.set({ [CLIPS_KEY]: clips.slice(0, next.maxItems) }) }

  return next;
}

export async function getClips() {
  const result = await chrome.storage.local.get({ [CLIPS_KEY]: [] });
  return Array.isArray(result[CLIPS_KEY]) ? result[CLIPS_KEY] : [];
}

export async function addClip(data) {
  const type = data?.type === 'page' ? 'page' : 'quote';
  const url = String(data?.url || '').trim();
  const text = String(data?.text || '').trim();
  const title = String(data?.title || url || 'Без заголовка').trim();

  if (!url || (!text && type === 'quote')) { return { added: false, reason: 'invalid' } }

  const [clips, settings] = await Promise.all([getClips(), getSettings()]);

  const isDuplicate = clips.some((item) => item.url === url && item.text === text );

  if (isDuplicate) { return { added: false, reason: 'duplicate' } }

  const newClip = {
    id: crypto.randomUUID(),
    type,
    text,
    title,
    url,
    createdAt: new Date().toISOString(),
    read: false
  };

  const updatedClips = [newClip, ...clips].slice(0, settings.maxItems);
  await chrome.storage.local.set({ [CLIPS_KEY]: updatedClips });

  return { added: true, clip: newClip };
}

export async function removeClip(id) {
  const clips = await getClips();
  const filtered = clips.filter((item) => item.id !== id);
  await chrome.storage.local.set({ [CLIPS_KEY]: filtered });
  return filtered;
}

export async function toggleClipRead(id) {
  const clips = await getClips();
  let updatedItem = null;

  const updated = clips.map((item) => {
    if (item.id !== id) return item;
    updatedItem = { ...item, read: !item.read };
    return updatedItem;
  });

  await chrome.storage.local.set({ [CLIPS_KEY]: updated });
  return updatedItem;
}

export async function setClipRead(id, read = true) {
  const clips = await getClips();
  let updatedItem = null;

  const updated = clips.map((item) => {
    if (item.id !== id) return item;
    updatedItem = { ...item, read: Boolean(read) };
    return updatedItem;
  });

  await chrome.storage.local.set({ [CLIPS_KEY]: updated });
  return updatedItem;
}

export async function clearReadClips() {
  const clips = await getClips();
  const remaining = clips.filter((item) => !item.read);
  await chrome.storage.local.set({ [CLIPS_KEY]: remaining });
  return remaining;
}