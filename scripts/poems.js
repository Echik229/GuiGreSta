/**
 * Тихая страница — логика списка стихов (poems.html)
 */

const appContainer = $('#app');

function renderIndexView() {
  const yearsGroups = {};
  poemsList.forEach((poem, index) => {
    const year = poem.d.slice(0, 4);
    (yearsGroups[year] = yearsGroups[year] || []).push(index);
  });

  let html = `<div class="view idx"><p class="meta">Стихи · № 1–${poemsList[poemsList.length - 1].number}</p>`;
  for (const year in yearsGroups) {
    html += `<h2><span>${yearsGroups[year].length}</span><span>${year}</span></h2><ol>`;
    yearsGroups[year].forEach((index) => {
      const poem = poemsList[index];
      const previous = poemsList[index - 1];
      for (let n = previous ? previous.number + 1 : 1; n < poem.number; n++) {
        html += `<li><span class="n">${n}.</span></li>`;
      }
      const markedSymbol = poem.m ? '<span class="h" aria-label="отмечено автором">♡</span>' : '';
      const shortDate = poem.d2 ? formatPoemDateRange(poem.d, poem.d2, false) : formatPoemDate(poem.d).replace(/ \d{4}$/, '');
      html += `<li><a href="reader.html?v=67-1&p=${poem.number}"><span class="n">${poem.number}</span><span class="t">${esc(poem.t)}${markedSymbol}</span><span class="d">${shortDate}</span></a></li>`;
    });
    html += '</ol>';
  }
  html += '<p class="legend">♡ — стихи, отмеченные автором</p></div>';
  return html;
}

async function initPoems() {
  if (appContainer) {
    appContainer.innerHTML = '<div class="view"><p class="loading">загружается…</p></div>';
  }
  try {
    await loadPoemsList();
  } catch (err) {
    showLoadError(err.message);
    return;
  }
  if (appContainer) {
    appContainer.innerHTML = renderIndexView();
  }
  document.title = 'Стихи · Тихая страница';
  scrollTo(0, 0);
  handleScrollProgress();
}

initPoems();
