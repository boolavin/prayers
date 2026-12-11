const prayers = {
  morning: {
    file: 'morning.txt',
    name: 'Утренние молитвы'
  },
  evening: {
    file: 'evening.txt',
    name: 'Вечерние молитвы'
  },
  common: {
    file: 'common.txt',
    name: 'Общие молитвы'
  },
};

const tabs = [...document.querySelectorAll('.prayer-tab')];
const content = document.querySelector('#prayer-content');
const copyButton = document.querySelector('.copy-button');
const themeButton = document.querySelector('.theme-toggle');
const sizeButtons = document.querySelectorAll('[data-size-change]');
const cache = new Map();
const FETCH_TIMEOUT_MS = 15000;
const MAX_RETRIES = 2;

let activePrayer = 'morning';
let currentText = '';
let readingScale = 1;
let followsSystemTheme = true;
let retryCount = 0;

function readPreference(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function savePreference(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Preferences are optional when browser storage is unavailable.
  }
}

function applyTheme(theme) {
  const effectiveTheme = theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = effectiveTheme;
  themeButton.setAttribute('aria-label', effectiveTheme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему');
  document.querySelector('meta[name="theme-color"]').content = effectiveTheme === 'dark' ? '#1d201d' : '#f6f3ec';
}

function setReadingScale(scale) {
  readingScale = Math.min(1.3, Math.max(0.8, scale));
  document.documentElement.style.setProperty('--reading-scale', readingScale.toFixed(1));
  savePreference('quiet-prayer-reading-scale', readingScale.toFixed(1));
}

function appendPrayerText(container, text) {
  const paragraphs = [];
  let lines = [];

  function flushParagraph() {
    if (lines.length > 0) {
      paragraphs.push({ type: 'paragraph', text: lines.join(' ').trim() });
      lines = [];
    }
  }

  for (const line of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (/^\s*[—–-]{3,}\s*$/.test(line)) {
      flushParagraph();
      paragraphs.push({ type: 'separator' });
    } else if (line.trim() === '') {
      flushParagraph();
    } else {
      lines.push(line.trim());
    }
  }
  flushParagraph();

  for (const item of paragraphs) {
    if (item.type === 'separator') {
      container.append(document.createElement('hr'));
      continue;
    }

    const paragraph = document.createElement(item.text.startsWith('Молитва ') || item.text.startsWith('Пс.') ? 'h4' : 'p');
    paragraph.textContent = item.text;
    if (paragraph.tagName === 'H4') {
      paragraph.className = 'common-heading';
    }
    container.append(paragraph);
  }
}

function renderPrayer(prayerText, commonText) {
  content.replaceChildren();

  const mainSection = document.createElement('section');
  mainSection.className = 'prayer-section';
  appendPrayerText(mainSection, prayerText);

  const commonSection = document.createElement('section');
  commonSection.className = 'prayer-section common-prayer-section';
  const commonTitle = document.createElement('h3');
  commonTitle.className = 'section-title';
  commonTitle.textContent = 'Общие молитвы';
  commonSection.append(commonTitle);
  appendPrayerText(commonSection, commonText);

  content.append(mainSection, commonSection);
}

async function fetchPrayer(key) {
  if (window.location.protocol === 'file:') {
    throw new Error('Prayer files cannot be fetched from a file URL');
  }

  if (!cache.has(key)) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
    try {
      const response = await fetch(new URL(`src/${prayers[key].file}`, document.baseURI), {
        signal: controller.signal,
      });
      if (!response.ok) {
        throw new Error(`Prayer request failed: ${response.status}`);
      }
      cache.set(key, await response.text());
    } finally {
      window.clearTimeout(timeoutId);
    }
  }
  return cache.get(key);
}

function isOnline() {
  return navigator.onLine !== false;
}

function showNetworkError() {
  content.replaceChildren();
  const message = document.createElement('p');
  message.className = 'state-message';
  message.textContent = 'Нет подключения к интернету. Проверьте ваше соединение.';
  
  const retry = document.createElement('button');
  retry.className = 'retry-button';
  retry.type = 'button';
  retry.textContent = 'Попробовать снова';
  retry.addEventListener('click', () => loadPrayer(activePrayer, true));
  
  content.append(message, retry);
  content.setAttribute('aria-busy', 'false');
}

function showError() {
  content.replaceChildren();
  const isLocalFile = window.location.protocol === 'file:';
  const message = document.createElement('p');
  message.className = 'state-message';
  message.textContent = isLocalFile
    ? 'Браузер не разрешает читать тексты при открытии index.html как файла. Запустите в папке проекта команду python3 -m http.server 8000 и откройте http://localhost:8000.'
    : 'Не удалось загрузить текст. Проверьте соединение и попробуйте ещё раз.';

  content.append(message);
  if (!isLocalFile) {
    const retry = document.createElement('button');
    retry.className = 'retry-button';
    retry.type = 'button';
    retry.textContent = 'Попробовать снова';
    retry.addEventListener('click', () => loadPrayer(activePrayer, true));
    content.append(retry);
  }
  content.setAttribute('aria-busy', 'false');
}

async function loadPrayer(key, refresh = false) {
  if (!isOnline()) {
    showNetworkError();
    return;
  }
  
  activePrayer = key;
  retryCount = 0;
  
  // Обновляем aria-атрибуты для доступности
  content.setAttribute('aria-labelledby', `tab-${key}`);
  content.setAttribute('aria-busy', 'true');
  content.setAttribute('aria-label', `Содержимое: ${prayers[key].name}`);
  
  content.replaceChildren();

  const loadingMessage = document.createElement('p');
  loadingMessage.className = 'state-message';
  loadingMessage.textContent = 'Загружаем молитву…';
  content.append(loadingMessage);

  try {
    if (refresh) {
      cache.delete(key);
      cache.delete('common');
    }
    const [prayerText, commonText] = await Promise.all([fetchPrayer(key), fetchPrayer('common')]);
    if (activePrayer !== key) {
      return;
    }
    currentText = `${prayerText.trim()}\n\n${commonText.trim()}`;
    renderPrayer(prayerText, commonText);
    retryCount = 0; // Сбрасываем счётчик при успешной загрузке
  } catch (error) {
    console.error('Ошибка загрузки молитвы:', error);
    if (activePrayer === key) {
      currentText = '';
      
      if (retryCount < MAX_RETRIES) {
        retryCount++;
        setTimeout(() => loadPrayer(key), 1000 * retryCount); // Экспоненциальная задержка
      } else {
        showError();
      }
    }
  } finally {
    if (activePrayer === key) {
      content.setAttribute('aria-busy', 'false');
    }
  }
}

function selectPrayer(key, moveFocus = false) {
  for (const tab of tabs) {
    const selected = tab.dataset.prayer === key;
    tab.setAttribute('aria-selected', String(selected));
    tab.tabIndex = selected ? 0 : -1;
    if (selected && moveFocus) {
      tab.focus();
    }
  }
  loadPrayer(key);
}

for (const tab of tabs) {
  tab.addEventListener('click', () => selectPrayer(tab.dataset.prayer));
  tab.addEventListener('keydown', (event) => {
    const currentIndex = tabs.indexOf(tab);
    let nextIndex;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % tabs.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = tabs.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    selectPrayer(tabs[nextIndex].dataset.prayer, true);
  });
}

document.querySelectorAll('[data-size-change]').forEach((button) => {
  button.addEventListener('click', () => {
    setReadingScale(readingScale + Number(button.dataset.sizeChange) * 0.1);
  });
});

copyButton.addEventListener('click', async () => {
  if (!currentText || !navigator.clipboard) {
    return;
  }
  try {
    await navigator.clipboard.writeText(currentText.trim());
    copyButton.classList.add('is-copied');
    copyButton.setAttribute('aria-label', 'Молитва скопирована');
    const label = copyButton.querySelector('span');
    if (label) {
      label.textContent = 'Скопировано';
    }
    window.setTimeout(() => {
      copyButton.classList.remove('is-copied');
      copyButton.setAttribute('aria-label', 'Скопировать молитву');
      if (label) {
        label.textContent = 'Копировать';
      }
    }, 1800);
  } catch {
    copyButton.setAttribute('aria-label', 'Не удалось скопировать молитву');
  }
});

themeButton.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  followsSystemTheme = false;
  applyTheme(theme);
  savePreference('quiet-prayer-theme', theme);
});

// Обработчики событий сети
window.addEventListener('online', () => {
  if (!currentText) {
    loadPrayer(activePrayer, true);
  }
});

window.addEventListener('offline', () => {
  if (!currentText) {
    showNetworkError();
  }
});

// Инициализация
const savedTheme = readPreference('quiet-prayer-theme');
followsSystemTheme = savedTheme !== 'dark' && savedTheme !== 'light';
applyTheme(followsSystemTheme ? null : savedTheme);

window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (event) => {
  if (followsSystemTheme) {
    applyTheme(event.matches ? 'dark' : 'light');
  }
});

const savedScale = Number(readPreference('quiet-prayer-reading-scale'));
setReadingScale(Number.isFinite(savedScale) && savedScale >= 0.8 && savedScale <= 1.3 ? savedScale : 1);
loadPrayer(activePrayer);