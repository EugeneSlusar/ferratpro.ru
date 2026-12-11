(() => {
  const form = document.querySelector('#catalog-filters');
  const query = document.querySelector('#catalog-query');
  const category = document.querySelector('#catalog-category');
  const vehicle = document.querySelector('#catalog-vehicle');
  const sort = document.querySelector('#catalog-sort');
  const grid = document.querySelector('#catalog-grid');
  const count = document.querySelector('#catalog-count');
  const notice = document.querySelector('#catalog-notice');
  const more = document.querySelector('#catalog-more');
  const sections = document.querySelector('#catalog-sections');
  const toggle = document.querySelector('#catalog-filter-toggle');
  const close = document.querySelector('#catalog-filter-close');
  const apply = document.querySelector('#catalog-filter-apply');
  const PAGE_SIZE = 24;
  const isCategoryPage = document.body.dataset.categoryPage === 'true';
  const catalog = window.FerratCatalog;
  const normalize = value => String(value || '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[×xх]/g, 'х').trim();
  const stem = value => value
    .replace(/[ьъ]$/, '')
    .replace(/(ами|ями|ого|ому|ыми|ими|ая|ые|ых|ой|ей|ов|ам|ям|ах|ях|а|ы|и|е|у|ю|я|о)$/, '');
  const LATIN_ALIASES = {
    lada: 'лада', vaz: 'ваз', vesta: 'веста', granta: 'гранта', priora: 'приора',
    kalina: 'калина', largus: 'ларгус', xray: 'икс рей', niva: 'нива', chevrolet: 'шевроле',
  };
  const cyrillicAliases = value => {
    let result = value;
    for (const [latin, cyrillic] of Object.entries(LATIN_ALIASES)) {
      result = result.replace(new RegExp(latin, 'gi'), cyrillic);
    }
    return result;
  };
  const modelName = code => catalog.modelName(code);
  const state = { products: [], filtered: [], visible: PAGE_SIZE, unavailable: false };
  let queryTimer;

  function option(select, value, label) {
    select.add(new Option(label, value));
  }

  function productUrl(product) {
    return 'product.html?id=' + encodeURIComponent(product.id);
  }

  function categoryUrl(name) {
    return 'category.html?category=' + encodeURIComponent(name);
  }

  function card(product) {
    const article = document.createElement('article');
    article.className = 'review-card product-card';
    article.dataset.productId = product.id;
    article.dataset.adminEditable = product.source === 'ozon' ? '0' : '1';

    const media = document.createElement('a');
    media.className = 'review-visual';
    media.href = productUrl(product);
    media.setAttribute('aria-label', 'Открыть товар: ' + product.name);
    if (product.images.length) {
      media.classList.add('has-photo');
      const image = document.createElement('img');
      image.src = product.images[0];
      image.alt = product.name;
      image.loading = 'lazy';
      media.append(image);
      if (product.images.length > 1) {
        const photos = document.createElement('span');
        photos.className = 'photo-count';
        photos.textContent = product.images.length + ' фото';
        media.append(photos);
      }
    } else {
      media.dataset.kind = /гофр/i.test(product.category) ? 'flex' :
        /глушител|резонатор/i.test(product.category) ? 'muffler' :
        /пламегасител|катализатор/i.test(product.category) ? 'core' : 'part';
      const shape = document.createElement('img');
      shape.className = 'category-image';
      shape.src = 'assets/visual/category-exhaust.webp?v=e9c2e8381847';
      shape.alt = '';
      shape.loading = 'lazy';
      const placeholder = document.createElement('small');
      placeholder.textContent = 'Фото товара ожидается';
      media.append(shape, placeholder);
    }

    const body = document.createElement('div');
    body.className = 'review-body';

    const categoryLink = document.createElement('a');
    categoryLink.className = 'article';
    categoryLink.href = categoryUrl(product.category);
    categoryLink.textContent = product.category;

    const title = document.createElement('h2');
    const titleLink = document.createElement('a');
    titleLink.href = productUrl(product);
    titleLink.textContent = product.name;
    titleLink.title = product.name;
    titleLink.dataset.adminField = 'name';
    title.append(titleLink);

    const sku = document.createElement('p');
    sku.className = 'card-sku';
    sku.textContent = product.sku ? 'Артикул: ' + product.sku : 'Артикул уточняется';

    const fit = document.createElement('p');
    fit.className = 'card-meta';
    fit.textContent = product.vehicles.length
      ? 'Применимость: ' + product.vehicles.map(modelName).join(', ')
      : 'Применимость уточняется';
    fit.title = fit.textContent;

    const dimensions = document.createElement('p');
    dimensions.className = 'card-meta';
    dimensions.textContent = product.dimensions.length ? product.dimensions.join(' · ') : 'Размеры уточняются';
    dimensions.title = dimensions.textContent;

    const price = document.createElement('div');
    price.className = 'card-price';
    const amount = document.createElement('strong');
    amount.textContent = catalog.money(product.price_rub);
    amount.dataset.adminField = 'price';
    const priceNote = document.createElement('small');
    priceNote.textContent = product.price_is_demo ? 'тестовая цена' : 'цена FerratPro';
    price.append(amount, priceNote);

    const actions = document.createElement('div');
    actions.className = 'card-actions';
    const cartButton = document.createElement('button');
    cartButton.type = 'button';
    cartButton.className = 'card-cart';
    cartButton.dataset.addToCart = product.id;
    cartButton.textContent = 'В корзину';
    const details = document.createElement('a');
    details.className = 'card-link';
    details.href = productUrl(product);
    details.textContent = 'Подробнее →';
    actions.append(cartButton, details);

    body.append(categoryLink, title, sku, fit, dimensions);
    if (!product.approved && !product.marketplace) {
      const status = document.createElement('span');
      status.className = 'review-status';
      status.textContent = 'На согласовании';
      body.append(status);
    }
    body.append(price, actions);
    if (product.ozonUrl) {
      const ozon = document.createElement('a');
      ozon.className = 'ozon-link';
      ozon.href = product.ozonUrl;
      ozon.target = '_blank';
      ozon.rel = 'noopener';
      ozon.textContent = 'На Ozon ↗';
      body.append(ozon);
    }

    article.append(media, body);
    return article;
  }

  function renderSections() {
    if (!sections) return;
    const byCategory = new Map();
    for (const product of state.products) {
      byCategory.set(product.category, (byCategory.get(product.category) || 0) + 1);
    }
    const active = isCategoryPage ? category.value : '';
    sections.replaceChildren(...[...byCategory.entries()]
      .sort((a, b) => a[0].localeCompare(b[0], 'ru'))
      .map(([name, total]) => {
        const link = document.createElement('a');
        link.className = 'category-chip';
        link.href = categoryUrl(name);
        if (name === active) {
          link.classList.add('is-active');
          link.setAttribute('aria-current', 'page');
        }
        link.textContent = name;
        const amount = document.createElement('span');
        amount.textContent = catalog.number(total);
        link.append(amount);
        return link;
      }));
  }

  function syncUrl(mode = 'replace') {
    const params = new URLSearchParams();
    if (query.value.trim()) params.set('q', query.value.trim());
    if (category.value) params.set('category', category.value);
    if (vehicle.value) params.set('vehicle', vehicle.value);
    if (sort.value && sort.value !== 'name') params.set('sort', sort.value);
    if (state.visible > PAGE_SIZE) params.set('visible', String(state.visible));
    const url = location.pathname + (params.toString() ? '?' + params.toString() : '');
    history[mode + 'State'](null, '', url);
  }

  function updateFilterLabel() {
    if (!toggle) return;
    const active = [
      query.value.trim(),
      vehicle.value,
      !isCategoryPage && category.value ? category.value : '',
      sort.value !== 'name' ? sort.value : '',
    ].filter(Boolean).length;
    toggle.textContent = active ? 'Фильтры · ' + active : 'Фильтры';
  }

  function render() {
    const page = state.filtered.slice(0, state.visible);
    window.FerratReveal?.unobserve(grid);
    if (!page.length) {
      const empty = document.createElement('p');
      empty.className = 'catalog-empty';
      empty.textContent = 'По выбранным условиям товары не найдены. Сбросьте фильтры или измените запрос.';
      grid.replaceChildren(empty);
    } else {
      grid.replaceChildren(...page.map(card));
      window.FerratReveal?.observe(grid, '.review-card');
    }
    count.textContent = `Найдено ${state.filtered.length} · Показано ${page.length}`;
    more.hidden = state.visible >= state.filtered.length;
    if (apply) apply.textContent = `Показать ${state.filtered.length}`;
    updateFilterLabel();
  }

  function sortProducts(products) {
    const grouped = [...products];
    if (sort.value === 'price-asc') grouped.sort((a, b) => a.price_rub - b.price_rub);
    else if (sort.value === 'price-desc') grouped.sort((a, b) => b.price_rub - a.price_rub);
    else if (sort.value === 'category') grouped.sort((a, b) => a.category.localeCompare(b.category, 'ru') || a.name.localeCompare(b.name, 'ru'));
    else grouped.sort((a, b) => a.name.localeCompare(b.name, 'ru'));
    return grouped;
  }

  function applyFilters({ updateUrl = true, mode = 'replace', resetVisible = true } = {}) {
    const term = normalize(query.value);
    const tokens = term.split(/\s+/).filter(Boolean).map(stem);
    const filtered = state.products.filter(product => {
      if (category.value && product.category !== category.value) return false;
      if (vehicle.value && !product.vehicles.includes(vehicle.value)) return false;
      if (!tokens.length) return true;
      const base = [
        product.name, product.category, product.vehicles.map(modelName).join(' '),
        product.dimensions.join(' '), product.specs.map(spec => spec.join(' ')).join(' '),
      ].join(' ');
      const haystack = normalize(base) + ' ' + normalize(cyrillicAliases(base));
      return tokens.every(token => haystack.includes(token));
    });
    state.filtered = sortProducts(filtered);
    if (resetVisible) state.visible = PAGE_SIZE;
    render();
    if (updateUrl) syncUrl(mode);
  }

  function readParams() {
    const params = new URLSearchParams(location.search);
    const visible = Number(params.get('visible'));
    return {
      q: params.get('q') || '',
      category: params.get('category') || '',
      vehicle: params.get('vehicle') || '',
      sort: params.get('sort') || 'name',
      visible: Number.isInteger(visible) && visible > PAGE_SIZE ? Math.min(visible, 500) : PAGE_SIZE,
    };
  }

  function openFilters() {
    if (!form || !toggle) return;
    form.classList.add('is-open');
    document.body.classList.add('filters-open');
    toggle.setAttribute('aria-expanded', 'true');
    close?.focus();
  }

  function closeFilters() {
    if (!form || !toggle) return;
    form.classList.remove('is-open');
    document.body.classList.remove('filters-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  }

  function setCategoryHeading(name) {
    if (!isCategoryPage) return;
    const heading = document.querySelector('#category-heading');
    const description = document.querySelector('#category-description');
    const info = catalog.categoryInfo(name);
    if (heading) heading.textContent = info.name;
    if (description) description.textContent = info.description;
    document.title = info.name + ' — FerratPro';
  }

  function showCategoryMissing() {
    const heading = document.querySelector('#category-heading');
    const description = document.querySelector('#category-description');
    document.title = 'Раздел не найден — FerratPro';
    if (heading) heading.textContent = 'Раздел не найден';
    if (description) description.textContent = 'Выберите существующий раздел в общем каталоге.';
    if (count) count.textContent = 'Позиции не найдены.';
    if (grid) {
      const empty = document.createElement('p');
      empty.className = 'catalog-empty';
      empty.textContent = 'Такого раздела нет в каталоге. Откройте общий каталог и выберите раздел из списка.';
      grid.replaceChildren(empty);
    }
    if (form) form.hidden = true;
    if (more) more.hidden = true;
  }

  async function start() {
    const initial = readParams();
    query.value = initial.q;
    vehicle.value = initial.vehicle;
    sort.value = initial.sort;
    state.visible = initial.visible;

    try {
      state.products = await catalog.loadProducts();
    } catch {
      state.products = (window.FERRAT_PRODUCTS || []).map(catalog.normalizeProduct);
      state.unavailable = true;
      if (notice) {
        notice.hidden = false;
        notice.textContent = 'Основная база временно недоступна. Показаны товары, доступные на Ozon.';
      }
    }

    for (const name of [...new Set(state.products.map(product => product.category))].sort((a, b) => a.localeCompare(b, 'ru'))) {
      option(category, name, name);
    }
    for (const code of [...new Set(state.products.flatMap(product => product.vehicles))].sort((a, b) => modelName(a).localeCompare(modelName(b), 'ru'))) {
      option(vehicle, code, modelName(code));
    }

    if (isCategoryPage) {
      const selected = initial.category;
      if (!selected || !state.products.some(product => product.category === selected)) {
        showCategoryMissing();
        renderSections();
        return;
      }
      category.value = selected;
      setCategoryHeading(selected);
    } else if (initial.category && [...category.options].some(option => option.value === initial.category)) {
      category.value = initial.category;
    }

    if ([...vehicle.options].some(option => option.value === initial.vehicle)) {
      vehicle.value = initial.vehicle;
    }
    if ([...sort.options].some(option => option.value === initial.sort)) {
      sort.value = initial.sort;
    }

    renderSections();
    applyFilters({ updateUrl: false, resetVisible: false });
  }

  query.addEventListener('input', () => {
    clearTimeout(queryTimer);
    queryTimer = setTimeout(() => applyFilters({ updateUrl: true, mode: 'replace' }), 180);
  });

  category.addEventListener('change', () => {
    const params = new URLSearchParams();
    if (query.value.trim()) params.set('q', query.value.trim());
    if (vehicle.value) params.set('vehicle', vehicle.value);
    if (sort.value !== 'name') params.set('sort', sort.value);
    if (category.value) params.set('category', category.value);
    const target = category.value ? 'category.html' : 'catalog.html';
    location.href = target + (params.toString() ? '?' + params.toString() : '');
  });

  vehicle.addEventListener('change', () => applyFilters({ updateUrl: true, mode: 'push' }));
  sort.addEventListener('change', () => applyFilters({ updateUrl: true, mode: 'push' }));

  form.addEventListener('reset', event => {
    event.preventDefault();
    query.value = '';
    vehicle.value = '';
    sort.value = 'name';
    state.visible = PAGE_SIZE;
    applyFilters({ updateUrl: true, mode: 'replace' });
    closeFilters();
  });

  more.addEventListener('click', () => {
    state.visible += PAGE_SIZE;
    render();
    syncUrl('replace');
  });

  toggle?.addEventListener('click', openFilters);
  close?.addEventListener('click', closeFilters);
  apply?.addEventListener('click', () => {
    clearTimeout(queryTimer);
    applyFilters({ updateUrl: true, mode: 'replace' });
    closeFilters();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && form.classList.contains('is-open')) closeFilters();
  });

  grid.addEventListener('click', event => {
    const button = event.target.closest('[data-add-to-cart]');
    if (!button) return;
    const added = catalog.addToCart(button.dataset.addToCart, 1);
    if (added === null) {
      button.textContent = 'Не удалось';
    } else {
      button.textContent = 'Добавлено ✓';
      button.classList.add('is-added');
    }
    setTimeout(() => {
      button.textContent = 'В корзину';
      button.classList.remove('is-added');
    }, 1400);
  });

  window.addEventListener('popstate', () => {
    const next = readParams();
    if (isCategoryPage && next.category && next.category !== category.value) {
      if (!state.products.some(product => product.category === next.category)) return;
      category.value = next.category;
      setCategoryHeading(next.category);
    }
    query.value = next.q;
    if ([...vehicle.options].some(option => option.value === next.vehicle)) vehicle.value = next.vehicle;
    if ([...sort.options].some(option => option.value === next.sort)) sort.value = next.sort;
    state.visible = next.visible;
    applyFilters({ updateUrl: false, resetVisible: false });
  });

  start();
})();
