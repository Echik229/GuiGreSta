/**
 * Тихая страница — основная логика приложения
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
  app.innerHTML = `
    <div class="view">
      <h1>Не удалось загрузить</h1>
      <div class="hair"></div>
      <p>${esc(message)}${getFileProtocolHint()}</p>
    </div>
  `;
}

// Парсинг файла оглавления list.md
function parsePoemsList(markdown) {
  markdown.split(/\r?\n/).forEach((line) => {
    const match = line.match(/^(\[x\]|\[ \]) (\d{4}-\d{2}-\d{2}) \| ([^|]+?) \| (.+?)(?: \| (.+))?$/);
    if (match) {
      poemsList.push({
        m: match[1] === '[x]',
        d: match[2],
        f: match[3].trim(),
        t: match[4],
        e: match[5] || null,
      });
    }
  });
}

async function loadPoemsList() {
  if (poemsReadyPromise) return poemsReadyPromise;
  poemsReadyPromise = (async () => {
    const response = await fetch('./list.md', { cache: 'no-cache' });
    if (!response.ok) throw new Error('list.md: HTTP ' + response.status);
    parsePoemsList(await response.text());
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

function handleScrollProgress() {
  if (!/^#p\d+$/.test(location.hash)) {
    updateFanLights(0);
    return;
  }
  const maxScroll = document.documentElement.scrollHeight - innerHeight;
  const progressFraction = maxScroll > 0 ? Math.min(1, scrollY / maxScroll) : 1;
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

$('#smaller').onclick = () => {
  currentFontSizeIndex = Math.max(0, currentFontSizeIndex - 1);
  applyFontSize();
};
$('#bigger').onclick = () => {
  currentFontSizeIndex = Math.min(fontSizes.length - 1, currentFontSizeIndex + 1);
  applyFontSize();
};

const savedTheme = store.get('theme');
if (savedTheme) rootElement.dataset.theme = savedTheme;

$('#theme').onclick = () => {
  const isDark = rootElement.dataset.theme
    ? rootElement.dataset.theme === 'dark'
    : matchMedia('(prefers-color-scheme:dark)').matches;
  rootElement.dataset.theme = isDark ? 'light' : 'dark';
  store.set('theme', rootElement.dataset.theme);
};

// --- Рендеринг экранов и роутинг ---

const appContainer = $('#app');
const MONTHS_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

function formatPoemDate(dateStr) {
  // '2025-06-11' -> '11 июня 2025'
  const [year, month, day] = dateStr.split('-');
  return (+day) + ' ' + MONTHS_RU[+month - 1] + ' ' + year;
}

function renderIndexView() {
  const yearsGroups = {};
  poemsList.forEach((poem, index) => {
    const year = poem.d.slice(0, 4);
    (yearsGroups[year] = yearsGroups[year] || []).push(index);
  });

  let html = `<div class="view idx"><p class="meta">Стихи · ${poemsList.length}</p>`;
  for (const year in yearsGroups) {
    html += `<h2><span>${year}</span><span>${yearsGroups[year].length}</span></h2><ol>`;
    yearsGroups[year].forEach((index) => {
      const poem = poemsList[index];
      const markedSymbol = poem.m ? '<span class="h" aria-label="отмечено автором">♡</span>' : '';
      const shortDate = formatPoemDate(poem.d).replace(/ \d{4}$/, '');
      html += `<li><a href="#p${index + 1}"><span class="n">${index + 1}</span><span class="t">${esc(poem.t)}${markedSymbol}</span><span class="d">${shortDate}</span></a></li>`;
    });
    html += '</ol>';
  }
  html += '<p class="legend">♡ — стихи, отмеченные автором</p></div>';
  return html;
}

async function renderPoemView(poemNumber) {
  const currentPoem = poemsList[poemNumber - 1];
  const prevPoem = poemsList[poemNumber - 2];
  const nextPoem = poemsList[poemNumber];

  appContainer.innerHTML = `
    <article class="view">
      <p class="meta">${poemNumber} · ${formatPoemDate(currentPoem.d)}</p>
      <h1>${esc(currentPoem.t)}</h1>
      <div class="hair"></div>
      <p class="loading">загружается…</p>
    </article>
  `;

  let poemData;
  try {
    poemData = await loadPoemText(currentPoem.f);
  } catch (err) {
    showLoadError(err.message);
    return;
  }

  // Проверка, что пользователь не ушёл на другой экран во время загрузки
  if (!/^#p\d+$/.test(location.hash) || +location.hash.slice(2) !== poemNumber) return;

  const endNote = poemData.end || currentPoem.e;
  const poemBodyHtml = poemData.blocks.map(renderBlockHtml).join('');

  appContainer.innerHTML = `
    <article class="view">
      <p class="meta">${poemNumber} · ${formatPoemDate(currentPoem.d)}</p>
      <h1>${esc(poemData.title || currentPoem.t)}</h1>
      <div class="hair"></div>
      <div class="poem">${poemBodyHtml || '<p>…</p>'}</div>
      <p class="end" aria-hidden="true">…</p>
      ${endNote ? `<p class="endtitle">${esc(endNote)}</p>` : ''}
      <div class="pn">
        ${prevPoem ? `<a href="#p${poemNumber - 1}" rel="prev"><small>← раньше</small>${esc(prevPoem.t)}</a>` : '<span></span>'}
        ${nextPoem ? `<a class="nx" href="#p${poemNumber + 1}" rel="next"><small>позже →</small>${esc(nextPoem.t)}</a>` : ''}
      </div>
      <p class="back"><a href="#index">(к оглавлению)</a></p>
    </article>
  `;

  document.title = (poemData.title || currentPoem.t) + ' · Тихая страница';
  scrollTo(0, 0);
  handleScrollProgress();
}

async function route() {
  $('#nav-poems').setAttribute('aria-current', 'page');
  const match = location.hash.match(/^#p(\d+)$/);

  if (!match) {
    appContainer.innerHTML = '<div class="view"><p class="loading">загружается…</p></div>';
    try {
      await loadPoemsList();
    } catch (err) {
      showLoadError(err.message);
      return;
    }
    appContainer.innerHTML = renderIndexView();
    document.title = 'Тихая страница';
    scrollTo(0, 0);
    handleScrollProgress();
    return;
  }

  const poemNumber = +match[1];
  try {
    await loadPoemsList();
  } catch (err) {
    showLoadError(err.message);
    return;
  }

  if (poemNumber >= 1 && poemNumber <= poemsList.length) {
    await renderPoemView(poemNumber);
  } else {
    appContainer.innerHTML = renderIndexView();
    document.title = 'Тихая страница';
    scrollTo(0, 0);
    handleScrollProgress();
  }
}

// --- Слушатели событий и инициализация ---

addEventListener('hashchange', route);

addEventListener('keydown', (event) => {
  const match = location.hash.match(/^#p(\d+)$/);
  if (!match || event.metaKey || event.ctrlKey || event.altKey) return;

  const currentNumber = +match[1];
  if (event.key === 'ArrowLeft' && currentNumber > 1) {
    location.hash = 'p' + (currentNumber - 1);
  } else if (event.key === 'ArrowRight' && currentNumber < poemsList.length) {
    location.hash = 'p' + (currentNumber + 1);
  } else if (event.key === 'Escape') {
    location.hash = 'index';
  }
});

if (!location.hash) {
  history.replaceState(null, '', '#index');
}

route();
