import { getSettings, saveSettings } from '../utils/storage.js';

const form = document.getElementById('settingsForm');
const badgeColorInput = document.getElementById('badgeColor');
const maxItemsInput = document.getElementById('maxItems');
const autoMarkReadInput = document.getElementById('autoMarkRead');
const statusText = document.getElementById('statusText');

async function init() {
  const settings = await getSettings();
  badgeColorInput.value = settings.badgeColor;
  maxItemsInput.value = settings.maxItems;
  autoMarkReadInput.checked = settings.autoMarkRead;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const saved = await saveSettings({
    badgeColor: badgeColorInput.value,
    maxItems: Number(maxItemsInput.value),
    autoMarkRead: autoMarkReadInput.checked
  });

  badgeColorInput.value = saved.badgeColor;
  maxItemsInput.value = saved.maxItems;
  autoMarkReadInput.checked = saved.autoMarkRead;
  
  await chrome.action.setBadgeBackgroundColor({ color: saved.badgeColor });

  statusText.textContent = 'Сохранено';
  setTimeout(() => {
    statusText.textContent = '';
  }, 2000);
});

init();