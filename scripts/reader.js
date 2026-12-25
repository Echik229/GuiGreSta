/**
 * Тихая страница — логика читалки (reader.html)
 */

const appContainer = $('#app');

function getPoemNumberFromUrl() {
  const urlParams = new URLSearchParams(location.search);
  const pParam = urlParams.get('p') || urlParams.get('id');
  if (pParam) return parseInt(pParam, 10);

  const match = location.hash.match(/^#p?(\d+)$/);
  if (match) return parseInt(match[1], 10);

  return 1;
}

async function renderPoemView(poemNumber) {
  const index = poemsList.findIndex(poem => poem.number === poemNumber);
  const currentPoem = poemsList[index];
  const prevPoem = poemsList[index - 1];
  const nextPoem = poemsList[index + 1];

  if (!currentPoem) {
    showLoadError('Стихотворный номер не найден');
    return;
  }

  appContainer.innerHTML = `
    <article class="view">
      <p class="meta">${poemNumber} · ${esc(currentPoem.d2 ? formatPoemDateRange(currentPoem.d, currentPoem.d2) : formatPoemDate(currentPoem.d))}</p>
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

  const endNote = poemData.end || currentPoem.e;
  const poemBodyHtml = poemData.blocks.map(renderBlockHtml).join('');

  appContainer.innerHTML = `
    <article class="view">
      <p class="meta">${poemNumber} · ${esc(currentPoem.d2 ? formatPoemDateRange(currentPoem.d, currentPoem.d2) : formatPoemDate(currentPoem.d))}</p>
      <h1>${esc(poemData.title || currentPoem.t)}</h1>
      <div class="hair"></div>
      <div class="poem">${poemBodyHtml || '<p>…</p>'}</div>
      <p class="end dark-only" aria-hidden="true">…</p>
      ${endNote ? `<p class="endtitle">${renderInlineMarkdown(esc(endNote))}</p>` : ''}
      <div class="pn">
        ${prevPoem ? `<a href="reader.html?v=67-1&p=${prevPoem.number}" rel="prev"><small><span class="dark-only">← раньше</span><span class="light-only">← предыдущий лист</span></small>${esc(prevPoem.t)}</a>` : '<span></span>'}
        ${nextPoem ? `<a class="nx" href="reader.html?v=67-1&p=${nextPoem.number}" rel="next"><small><span class="dark-only">позже →</span><span class="light-only">следующий лист →</span></small>${esc(nextPoem.t)}</a>` : ''}
      </div>
      <p class="back"><a href="poems.html?v=67-1">(к оглавлению)</a></p>
    </article>
  `;

  document.title = (poemData.title || currentPoem.t) + ' · Тихая страница';
  scrollTo(0, 0);
  handleScrollProgress();
}

async function initReader() {
  if (appContainer) {
    appContainer.innerHTML = '<div class="view"><p class="loading">загружается…</p></div>';
  }
  try {
    await loadPoemsList();
  } catch (err) {
    showLoadError(err.message);
    return;
  }

  let number = getPoemNumberFromUrl();
  const hasNumber = n => poemsList.some(poem => poem.number === n);
  // При устаревшем оглавлении запросим свежую копию один раз.
  if ((number === 65 || number === 66) && !hasNumber(65) && !hasNumber(66)) {
    try {
      const response = await fetch(`./list.md?refresh=${Date.now()}`, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const text = await response.text();
      parsePoemsList(text);
      if (poemsList.length) store.set('cached_list_md', text);
    } catch {
      showLoadError('Не удалось обновить оглавление. Проверьте соединение и обновите страницу.');
      return;
    }
  }

  // Старое оглавление ссылалось на «Остров грез» как на 65-й стих.
  // Когда номер 65 займёт отдельный текст, он получит приоритет.
  if (number === 65 && !hasNumber(65) &&
      poemsList.some(poem => poem.number === 66 && poem.f === 'ostrov-grez.md')) {
    number = 66;
    history.replaceState(null, '', 'reader.html?v=67-1&p=66');
  }
  await renderPoemView(number);
}

addEventListener('keydown', (event) => {
  const poemNumber = getPoemNumberFromUrl();
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  const index = poemsList.findIndex(poem => poem.number === poemNumber);
  const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
  if (step && index >= 0 && poemsList[index + step]) {
    location.href = `reader.html?v=67-1&p=${poemsList[index + step].number}`;
  } else if (event.key === 'Escape') {
    location.href = 'poems.html';
  }
});

initReader();
