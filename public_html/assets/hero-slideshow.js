(() => {
  const hero = document.querySelector('.hero');
  if (!hero) return;

  const slides = [...hero.querySelectorAll('.hero-city')];
  if (slides.length < 2) return;

  const previous = hero.querySelector('.hero-slide-control.previous');
  const next = hero.querySelector('.hero-slide-control.next');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  let timer;

  function show(index) {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, position) => {
      slide.classList.toggle('is-active', position === current);
    });
    previous.setAttribute('aria-label', `Предыдущий фон: ${slides[(current - 1 + slides.length) % slides.length].dataset.city}`);
    next.setAttribute('aria-label', `Следующий фон: ${slides[(current + 1) % slides.length].dataset.city}`);
  }

  function restart() {
    window.clearInterval(timer);
    if (!document.hidden && !reducedMotion.matches) {
      timer = window.setInterval(() => show(current + 1), 5000);
    }
  }

  previous.addEventListener('click', () => { show(current - 1); restart(); });
  next.addEventListener('click', () => { show(current + 1); restart(); });
  document.addEventListener('visibilitychange', restart);
  reducedMotion.addEventListener('change', restart);
  show(0);
  hero.classList.add('has-slideshow');
  restart();
})();
