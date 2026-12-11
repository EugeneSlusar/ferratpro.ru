(() => {
  const id = new URLSearchParams(location.search).get('id');
  const message = document.querySelector('#product-message');
  const content = document.querySelector('#product-content');
  const catalog = window.FerratCatalog;

  function notFound() {
    message.replaceChildren('Товар не найден. ');
    const link = document.createElement('a');
    link.href = '/catalog.html';
    link.textContent = 'Вернуться в каталог →';
    message.append(link);
  }

  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(id || '')) {
    notFound();
    return;
  }

  async function start() {
    let products;
    try {
      products = await catalog.loadProducts();
    } catch {
      products = (window.FERRAT_PRODUCTS || []).map(catalog.normalizeProduct);
      if (!products.length) {
        message.textContent = 'Не удалось загрузить товар. Попробуйте позже.';
        return;
      }
      message.textContent = 'Основная база временно недоступна. Показаны товары, доступные на Ozon.';
    }

    const product = products.find(item => item.id === id);
    if (!product) {
      notFound();
      return;
    }

    document.title = product.name + ' — FerratPro';
    document.querySelector('#product-crumb').textContent = product.name;
    document.querySelector('#product-category').textContent = product.category;
    document.querySelector('#product-title').textContent = product.name;
    content.dataset.productId = product.id;
    content.dataset.adminEditable = product.source === 'ozon' ? '0' : '1';

    const categoryLink = document.querySelector('#product-category-link');
    categoryLink.textContent = product.category;
    categoryLink.href = 'category.html?category=' + encodeURIComponent(product.category);

    document.querySelector('#product-status').textContent = product.marketplace
      ? 'В продаже на Ozon'
      : product.approved ? 'Подтверждён FerratPro' : 'На согласовании';
    document.querySelector('#product-sku').textContent = product.sku
      ? 'Артикул: ' + product.sku
      : 'Артикул уточняется';
    document.querySelector('#product-price').textContent = catalog.money(product.price_rub);
    document.querySelector('#product-price-note').textContent = product.price_is_demo
      ? 'тестовая цена'
      : 'цена FerratPro';
    document.querySelector('#product-availability').textContent = product.marketplace
      ? 'Можно заказать на Ozon; наличие проверяйте на маркетплейсе.'
      : 'Наличие уточняется перед заказом.';
    document.querySelector('#product-description').textContent = product.description;

    const fitment = product.vehicles.length
      ? product.vehicles.map(code => catalog.modelName(code)).join(', ')
        + (product.years?.length === 2 ? '; годы по исходным данным: ' + product.years.join('–') : '')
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
    addSpec('Артикул FerratPro', product.sku || 'Уточняется');
    addSpec('Раздел', product.category);
    addSpec('Размеры', product.dimensions.length ? product.dimensions.join(' · ') : 'Уточняются');
    for (const [label, value] of product.specs) addSpec(label, value);

    const mainImage = document.querySelector('#product-main-image');
    const mediaNote = document.querySelector('#product-media-note');
    const thumbs = document.querySelector('#product-thumbs');
    const previous = document.querySelector('#gallery-previous');
    const next = document.querySelector('#gallery-next');
    const counter = document.querySelector('#gallery-count');
    let images = [];
    let current = 0;

    function show(index) {
      if (!images.length) return;
      current = (index + images.length) % images.length;
      mainImage.src = images[current];
      mainImage.alt = product.name;
      if (counter) counter.textContent = `${current + 1} / ${images.length}`;
      for (const [thumbIndex, thumb] of [...thumbs.children].entries()) {
        thumb.setAttribute('aria-pressed', thumbIndex === current ? 'true' : 'false');
      }
    }

    function setImages(nextImages) {
      const hasPhotos = Array.isArray(nextImages) && nextImages.length > 0;
      images = hasPhotos ? [...nextImages] : ['assets/visual/category-exhaust.webp'];
      thumbs.replaceChildren();
      mainImage.classList.toggle('is-placeholder', !hasPhotos);

      if (!hasPhotos) {
        mediaNote.textContent = 'Концептуальная иллюстрация раздела. Фотография товара ожидается.';
      } else {
        mediaNote.textContent = images.length > 1
          ? `Фотографии товара, ${images.length} шт.`
          : 'Фотография товара.';
        for (const [index, src] of images.entries()) {
          const thumb = document.createElement('button');
          thumb.type = 'button';
          thumb.className = 'product-thumb';
          thumb.setAttribute('aria-label', `Показать фото ${index + 1}`);
          const image = document.createElement('img');
          image.src = src;
          image.alt = '';
          image.loading = 'lazy';
          thumb.append(image);
          thumb.addEventListener('click', () => show(index));
          thumbs.append(thumb);
        }
      }

      const many = hasPhotos && images.length > 1;
      previous.hidden = !many;
      next.hidden = !many;
      counter.hidden = !many;
      show(0);
    }

    previous.addEventListener('click', () => show(current - 1));
    next.addEventListener('click', () => show(current + 1));
    setImages(product.images);
    window.FerratProductView = { id: product.id, setImages };

    const ozon = document.querySelector('#product-ozon');
    if (product.ozonUrl) {
      ozon.href = product.ozonUrl;
      ozon.hidden = false;
    }

    const button = document.querySelector('#add-to-cart');
    const quantity = document.querySelector('#product-quantity');
    const result = document.querySelector('#cart-message');
    button.addEventListener('click', () => {
      const amount = Number(quantity.value);
      if (!Number.isInteger(amount) || amount < 1 || amount > 99) {
        result.textContent = 'Укажите количество от 1 до 99.';
        return;
      }
      const added = catalog.addToCart(id, amount);
      if (added === null) {
        result.textContent = 'Не удалось сохранить корзину в этом браузере.';
        return;
      }
      result.textContent = `Добавлено в корзину: ${amount} шт. Цена тестовая.`;
      button.textContent = 'Добавлено ✓';
      setTimeout(() => { button.textContent = 'Добавить в корзину'; }, 1400);
    });

    message.hidden = true;
    content.hidden = false;
  }

  start().catch(() => { message.textContent = 'Не удалось загрузить товар. Попробуйте позже.'; });
})();
