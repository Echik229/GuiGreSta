/**
 * Тихая страница — общая логика и утилиты
 */

const $ = (selector) => document.querySelector(selector);

// Экранирование HTML-символов
const esc = (str) =>
  str.replace(/[&<>"]/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char])
  );

// Обёртка над localStorage с обработкой ошибок
const store = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch (e) {}
  },
};

// Состояние загрузки и данные стихов
const poemsList = [];          // Список стихов { m, d, f, t, e } после парсинга list.md
const poemTextsCache = new Map(); // Кэш текстов: имя файла -> Promise<разобранный текст>
let poemsReadyPromise = null;

function getFileProtocolHint() {
  return location.protocol === 'file:'
    ? '<br><small>Похоже, страница открыта через file:// — браузер блокирует fetch. Запустите локальный сервер, например: <code>python -m http.server</code></small>'
    : '';
}

function showLoadError(message) {
  const app = $('#app');
  if (app) {
    app.innerHTML = `
      <div class="view">
        <h1>Не удалось загрузить</h1>
        <div class="hair"></div>
        <p>${esc(message)}${getFileProtocolHint()}</p>
      </div>
    `;
  }
}

// Парсинг файла оглавления list.md
function parsePoemsList(markdown) {
  poemsList.length = 0;
  let number = 1;
  markdown.split(/\r?\n/).forEach((line) => {
    // Строка с номером и точкой резервирует место для будущего стиха
    if (line.trim() === `${number}.`) {
      number++;
      return;
    }
    // Последнее поле с названием цикла отделяем до разбора необязательной подписи.
    const cycle = line.match(/ \| цикл: (.+)$/);
    if (cycle) line = line.slice(0, cycle.index);
    const match = line.match(/^(\[x\]|\[ \]) (\d{4}-\d{2}-\d{2})(?:\s*\/\s*(\d{4}-\d{2}-\d{2}))? \| ([^|]+?) \| (.+?)(?: \| (.+))?$/);
    if (match) {
      poemsList.push({
        number: number++,
        m: match[1] === '[x]',
        d: match[2],
        d2: match[3] || null,
        f: match[4].trim(),
        t: match[5],
        cycle: cycle ? cycle[1].trim() : null,
        e: match[6] || null,
      });
    }
  });
}

async function loadPoemsList() {
  // При одновременных запросах оглавления все вызывающие функции ждут одну загрузку.
  if (poemsReadyPromise) return poemsReadyPromise;
  poemsReadyPromise = (async () => {
    // Быстрая загрузка из кэша localStorage для мгновенного рендеринга без задержки сети
    const cached = store.get('cached_list_md');
    if (cached && !poemsList.length) {
      parsePoemsList(cached);
    }

    try {
      const response = await fetch('./list.md?v=67-1', { cache: 'no-cache' });
      if (response.ok) {
        const text = await response.text();
        store.set('cached_list_md', text);
        if (text !== cached || !poemsList.length) {
          parsePoemsList(text);
        }
      }
    } catch (e) {
      if (!poemsList.length) throw new Error('list.md не удалось загрузить');
    }

    if (!poemsList.length) throw new Error('list.md пуст или не распознан');
  })();
  return poemsReadyPromise;
}

// Парсинг отдельного стихотворения
function parsePoemMarkdown(markdown) {
  markdown = markdown.replace(/\r\n/g, '\n');
  let title = null;
  let end = null;
  const blocks = [];
  let currentBlockLines = [];

  const flushBlock = () => {
    if (currentBlockLines.length) {
      blocks.push(currentBlockLines.join('\n'));
      currentBlockLines = [];
    }
  };

  for (const line of markdown.split('\n')) {
    if (/^#\s+/.test(line) && title === null && !blocks.length && !currentBlockLines.length) {
      title = line.replace(/^#\s+/, '');
      continue;
    }
    if (/^—\s+/.test(line) && !blocks.length && !currentBlockLines.length) {
      end = line.replace(/^—\s+/, '');
      continue;
    }
    if (/^\s*$/.test(line)) {
      flushBlock();
      continue;
    }
    if (/^#{1,6}\s|^>\s?|^---\s*$/.test(line)) {
      flushBlock();
      blocks.push(line);
      continue;
    }
    currentBlockLines.push(line);
  }
  flushBlock();

  if (blocks.length && /^—\s+/.test(blocks[blocks.length - 1])) {
    end = blocks.pop().replace(/^—\s+/, '');
  }

  return { title, end, blocks };
}

async function loadPoemText(filename) {
  if (!poemTextsCache.has(filename)) {
    poemTextsCache.set(
      filename,
      (async () => {
        const response = await fetch('./texts/' + filename, { cache: 'no-cache' });
        if (!response.ok) throw new Error(filename + ': HTTP ' + response.status);
        return parsePoemMarkdown(await response.text());
      })()
    );
  }
  return poemTextsCache.get(filename);
}

// --- Обработка Markdown (inline и блоки) ---

function renderInlineMarkdown(text) {
  text = text.replace(/`([^`]+)`/g, (m, code) => '<code>' + code + '</code>');
  text = text.replace(/\*\*([^*]+)\*\*/g, (m, bold) => '<strong>' + bold + '</strong>');
  text = text.replace(/\*([^*]+)\*/g, (m, italic) => '<em>' + italic + '</em>');
  text = text.replace(/(^|[^A-Za-z0-9_])_([^_]+)_(?![A-Za-z0-9_])/g, (m, prefix, italic) => prefix + '<em>' + italic + '</em>');
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, label, url) => `<a href="${url}" rel="noopener noreferrer">${label}</a>`);
  return text;
}

function renderBlockHtml(block) {
  const h3Match = block.match(/^###\s+(.*)$/);
  const h2Match = block.match(/^##\s+(.*)$/);
  const h1Match = block.match(/^#\s+(.*)$/);
  if (h3Match) return `<h3>${renderInlineMarkdown(h3Match[1])}</h3>`;
  if (h2Match) return `<h2>${renderInlineMarkdown(h2Match[1])}</h2>`;
  if (h1Match) return `<h1>${renderInlineMarkdown(h1Match[1])}</h1>`;
  if (/^---\s*$/.test(block)) return '<hr>';
  if (/^>\s?/.test(block)) {
    const quotedLines = block.split('\n').map((line) => renderInlineMarkdown(line.replace(/^>\s?/, ''))).join('<br>');
    return `<blockquote>${quotedLines}</blockquote>`;
  }

  const lines = block.split('\n');
  const isProse = lines.length <= 2 && lines.every((line) => line.length > 90);
  const content = lines.map((line) => renderInlineMarkdown(line)).join('<br>');
  return `<p class="${isProse ? 'prose' : ''}">${content}</p>`;
}

// --- Декоративный веер (логотип/индикатор) ---

const fanElement = $('#fan');
let fanRays = [];

(function initFan() {
  if (!fanElement) return;
  const cx = 30, cy = 28, r0 = 4, r1 = 17, r2 = 21, step = 8, gap = 22, span = 4 * step;
  const totalSpan = 3 * span + 2 * gap;
  const startAngle = 90 - totalSpan / 2;
  let svgContent = '';

  for (let group = 0; group < 3; group++) {
    for (let i = 0; i < 5; i++) {
      const angle = (startAngle + group * (span + gap) + i * step) * Math.PI / 180;
      const length = i === 2 ? r2 : r1;
      const x1 = (cx + r0 * Math.cos(angle)).toFixed(2);
      const y1 = (cy - r0 * Math.sin(angle)).toFixed(2);
      const x2 = (cx + length * Math.cos(angle)).toFixed(2);
      const y2 = (cy - length * Math.sin(angle)).toFixed(2);
      svgContent += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    }
  }
  svgContent += `<line class="floor" x1="12" y1="31" x2="48" y2="31"/>`;
  fanElement.innerHTML = svgContent;
  fanRays = [...fanElement.querySelectorAll('line:not(.floor)')];
})();

function updateFanLights(fraction) {
  const activeCount = Math.round(fraction * 15);
  fanRays.forEach((ray, index) => ray.classList.toggle('on', index < activeCount));
}

// По доле прокрученной страницы определяем, сколько лучей веера подсветить.
function handleScrollProgress() {
  const maxScroll = document.documentElement.scrollHeight - innerHeight;
  const progressFraction = maxScroll > 0 ? Math.min(1, scrollY / maxScroll) : (fanRays.length ? 0 : 1);
  updateFanLights(progressFraction);
}

addEventListener('scroll', handleScrollProgress, { passive: true });

// --- Настройки темы и размера шрифта ---

const rootElement = document.documentElement;
const fontSizes = [17, 19, 21, 23];
let currentFontSizeIndex = Math.max(0, fontSizes.indexOf(+store.get('fs') || 19));
if (currentFontSizeIndex < 0) currentFontSizeIndex = 1;

function applyFontSize() {
  rootElement.style.setProperty('--fs', fontSizes[currentFontSizeIndex] + 'px');
  store.set('fs', fontSizes[currentFontSizeIndex]);
}

applyFontSize();

const smallerBtn = $('#smaller');
const biggerBtn = $('#bigger');
const themeBtn = $('#theme');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
const tabIcon = $('#tab-icon');
const homeSiteName = $('#home-site-name');
let tabTitlePrefix = document.title.replace(/(^| · )Тихая страница$/, '$1');

// Ручной выбор темы имеет приоритет над системной настройкой.
function isDarkTheme() {
  const theme = rootElement.dataset.theme;
  return theme ? theme === 'dark' : systemTheme.matches;
}

// Синхронизируем название на главной и значок вкладки, сохраняя заголовок раздела или стиха.
function updateTabIdentity() {
  const dark = isDarkTheme();
  const siteName = dark ? 'Тихая страница' : 'Театр строк';
  document.title = tabTitlePrefix + siteName;
  if (homeSiteName) homeSiteName.textContent = siteName;
  tabIcon.setAttribute('href', dark ? 'resources/icon.svg' : 'resources/icon-light.svg');
}

function setTabPageTitle(title) {
  tabTitlePrefix = title + ' · ';
  updateTabIdentity();
}

updateTabIdentity();
systemTheme.addEventListener('change', () => {
  if (!rootElement.dataset.theme) updateTabIdentity();
});

if (smallerBtn) {
  smallerBtn.onclick = () => {
    currentFontSizeIndex = Math.max(0, currentFontSizeIndex - 1);
    applyFontSize();
  };
}
if (biggerBtn) {
  biggerBtn.onclick = () => {
    currentFontSizeIndex = Math.min(fontSizes.length - 1, currentFontSizeIndex + 1);
    applyFontSize();
  };
}

if (themeBtn) {
  themeBtn.onclick = () => {
    const isDark = isDarkTheme();
    rootElement.dataset.theme = isDark ? 'light' : 'dark';
    store.set('theme', rootElement.dataset.theme);
    updateTabIdentity();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const icon = themeBtn.querySelector('svg');
      icon.querySelector('circle').style.fill = 'var(--bg)';
      icon.animate([
        { transform: `rotate(${isDark ? 180 : -180}deg)` },
        { transform: 'rotate(0deg)' }
      ], { duration: 360, easing: 'ease-in-out' });
    }
  };
}

const MONTHS_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

function formatPoemDate(dateStr) {
  const [year, month, day] = dateStr.split('-');
  return (+day) + ' ' + MONTHS_RU[+month - 1] + ' ' + year;
}

function formatPoemDateRange(startStr, endStr, withYear = true) {
  const [y1, m1, d1] = startStr.split('-');
  const [y2, m2, d2] = endStr.split('-');
  const suffix = withYear ? ` ${y2} года` : '';
  if (y1 === y2 && m1 === m2) {
    return `${+d1}-${+d2} ${MONTHS_RU[+m1 - 1]}${suffix}`;
  }
  return `${+d1} ${MONTHS_RU[+m1 - 1]} – ${+d2} ${MONTHS_RU[+m2 - 1]}${suffix}`;
}
