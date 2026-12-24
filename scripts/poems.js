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

function setupDesktopIndex() {
  const desktop = matchMedia('(min-width: 1024px)');
  const groups = [...appContainer.querySelectorAll('h2')].map(heading => ({
    heading,
    year: heading.lastElementChild.textContent,
    items: [...heading.nextElementSibling.children],
    count: heading.firstElementChild.textContent
  }));
  const nav = document.createElement('nav');
  nav.className = 'index-nav';
  nav.setAttribute('aria-label', 'Годы и поиск');
  nav.innerHTML = groups.map(({year}) => `<a href="#${year}">${year}</a>`).join('') + `
    <input type="search" aria-label="Поиск по названию или номеру" placeholder="Название или номер" hidden>
    <button aria-label="Поиск по стихам" aria-expanded="false">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true">
        <circle cx="10" cy="10" r="7"/><path d="M15 15l7 7"/>
      </svg>
    </button>`;
  const input = nav.querySelector('input');
  const button = nav.querySelector('button');
  const empty = document.createElement('p');
  empty.className = 'legend';
  empty.setAttribute('role', 'status');
  empty.textContent = 'Ничего не найдено';
  const legend = appContainer.querySelector('.legend');

  function update() {
    const query = input.value.trim().toLowerCase();
    const selected = groups.find(group => '#' + group.year === location.hash) || groups[0];
    let total = 0;
    groups.forEach((group, i) => {
      const active = selected === group && !query;
      if (active) nav.children[i].setAttribute('aria-current', 'true');
      else nav.children[i].removeAttribute('aria-current');
      let matches = 0;
      for (const item of group.items) {
        const title = item.querySelector('.t')?.textContent;
        const number = item.querySelector('.n').textContent;
        item.hidden = !!query && !(title && (title.toLowerCase().includes(query) || number === query));
        if (!item.hidden && title) matches++;
      }
      const visible = !desktop.matches || (query ? matches > 0 : active);
      group.heading.hidden = group.heading.nextElementSibling.hidden = !visible;
      group.heading.firstElementChild.textContent = query ? matches : group.count;
      if (visible) total += matches;
    });
    empty.hidden = total > 0;
    legend.hidden = !total;
    handleScrollProgress();
  }

  function toggleSearch(open) {
    input.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    if (open) input.focus();
    else input.value = '';
    update();
  }

  button.onclick = () => toggleSearch(input.hidden);
  input.oninput = update;
  input.onkeydown = event => {
    if (event.key === 'Escape') {
      toggleSearch(false);
      button.focus();
    }
  };
  nav.onclick = event => {
    if (event.target.closest('a')) toggleSearch(false);
  };
  window.addEventListener('hashchange', update);
  function syncLayout() {
    if (desktop.matches) {
      appContainer.querySelector('.meta').after(nav, empty);
    } else {
      nav.remove();
      empty.remove();
    }
    toggleSearch(false);
  }
  desktop.addEventListener('change', syncLayout);
  syncLayout();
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
    setupDesktopIndex();
  }
  document.title = 'Стихи · Тихая страница';
  scrollTo(0, 0);
  handleScrollProgress();
}

initPoems();
