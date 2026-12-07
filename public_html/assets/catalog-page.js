(() => {
  const form = document.querySelector('#catalog-filters');
  const query = document.querySelector('#catalog-query');
  const category = document.querySelector('#catalog-category');
  const vehicle = document.querySelector('#catalog-vehicle');
  const grid = document.querySelector('#catalog-grid');
  const count = document.querySelector('#catalog-count');
  const more = document.querySelector('#catalog-more');
  const PAGE_SIZE = 24;
  const modelNames = {
    priora:'LADA Priora',kalina:'LADA Kalina',granta:'LADA Granta',vesta:'LADA Vesta',
    xray:'LADA XRAY',largus:'LADA Largus',oka:'Ока', 'niva-chevrolet':'Chevrolet Niva',
    'vis-2346':'ВИС-2346',
  };
  const modelName = code => modelNames[code] || code.replace(/^vaz-/, 'ВАЗ-').replace(/^niva-/, 'Нива ');
  const normalize = value => String(value || '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[×xх]/g, 'х').trim();
  let products = [];
  let filtered = [];
  let visible = PAGE_SIZE;

  function option(select, value, label) {
    select.add(new Option(label, value));
  }

  function card(product) {
    const article = document.createElement('article');
    article.className = 'review-card';
    const visual = document.createElement('div');
    visual.className = 'review-visual';
    visual.dataset.kind = /гофр/i.test(product.category) ? 'flex' :
      /глушител|резонатор/i.test(product.category) ? 'muffler' :
      /пламегасител|катализатор/i.test(product.category) ? 'core' : 'part';
    const shape = document.createElement('img');
    shape.className = 'category-image';
    shape.src = 'assets/visual/category-exhaust.webp?v=e9c2e8381847';
    shape.alt = '';
    shape.loading = 'lazy';
    const placeholder = document.createElement('small');
    placeholder.textContent = 'Схема категории · фото товара ожидается';
    visual.append(shape, placeholder);
    const body = document.createElement('div');
    body.className = 'review-body';
    const categoryText = document.createElement('p');
    categoryText.className = 'article';
    categoryText.textContent = product.category;
    const status = document.createElement('span');
    status.className = 'review-status';
    status.textContent = product.approved ? 'Подтверждён FerratPro' : 'На согласовании';
    const title = document.createElement('h2');
    title.textContent = product.name;
    const fit = document.createElement('p');
    fit.textContent = product.vehicles.length
      ? 'Предварительная применимость: ' + product.vehicles.map(modelName).join(', ')
      : 'Применимость уточняется';
    const dimensions = document.createElement('p');
    dimensions.textContent = product.dimensions.length ? product.dimensions.join(' · ') : 'Размеры уточняются';
    const price = document.createElement('p');
    price.className = 'review-price';
    price.textContent = product.price_rub != null
      ? new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2 }).format(product.price_rub)
      : 'Цена уточняется';
    const button = document.createElement('a');
    button.className = 'review-link';
    button.href = 'product.html?id=' + encodeURIComponent(product.id);
    button.textContent = 'Подробнее о товаре →';
    body.append(categoryText, title, fit, dimensions, status, price, button);
    article.append(visual, body);
    return article;
  }

  function render() {
    const page = filtered.slice(0, visible);
    window.FerratReveal?.unobserve(grid);
    grid.replaceChildren(...page.map(card));
    window.FerratReveal?.observe(grid, '.review-card');
    count.textContent = `Найдено ${filtered.length} · Показано ${page.length}`;
    more.hidden = visible >= filtered.length;
  }

  function applyFilters() {
    const term = normalize(query.value);
    filtered = products.filter(product => {
      if (category.value && product.category !== category.value) return false;
      if (vehicle.value && !product.vehicles.includes(vehicle.value)) return false;
      return !term || normalize([
        product.name, product.category, product.vehicles.map(modelName).join(' '),
        product.dimensions.join(' '), product.specs.map(spec => spec.join(' ')).join(' '),
      ].join(' ')).includes(term);
    });
    visible = PAGE_SIZE;
    render();
  }

  query.addEventListener('input', applyFilters);
  category.addEventListener('change', () => {
    if (document.body.dataset.categoryPage) {
      location.href = category.value ? 'category.html?category=' + encodeURIComponent(category.value) : 'catalog.html';
      return;
    }
    applyFilters();
  });
  vehicle.addEventListener('change', applyFilters);
  form.addEventListener('reset', event => {
    if (document.body.dataset.categoryPage) {
      event.preventDefault();
      query.value = '';
      vehicle.value = '';
      applyFilters();
      return;
    }
    setTimeout(applyFilters, 0);
  });
  more.addEventListener('click', () => { visible += PAGE_SIZE; render(); });

  fetch('api/catalog.php')
    .then(response => { if (!response.ok) throw new Error('Не удалось получить каталог'); return response.json(); })
    .then(data => {
      if (!Array.isArray(data)) throw new Error('Некорректные данные каталога');
      products = data;
      for (const name of [...new Set(products.map(product => product.category))].sort((a,b) => a.localeCompare(b, 'ru'))) {
        option(category, name, name);
      }
      for (const code of [...new Set(products.flatMap(product => product.vehicles))].sort((a,b) => modelName(a).localeCompare(modelName(b), 'ru'))) {
        option(vehicle, code, modelName(code));
      }
      const params = new URLSearchParams(location.search);
      if (document.body.dataset.categoryPage) {
        const selected = params.get('category');
        if (!selected || !products.some(product => product.category === selected)) {
          document.querySelector('#category-heading').textContent = 'Раздел не найден';
          document.querySelector('#category-description').textContent = 'Выберите категорию в общем каталоге.';
          count.textContent = 'Позиции не найдены.';
          form.hidden = true;
          return;
        }
        document.querySelector('#category-heading').textContent = selected;
        document.title = selected + ' — FerratPro';
      }
      query.value = params.get('q') || '';
      if ([...category.options].some(option => option.value === params.get('category'))) {
        category.value = params.get('category');
      }
      if ([...vehicle.options].some(option => option.value === params.get('vehicle'))) {
        vehicle.value = params.get('vehicle');
      }
      applyFilters();
    })
    .catch(() => { count.textContent = 'Каталог временно недоступен. Попробуйте позже.'; });
  })();
