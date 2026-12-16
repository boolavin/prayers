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
let activeRequest;
let retryTimer;
let copyTimer;
const copyStatus = document.querySelector('.copy-status');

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

async function fetchPrayer(key, signal) {
  if (cache.has(key)) return cache.get(key);
  const url = new URL(`src/${prayers[key].file}`, document.baseURI);
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Prayer request failed: ${response.status}`);
  const text = await response.text();
  if (!signal.aborted) cache.set(key, text);
  return text;
}

function showError() {
  content.replaceChildren();
  const isLocalFile = window.location.protocol === 'file:';
  const message = document.createElement('p');
  message.className = 'state-message';
  message.textContent = isLocalFile
    ? 'Браузер не разрешает читать тексты при открытии index.html как файла. Запустите в папке проекта команду python3 -m http.server 8000 и откройте http://localhost:8000.'
    : navigator.onLine === false
      ? 'Нет подключения к интернету. Проверьте ваше соединение.'
      : 'Не удалось загрузить текст. Проверьте соединение и попробуйте ещё раз.';

  content.append(message);
  if (!isLocalFile) {
    const retry = document.createElement('button');
    retry.className = 'retry-button';
    retry.type = 'button';
    retry.textContent = 'Попробовать снова';
    retry.addEventListener('click', () => loadPrayer(activePrayer));
    content.append(retry);
  }
  content.setAttribute('aria-busy', 'false');
}

function loadPrayer(key) {
  clearTimeout(retryTimer);
  activeRequest?.abort();
  activeRequest = null;
  activePrayer = key;
  currentText = '';
  copyButton.disabled = true;
  clearTimeout(copyTimer);
  copyStatus.textContent = '';
  content.setAttribute('aria-labelledby', `tab-${key}`);
  content.setAttribute('aria-busy', 'true');

  const loadingMessage = document.createElement('p');
  loadingMessage.className = 'state-message';
  loadingMessage.textContent = 'Загружаем молитву…';
  content.replaceChildren(loadingMessage);
  attemptLoad(key, 0);
}

async function attemptLoad(key, attempt) {
  if (window.location.protocol === 'file:' ||
      (navigator.onLine === false && (!cache.has(key) || !cache.has('common')))) {
    showError();
    return;
  }

  const request = new AbortController();
  activeRequest = request;
  const timeout = setTimeout(() => request.abort(), FETCH_TIMEOUT_MS);
  let texts;
  try {
    texts = await Promise.all([fetchPrayer(key, request.signal), fetchPrayer('common', request.signal)]);
  } catch {
    if (activeRequest !== request) return;
    request.abort();
    if (attempt < MAX_RETRIES && navigator.onLine !== false) {
      retryTimer = setTimeout(() => attemptLoad(key, attempt + 1), 1000 * 2 ** attempt);
    } else {
      showError();
    }
    return;
  } finally {
    clearTimeout(timeout);
  }

  if (activeRequest !== request) return;
  renderPrayer(...texts);
  currentText = texts.map(text => text.trim()).join('\n\n');
  copyButton.disabled = false;
  content.setAttribute('aria-busy', 'false');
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

sizeButtons.forEach((button) => {
  button.addEventListener('click', () => {
    setReadingScale(readingScale + Number(button.dataset.sizeChange) * 0.1);
  });
});

copyButton.addEventListener('click', async () => {
  if (!currentText) return;
  const request = activeRequest;
  let message;
  try {
    await navigator.clipboard.writeText(currentText);
    message = 'Молитва скопирована';
  } catch {
    message = 'Не удалось скопировать молитву. Выделите текст и скопируйте вручную.';
  }
  if (request !== activeRequest) return;
  clearTimeout(copyTimer);
  copyStatus.textContent = message;
  copyTimer = setTimeout(() => { copyStatus.textContent = ''; }, 4000);
});

themeButton.addEventListener('click', () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  followsSystemTheme = false;
  applyTheme(theme);
  savePreference('quiet-prayer-theme', theme);
});

// Модальное окно для иконки
const iconLink = document.querySelector('.icon-link');
const modal = document.createElement('div');
modal.className = 'icon-modal';
modal.setAttribute('role', 'dialog');
modal.setAttribute('aria-modal', 'true');
modal.setAttribute('aria-labelledby', 'icon-modal-caption');
modal.tabIndex = -1;
modal.innerHTML = `
  <div class="modal-content">
    <button class="modal-close" type="button" aria-label="Закрыть">×</button>
    <img src="src/jesus-christ.jpg" alt="Икона Иисуса Христа в полном размере" class="modal-image">
    <p class="modal-caption" id="icon-modal-caption">Икона Иисуса Христа</p>
  </div>
`;
const modalCloseButton = modal.querySelector('.modal-close');
let previousFocus = null;
let previousOverflow = '';

document.body.appendChild(modal);

const pageContent = document.querySelector('.page-shell');
let previousInert = false;

function closeIconModal() {
  modal.classList.remove('active');
  document.documentElement.style.overflow = previousOverflow;
  pageContent.inert = previousInert;
  previousFocus?.focus();
}

iconLink.addEventListener('click', (e) => {
  e.preventDefault();
  previousFocus = document.activeElement;
  previousOverflow = document.documentElement.style.overflow;
  previousInert = pageContent.inert;
  pageContent.inert = true;
  modal.classList.add('active');
  document.documentElement.style.overflow = 'hidden';
  modalCloseButton.focus();
});

modalCloseButton.addEventListener('click', closeIconModal);

modal.addEventListener('click', (e) => {
  if (e.target === modal) {
    closeIconModal();
  }
});

modal.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab') {
    return;
  }

  const focusableElements = Array.from(modal.querySelectorAll(
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  ));
  const firstElement = focusableElements[0];
  const lastElement = focusableElements[focusableElements.length - 1];

  if (!firstElement) {
    e.preventDefault();
    modal.focus();
  } else if (e.shiftKey && (document.activeElement === firstElement || document.activeElement === modal)) {
    e.preventDefault();
    lastElement.focus();
  } else if (!e.shiftKey && (document.activeElement === lastElement || document.activeElement === modal)) {
    e.preventDefault();
    firstElement.focus();
  }
});

// Закрытие по Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && modal.classList.contains('active')) {
    closeIconModal();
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