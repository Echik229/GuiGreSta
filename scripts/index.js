/**
 * Тихая страница — логика главной страницы (index.html)
 */

const appContainer = $('#app');
const largeFanElement = $('#large-fan');
const quoteContainer = $('#quote-container');

function initLargeFan() {
  if (!largeFanElement) return;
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
      svgContent += `<line class="on" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    }
  }
  svgContent += `<line class="floor on" x1="12" y1="31" x2="48" y2="31"/>`;
  largeFanElement.innerHTML = svgContent;
}

// Внутри секции три дефиса разделяют цитаты, а последняя строка с тире задаёт подпись.
function parseQuotes(markdown) {
  const blocks = markdown.split(/\n\s*---\s*\n/);
  const quotes = [];
  blocks.forEach(block => {
    const lines = block.trim().split(/\r?\n/).map(l => l.replace(/^>\s*/, '').trim()).filter(Boolean);
    if (!lines.length) return;

    let textLines = [...lines];
    let author = '';

    const lastLine = lines[lines.length - 1];
    if (lastLine.startsWith('—') && lines.length > 1) {
      textLines.pop();
      author = lastLine;
    }

    quotes.push({
      text: textLines.join(' '),
      author: author
    });
  });
  return quotes;
}

async function loadAndDisplayQuote() {
  try {
    const response = await fetch('./quotes.md', { cache: 'no-cache' });
    if (!response.ok) throw new Error('quotes.md: HTTP ' + response.status);
    // Маркеры тем остаются в нечётных элементах массива, за каждым идёт текст секции.
    const text = await response.text();
    const sections = { dark: [], light: [] };
    const parts = text.split(/^\/\/(dark|light)[ \t]*\r?$/m);
    for (let i = 1; i < parts.length; i += 2) {
      sections[parts[i]] = parseQuotes(parts[i + 1]).map(quote => {
        const item = document.createElement('div');
        item.innerHTML = `<p>${esc(quote.text)}</p>` +
          (quote.author ? `<cite>${esc(quote.author)}</cite>` : '');
        quoteContainer.append(item);
        return item;
      });
    }

    const system = matchMedia('(prefers-color-scheme: dark)');
    let active;
    // Меняем видимую цитату в общей ячейке, чтобы веер сохранял положение.
    function updateQuote() {
      const theme = document.documentElement.dataset.theme || (system.matches ? 'dark' : 'light');
      const quotes = sections[theme];
      active?.classList.remove('selected');
      active = quotes[Math.floor(Math.random() * quotes.length)];
      active?.classList.add('selected');
    }

    updateQuote();
    new MutationObserver(updateQuote).observe(document.documentElement, {
      attributeFilter: ['data-theme']
    });
    system.addEventListener('change', () => {
      if (!document.documentElement.dataset.theme) updateQuote();
    });
  } catch (err) {
    quoteContainer.innerHTML = `<p class="loading">Не удалось загрузить цитату</p>`;
  }
}

async function initIndex() {
  initLargeFan();
  loadAndDisplayQuote();
  // Предзагрузка оглавления в фон, чтобы переход был мгновенным
  loadPoemsList().catch(() => {});
  scrollTo(0, 0);
}

initIndex();
