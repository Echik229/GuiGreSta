/**
 * Тихая страница — плавные переходы между главной и остальными страницами с последовательным заполнением/опустошением против часовой стрелки
 */

document.addEventListener('DOMContentLoaded', () => {
  const largeFan = document.getElementById('large-fan');
  const quoteContainer = document.getElementById('quote-container');

  // В «Книгах» веер остаётся в шапке.
  const booksFan = !largeFan && quoteContainer && document.getElementById('fan');
  const animateBooks = booksFan && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let entering, exiting;
  let leaving = false;

  if (animateBooks) {
    const showBooks = () => {
      exiting?.cancel();
      leaving = false;
      animateFanProgress(booksFan, 0, 1, 1000, null, () => leaving);
      entering = quoteContainer.animate([{opacity: 0}, {opacity: 1}], {
        duration: 800, delay: 300, easing: 'ease', fill: 'backwards'
      });
    };
    showBooks();
    window.addEventListener('pageshow', event => {
      if (event.persisted) showBooks();
    });
  }

  // --- ОБРАТНЫЙ ПЕРЕХОД (с другой страницы на главную при клике на веер в шапке) ---
  const animDataStr = sessionStorage.getItem('anim_from_rect');
  if (animDataStr && largeFan) {
    sessionStorage.removeItem('anim_from_rect');
    const startRect = JSON.parse(animDataStr);

    // Инициализируем большой веер в пустом состоянии
    initLargeFanState(false);

    if (quoteContainer) quoteContainer.style.opacity = '0';

    const targetRect = largeFan.getBoundingClientRect();

    const deltaX = startRect.left - targetRect.left;
    const deltaY = startRect.top - targetRect.top;
    const scaleX = startRect.width / targetRect.width;
    const scaleY = startRect.height / targetRect.height;

    largeFan.style.transformOrigin = 'top left';
    largeFan.style.transform = `translate(${deltaX}px, ${deltaY}px) scale(${scaleX}, ${scaleY})`;

    requestAnimationFrame(() => {
      const anim = largeFan.animate([
        { transform: `translate(${deltaX}px, ${deltaY}px) scale(${scaleX}, ${scaleY})`, opacity: 0.9 },
        { transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1 }
      ], {
        duration: 450,
        easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
        fill: 'forwards'
      });

      // Заполняем веер против часовой стрелки в процессе полета
      animateFanProgress(largeFan, 0, 1, 400);

      if (quoteContainer) {
        quoteContainer.style.transition = 'opacity 0.5s ease 0.2s';
        quoteContainer.style.opacity = '1';
      }

      anim.onfinish = () => {
        largeFan.style.transform = '';
      };
    });
  } else if (largeFan) {
    // --- ПЕРВОЕ ОТКРЫТИЕ / ПЕРЕЗАГРУЗКА ГЛАВНОЙ СТРАНИЦЫ ---
    if (quoteContainer) {
      quoteContainer.style.opacity = '0';
    }

    animateFanProgress(largeFan, 0, 1, 1000);

    if (quoteContainer) {
      quoteContainer.style.transition = 'opacity 0.8s ease 0.3s';
      quoteContainer.style.opacity = '1';
    }
  }

  // --- ЕДИНЫЙ ГЛОБАЛЬНЫЙ ОБРАБОТЧИК КЛИКОВ ДЛЯ АНИМАЦИИ ПЕРЕХОДОВ ---
  document.addEventListener('click', (e) => {
    // 1. Прямой переход с главной на другую страницу
    const link = e.target.closest('a');
    if (booksFan && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)) return;
    if (animateBooks && link?.matches('#nav-poems, .mark')) {
      e.preventDefault();
      if (leaving) return;
      leaving = true;
      const opacity = getComputedStyle(quoteContainer).opacity;
      entering.cancel();
      exiting = quoteContainer.animate([{opacity}, {opacity: 0}], {
        duration: 200, easing: 'ease', fill: 'forwards'
      });
      animateFanProgress(booksFan, 1, 0, 400, () => {
        if (link.matches('.mark')) {
          const rect = booksFan.getBoundingClientRect();
          sessionStorage.setItem('anim_from_rect', JSON.stringify(rect));
        }
        location.href = link.href;
      });
      return;
    }
    if (link) {
      const href = link.getAttribute('href');
      if (href && !href.startsWith('#') && !href.startsWith('javascript') && href !== 'index.html' && href !== './index.html' && largeFan && largeFan.getBoundingClientRect().top >= 0) {
        e.preventDefault();

        if (quoteContainer) {
          quoteContainer.style.transition = 'opacity 0.2s ease';
          quoteContainer.style.opacity = '0';
        }

        // Опустошаем веер против часовой стрелки во время ухода
        animateFanProgress(largeFan, 1, 0, 400);

        const startRect = largeFan.getBoundingClientRect();
        document.body.appendChild(largeFan);
        largeFan.style.position = 'fixed';
        largeFan.style.left = startRect.left + 'px';
        largeFan.style.top = startRect.top + 'px';
        largeFan.style.margin = '0';
        largeFan.style.zIndex = '99999';

        // Измеряем скрытый веер с отступами и размером целевого оглавления.
        const toPoems = link.id === 'nav-poems';
        if (toPoems) document.body.classList.add('poems-index');
        const targetRect = document.getElementById('fan').getBoundingClientRect();
        if (toPoems) document.body.classList.remove('poems-index');

        const deltaX = targetRect.left - startRect.left;
        const deltaY = targetRect.top - startRect.top;
        const scaleX = targetRect.width / startRect.width;
        const scaleY = targetRect.height / startRect.height;

        largeFan.style.transformOrigin = 'top left';

        const anim = largeFan.animate([
          { transform: 'translate(0px, 0px) scale(1, 1)', opacity: 1 },
          { transform: `translate(${deltaX}px, ${deltaY}px) scale(${scaleX}, ${scaleY})`, opacity: 1 }
        ], {
          duration: 450,
          easing: 'cubic-bezier(0.25, 1, 0.5, 1)',
          fill: 'forwards'
        });

        anim.onfinish = () => {
          window.location.href = href;
        };
        return;
      }
    }

    // 2. Обратный переход с любой страницы на главную по клику на логотип-веер в шапке
    const mark = e.target.closest('.mark');
    if (mark) {
      const href = mark.getAttribute('href');
      if (href && (href === 'index.html' || href === './index.html')) {
        const fanSvg = mark.querySelector('svg');
        if (fanSvg && !location.pathname.endsWith('index.html') && !location.pathname.endsWith('/')) {
          e.preventDefault();
          const rect = fanSvg.getBoundingClientRect();
          sessionStorage.setItem('anim_from_rect', JSON.stringify({
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height
          }));
          window.location.href = href;
        }
      }
    }
  });
});

function initLargeFanState(filled) {
  const largeFanElement = document.getElementById('large-fan');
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
      const cls = filled ? 'on' : '';
      svgContent += `<line class="${cls}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
    }
  }
  const floorCls = filled ? 'floor on' : 'floor';
  svgContent += `<line class="${floorCls}" x1="12" y1="31" x2="48" y2="31"/>`;
  largeFanElement.innerHTML = svgContent;
}

function getOrderedRays(svgElement) {
  const cx = 30, cy = 28, step = 8, gap = 22, span = 4 * step;
  const totalSpan = 3 * span + 2 * gap;
  const startAngle = 90 - totalSpan / 2;

  const raysData = [];
  let index = 0;
  for (let group = 0; group < 3; group++) {
    for (let i = 0; i < 5; i++) {
      const angle = startAngle + group * (span + gap) + i * step;
      raysData.push({ angle, index });
      index++;
    }
  }
  // Сортируем по углу по возрастанию (против часовой стрелки)
  raysData.sort((a, b) => a.angle - b.angle);

  const domRays = svgElement.querySelectorAll('line:not(.floor)');
  return raysData.map(d => domRays[d.index]);
}

function animateFanProgress(svgElement, fromFilled, toFilled, duration, onComplete, cancelled) {
  const rays = getOrderedRays(svgElement);
  const floorLine = svgElement.querySelector('.floor');
  const totalRays = rays.length;

  const startTime = performance.now();

  function frame(now) {
    if (cancelled?.()) return;
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / duration);
    const eased = 1 - Math.pow(1 - progress, 3);

    const currentFilled = fromFilled + (toFilled - fromFilled) * eased;
    const activeCount = Math.round(currentFilled * totalRays);

    rays.forEach((ray, i) => {
      ray.classList.toggle('on', i < activeCount);
    });

    if (floorLine) {
      floorLine.classList.toggle('on', currentFilled > 0.95);
    }

    if (progress < 1) {
      requestAnimationFrame(frame);
    } else {
      if (onComplete) onComplete();
    }
  }

  requestAnimationFrame(frame);
}
