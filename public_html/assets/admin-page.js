(() => {
  const admin = window.FerratAdmin;
  if (!admin) return;

  const search = document.querySelector('#admin-search');
  const count = document.querySelector('#admin-count');
  const body = document.querySelector('#admin-products');
  const message = document.querySelector('#admin-message');
  let products = [];

  const normalize = value => String(value || '').toLocaleLowerCase('ru').replace(/ё/g, 'е').trim();
  const money = value => window.FerratCatalog
    ? window.FerratCatalog.money(value)
    : new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(Number(value));

  function row(product) {
    const tr = document.createElement('tr');
    tr.dataset.productId = product.id;

    const sku = document.createElement('td');
    sku.textContent = product.sku || '—';

    const name = document.createElement('td');
    name.className = 'name';
    name.dataset.adminField = 'name';
    name.textContent = product.name;

    const category = document.createElement('td');
    category.className = 'category';
    category.textContent = product.category;

    const price = document.createElement('td');
    price.className = 'price';
    price.dataset.adminField = 'price';
    price.textContent = product.price_rub !== null && product.price_rub !== undefined
      ? money(product.price_rub)
      : money(admin.state.products.get(product.id)?.price_rub ?? demo(product.id));

    const status = document.createElement('td');
    const badge = document.createElement('span');
    badge.className = 'admin-status';
    badge.textContent = product.approval_status === 'approved' ? 'Утверждён' : product.approval_status === 'rejected' ? 'Отклонён' : 'Черновик';
    status.append(badge);

    const action = document.createElement('td');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'admin-edit';
    button.textContent = 'Изменить';
    button.addEventListener('click', () => admin.openEditor(product.id, 'name'));
    action.append(button);

    tr.append(sku, name, category, price, status, action);
    return tr;
  }

  function demo(id) {
    return window.FerratCatalog ? window.FerratCatalog.demoPrice(id) : 0;
  }

  function render() {
    const query = normalize(search.value);
    const filtered = query
      ? products.filter(product => normalize([product.name, product.sku, product.category].join(' ')).includes(query))
      : products;
    body.replaceChildren(...filtered.map(row));
    count.textContent = `Показано ${filtered.length} из ${products.length}`;
  }

  search.addEventListener('input', render);

  (async () => {
    if (!await admin.init()) {
      message.textContent = 'Не удалось подтвердить авторизацию. Обновите страницу и войдите заново.';
      return;
    }
    try {
      products = await (await fetch('/api/admin.php?action=products', {
        headers: { Accept: 'application/json' }, credentials: 'same-origin',
      })).json();
      if (!Array.isArray(products)) throw new Error(products?.error || 'Некорректный ответ.');
      message.textContent = '';
      render();
    } catch (error) {
      message.textContent = error.message || 'Не удалось загрузить товары.';
    }
  })();
})();
