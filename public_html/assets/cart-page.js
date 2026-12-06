(() => {
  const items = document.querySelector('#cart-items');
  const total = document.querySelector('#cart-total');
  const money = value => new Intl.NumberFormat('ru-RU', { style:'currency', currency:'RUB' }).format(value);
  let cart;
  try { cart = JSON.parse(localStorage.getItem('ferratpro-cart') || '{}'); } catch { cart = {}; }
  if (!cart || typeof cart !== 'object' || Array.isArray(cart)) cart = {};

  fetch('api/catalog.php')
    .then(response => { if (!response.ok) throw new Error('Каталог недоступен'); return response.json(); })
    .then(products => {
      if (!Array.isArray(products)) throw new Error('Некорректные данные каталога');
      const byId = new Map(products.map(product => [product.id, product]));
      function render() {
        items.replaceChildren();
        let sum = 0;
        for (const [id, raw] of Object.entries(cart)) {
          const product = byId.get(id);
          const quantity = Number(raw);
          if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) continue;
          const row = document.createElement('div');
          row.className = 'cart-row';
          const name = document.createElement('a');
          name.href = 'product.html?id=' + encodeURIComponent(id);
          name.textContent = product.name;
          const price = document.createElement('span');
          price.textContent = product.available ? money(product.price_rub) + ' × ' + quantity : 'Цена или наличие уточняются';
          if (product.available) sum += product.price_rub * quantity;
          const remove = document.createElement('button');
          remove.type = 'button';
          remove.textContent = 'Удалить';
          remove.addEventListener('click', () => {
            delete cart[id];
            try { localStorage.setItem('ferratpro-cart', JSON.stringify(cart)); } catch {}
            render();
          });
          row.append(name, price, remove);
          items.append(row);
        }
        if (!items.childElementCount) items.textContent = 'Корзина пуста.';
        total.textContent = sum ? 'Предварительная сумма доступных позиций: ' + money(sum) : '';
      }
      render();
    })
    .catch(() => { items.textContent = 'Не удалось проверить актуальные данные корзины. Попробуйте позже.'; });
})();
