(() => {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches || !('IntersectionObserver' in window)) return;

  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-visible');
      observer.unobserve(entry.target);
    }
  }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

  function observe(container, selector) {
    for (const element of container.querySelectorAll(selector)) {
      if (element.classList.contains('scroll-reveal')) continue;
      element.classList.add('scroll-reveal');
      observer.observe(element);
    }
  }

  // Sections remain visible without JavaScript or IntersectionObserver.
  observe(document, 'main > section:not(.hero) > .eyebrow, main > section:not(.hero) > h2, main > section:not(.hero) > p:not(.eyebrow), .selection form, .catalog-filters, .catalog-results > p, .support-section > div, .steps > div, .wholesale > .button, .contacts > div, .home-categories > a, .home-models > a, .product-grid > article, .review-grid > article');

  // Re-rendered catalog cards need observing again; removed nodes are unobserved.
  window.FerratReveal = {
    observe(container, selector) { observe(container, selector); },
    unobserve(container) {
      for (const element of container.querySelectorAll('.scroll-reveal')) observer.unobserve(element);
    },
  };
  document.documentElement.classList.add('reveal-ready');
})();
