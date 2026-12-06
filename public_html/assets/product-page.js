(() => {
  const id = new URLSearchParams(location.search).get('id');
  const message = document.querySelector('#product-message');
  const content = document.querySelector('#product-content');
  const modelNames = { granta:'LADA Granta',vesta:'LADA Vesta',priora:'LADA Priora',kalina:'LADA Kalina',largus:'LADA Largus',xray:'LADA XRAY' };
  const modelName = code => modelNames[code] || code.replace(/^vaz-/, 'ВАЗ-').replace(/^niva-/, 'Нива ');
  const money = value => new Intl.NumberFormat('ru-RU', { style:'currency', currency:'RUB' }).format(value);

  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(id || '')) {
    message.textContent = 'Товар не найден. Вернитесь в каталог.';
    return;
  }
  fetch('api/catalog.php')
    .then(response => { if (!response.ok) throw new Error('Каталог недоступен'); return response.json(); })
    .then(products => {
      if (!Array.isArray(products)) throw new Error('Некорректные данные каталога');
      const product = products.find(item => item.id === id);
      if (!product) { message.textContent = 'Товар не найден. Вернитесь в каталог.'; return; }
      document.title = product.name + ' — FerratPro';
      document.querySelector('#product-crumb').textContent = product.name;
      document.querySelector('#product-category').textContent = product.category;
      document.querySelector('#product-title').textContent = product.name;
      document.querySelector('#product-status').textContent = product.approved ? 'Подтверждён FerratPro' : 'На согласовании';
      document.querySelector('#product-sku').textContent = product.sku ? 'Артикул FerratPro: ' + product.sku : 'Артикул FerratPro уточняется';
      document.querySelector('#product-price').textContent = product.price_rub != null ? money(product.price_rub) : 'Цена уточняется';
      document.querySelector('#product-availability').textContent = product.available ? 'Наличие подтверждается перед заказом' : 'Наличие уточняется';
      document.querySelector('#product-description').textContent = product.description;
      const fitment = product.vehicles.length
        ? product.vehicles.map(modelName).join(', ') + (product.years?.length === 2 ? '; годы по исходным данным: ' + product.years.join('–') : '')
        : 'Применимость к конкретным автомобилям уточняется.';
      document.querySelector('#product-fitment').textContent = fitment + ' Перед заказом сверяйте модификацию, крепления и размеры.';
      const specs = document.querySelector('#product-specs');
      const addSpec = (label, value) => {
        const dt = document.createElement('dt');
        const dd = document.createElement('dd');
        dt.textContent = label;
        dd.textContent = value;
        specs.append(dt, dd);
      };
      addSpec('Категория', product.category);
      addSpec('Размеры', product.dimensions.length ? product.dimensions.join(' · ') : 'Уточняются');
      for (const [label, value] of product.specs) addSpec(label, value);
      const button = document.querySelector('#add-to-cart');
      button.disabled = !product.available;
      document.querySelector('#product-quantity').disabled = !product.available;
      button.addEventListener('click', () => {
        const quantity = document.querySelector('#product-quantity');
        const amount = Number(quantity.value);
        const result = document.querySelector('#cart-message');
        if (!Number.isInteger(amount) || amount < 1 || amount > 99) {
          result.textContent = 'Укажите количество от 1 до 99.';
          return;
        }
        try {
          const cart = JSON.parse(localStorage.getItem('ferratpro-cart') || '{}');
          const current = Number(cart[id]) || 0;
          cart[id] = Math.min(99, current + amount);
          localStorage.setItem('ferratpro-cart', JSON.stringify(cart));
          result.textContent = 'Добавлено в корзину. Оформление заказа пока недоступно.';
        } catch {
          result.textContent = 'Не удалось сохранить корзину в этом браузере.';
        }
      });
      message.hidden = true;
      content.hidden = false;
    })
    .catch(() => { message.textContent = 'Не удалось загрузить товар. Попробуйте позже.'; });
})();
