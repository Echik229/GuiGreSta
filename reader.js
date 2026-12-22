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
  const currentPoem = poemsList[poemNumber - 1];
  const prevPoem = poemsList[poemNumber - 2];
  const nextPoem = poemsList[poemNumber];

  if (!currentPoem) {
    showLoadError('Стихотворный номер не найден');
    return;
  }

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
        ${prevPoem ? `<a href="reader.html?p=${poemNumber - 1}" rel="prev"><small>← раньше</small>${esc(prevPoem.t)}</a>` : '<span></span>'}
        ${nextPoem ? `<a class="nx" href="reader.html?p=${poemNumber + 1}" rel="next"><small>позже →</small>${esc(nextPoem.t)}</a>` : ''}
      </div>
      <p class="back"><a href="index.html">(к оглавлению)</a></p>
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

  const poemNumber = getPoemNumberFromUrl();
  if (poemNumber >= 1 && poemNumber <= poemsList.length) {
    await renderPoemView(poemNumber);
  } else {
    showLoadError('Стихотворение с номером ' + poemNumber + ' не найдено');
  }
}

addEventListener('keydown', (event) => {
  const poemNumber = getPoemNumberFromUrl();
  if (event.metaKey || event.ctrlKey || event.altKey) return;

  if (event.key === 'ArrowLeft' && poemNumber > 1) {
    location.href = `reader.html?p=${poemNumber - 1}`;
  } else if (event.key === 'ArrowRight' && poemNumber < poemsList.length) {
    location.href = `reader.html?p=${poemNumber + 1}`;
  } else if (event.key === 'Escape') {
    location.href = 'index.html';
  }
});

initReader();
