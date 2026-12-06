(() => {
  const form = document.querySelector('#catalog-filters');
  const query = document.querySelector('#catalog-query');
  const category = document.querySelector('#catalog-category');
  const vehicle = document.querySelector('#catalog-vehicle');
  const grid = document.querySelector('#catalog-grid');
  const count = document.querySelector('#catalog-count');
  const more = document.querySelector('#catalog-more');
  const dialog = document.querySelector('#product-dialog');
  const details = document.querySelector('#dialog-details');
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
    const shape = document.createElement('span');
    shape.className = 'review-shape';
    shape.setAttribute('aria-hidden', 'true');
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
    status.textContent = 'На согласовании';
    const title = document.createElement('h2');
    title.textContent = product.name;
    const fit = document.createElement('p');
    fit.textContent = product.vehicles.length
      ? 'Предварительная применимость: ' + product.vehicles.map(modelName).join(', ')
      : 'Применимость уточняется';
    const dimensions = document.createElement('p');
    dimensions.textContent = product.dimensions.length ? product.dimensions.join(' · ') : 'Размеры уточняются';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Характеристики →';
    button.addEventListener('click', () => showProduct(product));
    body.append(categoryText, title, fit, dimensions, status, button);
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

  function showProduct(product) {
    document.querySelector('#dialog-category').textContent = product.category;
    document.querySelector('#dialog-title').textContent = product.name;
    const list = document.createElement('dl');
    const addDetail = (label, value) => {
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = value;
      list.append(dt, dd);
    };
    addDetail('Описание', product.description);
    addDetail('Применимость', product.vehicles.length ? product.vehicles.map(modelName).join(', ') : 'Требует уточнения');
    if (product.years?.length === 2) {
      addDetail('Годы по исходным данным', product.years.join('–') + ' (проверить по модификации)');
    }
    addDetail('Размеры', product.dimensions.length ? product.dimensions.join('; ') : 'Требуют уточнения');
    for (const [label, value] of product.specs) addDetail(label, value);
    details.replaceChildren(list);
    dialog.showModal();
  }

  document.querySelector('#dialog-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  query.addEventListener('input', applyFilters);
  category.addEventListener('change', applyFilters);
  vehicle.addEventListener('change', applyFilters);
  form.addEventListener('reset', () => setTimeout(applyFilters, 0));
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
