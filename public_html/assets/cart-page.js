(() => {
  const items = document.querySelector('#cart-items');
  const total = document.querySelector('#cart-total');
  const note = document.querySelector('#cart-note');
  const clear = document.querySelector('#cart-clear');
  const catalog = window.FerratCatalog;
  let products = [];

  function productUrl(product) {
    return 'product.html?id=' + encodeURIComponent(product.id);
  }

  function row(product, quantity) {
    const article = document.createElement('article');
    article.className = 'cart-row';

    const thumb = document.createElement('a');
    thumb.className = 'cart-thumb';
    thumb.href = productUrl(product);
    if (product.images.length) {
      const image = document.createElement('img');
      image.src = product.images[0];
      image.alt = '';
      image.loading = 'lazy';
      thumb.append(image);
    } else {
      thumb.classList.add('is-placeholder');
      thumb.textContent = 'Фото';
    }

    const info = document.createElement('div');
    info.className = 'cart-info';
    const category = document.createElement('a');
    category.className = 'article';
    category.href = 'category.html?category=' + encodeURIComponent(product.category);
    category.textContent = product.category;
    const name = document.createElement('a');
    name.className = 'cart-name';
    name.href = productUrl(product);
    name.textContent = product.name;
    const meta = document.createElement('p');
    meta.className = 'cart-meta';
    meta.textContent = product.vehicles.length
      ? 'Применимость: ' + product.vehicles.map(code => catalog.modelName(code)).join(', ')
      : 'Применимость уточняется';
    const sku = document.createElement('p');
    sku.className = 'cart-sku';
    sku.textContent = product.sku ? 'Артикул: ' + product.sku : 'Артикул уточняется';
    info.append(category, name, sku, meta);

    const quantityBox = document.createElement('div');
    quantityBox.className = 'cart-quantity';
    const minus = document.createElement('button');
    minus.type = 'button';
    minus.textContent = '−';
    minus.setAttribute('aria-label', 'Уменьшить количество');
    const input = document.createElement('input');
    input.type = 'number';
    input.min = '1';
    input.max = '99';
    input.value = String(quantity);
    input.setAttribute('aria-label', 'Количество: ' + product.name);
    const plus = document.createElement('button');
    plus.type = 'button';
    plus.textContent = '+';
    plus.setAttribute('aria-label', 'Увеличить количество');
    quantityBox.append(minus, input, plus);

    function setQuantity(next) {
      const cart = catalog.readCart();
      const amount = Math.max(1, Math.min(99, Number(next) || 1));
      cart[product.id] = amount;
      catalog.writeCart(cart);
      render();
    }
    minus.addEventListener('click', () => setQuantity(quantity - 1));
    plus.addEventListener('click', () => setQuantity(quantity + 1));
    input.addEventListener('change', () => setQuantity(input.value));

    const line = document.createElement('div');
    line.className = 'cart-line';
    const lineTotal = document.createElement('strong');
    lineTotal.textContent = catalog.money(product.price_rub * quantity);
    const linePrice = document.createElement('small');
    linePrice.textContent = catalog.money(product.price_rub) + ' × ' + quantity;
    line.append(lineTotal, linePrice);

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'cart-remove';
    remove.textContent = 'Удалить';
    remove.addEventListener('click', () => {
      const cart = catalog.readCart();
      delete cart[product.id];
      catalog.writeCart(cart);
      render();
    });

    article.append(thumb, info, quantityBox, line, remove);
    return article;
  }

  function render() {
    const cart = catalog.readCart();
    const byId = new Map(products.map(product => [product.id, product]));
    const rows = [];
    let sum = 0;
    let units = 0;
    for (const [id, quantity] of Object.entries(cart)) {
      const product = byId.get(id);
      if (!product) continue;
      rows.push(row(product, quantity));
      sum += product.price_rub * quantity;
      units += quantity;
    }

    items.replaceChildren(...rows);
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'cart-empty';
      empty.innerHTML = '<strong>Корзина пуста.</strong><p>Добавьте товары из каталога — цены на сайте тестовые.</p>';
      const link = document.createElement('a');
      link.className = 'button';
      link.href = '/catalog.html';
      link.textContent = 'Перейти в каталог →';
      empty.append(link);
      items.append(empty);
      total.textContent = '';
      note.textContent = '';
      clear.hidden = true;
      return;
    }

    total.textContent = 'Итого (тестовые цены): ' + catalog.money(sum);
    note.textContent = `Позиций: ${rows.length} · Единиц товара: ${units}. Оформление заказа пока не подключено.`;
    clear.hidden = false;
  }

  clear.addEventListener('click', () => {
    if (!window.confirm('Очистить корзину?')) return;
    catalog.writeCart({});
    render();
  });

  async function start() {
    try {
      products = await catalog.loadProducts();
    } catch {
      products = (window.FERRAT_PRODUCTS || []).map(catalog.normalizeProduct);
      note.textContent = 'Основная база временно недоступна: показаны только товары Ozon.';
    }
    render();
  }

  start();
})();
