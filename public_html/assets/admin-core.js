// Общая логика админки: авторизация, всплывающий редактор и точечное
// обновление карточек без перезагрузки страницы.
(() => {
  const BASE = '/api/admin.php';
  const state = { csrf: '', products: new Map() };

  function money(value) {
    return window.FerratCatalog
      ? window.FerratCatalog.money(value)
      : new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 }).format(Number(value));
  }

  function el(tag, attributes = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) {
      if (key === 'className') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'dataset') Object.assign(node.dataset, value);
      else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
      else if (value !== false && value !== null && value !== undefined) node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat()) {
      if (child === null || child === undefined) continue;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
    return node;
  }

  async function api(action, { method = 'GET', query = {}, body, form } = {}) {
    const params = new URLSearchParams({ action, ...query });
    const headers = { Accept: 'application/json' };
    if (state.csrf) headers['X-CSRF-Token'] = state.csrf;
    let payload;
    if (form) payload = form;
    else if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body);
    }
    const response = await fetch(BASE + '?' + params.toString(), {
      method, headers, body: payload, credentials: 'same-origin',
    });
    let data = null;
    try { data = await response.json(); } catch { /* ответ без JSON */ }
    if (!response.ok) throw new Error(data?.error || 'Не удалось выполнить запрос.');
    return data;
  }

  async function init() {
    try {
      const response = await fetch(BASE + '?action=status', {
        headers: { Accept: 'application/json' }, credentials: 'same-origin',
      });
      if (response.status === 401) return false;
      if (!response.ok) return false;
      const data = await response.json();
      if (!data?.authenticated) return false;
      state.csrf = data.csrf || '';
      return true;
    } catch {
      return false;
    }
  }

  function toast(message, isError = false) {
    document.querySelector('.admin-toast')?.remove();
    const node = el('div', { className: 'admin-toast' + (isError ? ' is-error' : ''), role: 'status', text: message });
    document.body.append(node);
    setTimeout(() => node.remove(), 2600);
  }

  function demoPrice(id) {
    return window.FerratCatalog ? window.FerratCatalog.demoPrice(id) : 0;
  }

  function escapeId(id) {
    return window.CSS?.escape ? window.CSS.escape(id) : String(id).replace(/["\\]/g, '\\$&');
  }

  function applyImages(id, images) {
    if (window.FerratProductView?.id === id) {
      window.FerratProductView.setImages(images);
    }
    for (const holder of document.querySelectorAll(`[data-product-id="${escapeId(id)}"]`)) {
      const visual = holder.querySelector('.review-visual');
      if (!visual || !images.length) continue;
      visual.classList.add('has-photo');
      const image = el('img', { src: images[0], alt: '', loading: 'lazy' });
      const children = [image];
      if (images.length > 1) children.push(el('span', { className: 'photo-count', text: images.length + ' фото' }));
      visual.replaceChildren(...children);
    }
  }

  function applyProduct(product) {
    const id = String(product.id);
    state.products.set(id, product);
    const hasRealPrice = product.price_rub !== null && product.price_rub !== undefined;
    const price = hasRealPrice ? Number(product.price_rub) : demoPrice(id);
    const priceNote = hasRealPrice ? 'цена FerratPro' : 'тестовая цена';

    for (const holder of document.querySelectorAll(`[data-product-id="${escapeId(id)}"]`)) {
      for (const field of holder.querySelectorAll('[data-admin-field="name"]')) {
        field.textContent = product.name;
        if (field.tagName === 'A') field.title = product.name;
      }
      for (const field of holder.querySelectorAll('[data-admin-field="price"]')) {
        field.textContent = money(price);
      }
      for (const note of holder.querySelectorAll('.card-price small')) {
        note.textContent = priceNote;
      }
      for (const field of holder.querySelectorAll('[data-admin-field="description"]')) {
        field.textContent = product.description;
      }
    }

    const title = document.querySelector('#product-title');
    if (title && title.closest('[data-product-id]')?.dataset.productId === id) {
      document.title = product.name + ' — FerratPro';
      const crumb = document.querySelector('#product-crumb');
      if (crumb) crumb.textContent = product.name;
      const note = document.querySelector('#product-price-note');
      if (note) note.textContent = priceNote;
    }
    applyImages(id, product.images || []);
  }

  function photoList(product, rerender) {
    if (!product.images.length) {
      return el('p', { className: 'admin-meta', text: 'Фотографий пока нет. Добавьте JPEG, PNG или WebP до 8 МБ.' });
    }
    return el('div', { className: 'admin-photo-list' },
      product.images.map(url => el('div', { className: 'admin-photo' },
        el('img', { src: url, alt: '' }),
        el('button', {
          type: 'button', title: 'Удалить фото', 'aria-label': 'Удалить фото',
          text: '×',
          onclick: async event => {
            const button = event.currentTarget;
            button.disabled = true;
            if (!window.confirm('Удалить это фото из товара?')) {
              button.disabled = false;
              return;
            }
            try {
              const data = await api('delete-image', { method: 'POST', body: { id: product.id, url } });
              product.images = data.images || [];
              applyImages(product.id, product.images);
              toast('Фото удалено');
              rerender();
            } catch (error) {
              toast(error.message, true);
            } finally {
              button.disabled = false;
            }
          },
        }),
      )),
    );
  }

  function openEditor(id, requestedField = 'name') {
    let product;
    let dialog;

    const renderPhotos = () => {
      const list = dialog.querySelector('.admin-photo-slot');
      list.replaceChildren(photoList(product, renderPhotos));
    };

    const form = el('form', { className: 'admin-form' });
    const title = el('h2', { text: 'Редактирование товара' });
    const close = el('button', { type: 'button', className: 'admin-close', 'aria-label': 'Закрыть', text: '×' });
    const meta = el('p', { className: 'admin-meta' });
    const name = el('input', { type: 'text', name: 'name', maxlength: '512', required: true });
    const description = el('textarea', { name: 'description', maxlength: '10000', rows: '5' });
    const price = el('input', { type: 'text', name: 'price', inputmode: 'decimal', placeholder: 'Например, 2490' });
    const photoSlot = el('div', { className: 'admin-photo-slot' });
    const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
    const uploadLabel = el('label', { className: 'admin-upload' }, 'Добавить фото', file);
    const cancel = el('button', { type: 'button', className: 'secondary', text: 'Отмена' });
    const save = el('button', { type: 'submit', text: 'Сохранить', disabled: true });

    const setBusy = busy => {
      save.disabled = busy;
      uploadLabel.classList.toggle('is-busy', busy);
      save.textContent = busy ? 'Сохраняем…' : 'Сохранить';
    };

    file.addEventListener('change', async () => {
      const photo = file.files?.[0];
      if (!photo || !product) return;
      uploadLabel.classList.add('is-busy');
      const data = new FormData();
      data.append('id', product.id);
      data.append('photo', photo);
      try {
        const result = await api('upload', { method: 'POST', form: data });
        product.images = result.images || [];
        renderPhotos();
        applyImages(product.id, product.images);
        toast('Фото добавлено');
      } catch (error) {
        toast(error.message, true);
      } finally {
        uploadLabel.classList.remove('is-busy');
        file.value = '';
      }
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      setBusy(true);
      try {
        const updated = await api('update', {
          method: 'POST',
          body: {
            id: product.id,
            name: name.value.trim(),
            description: description.value.trim(),
            price: price.value.trim(),
          },
        });
        product = { ...product, ...updated };
        applyProduct(product);
        toast('Сохранено');
        dialog.close();
      } catch (error) {
        toast(error.message, true);
      } finally {
        setBusy(false);
      }
    });

    close.addEventListener('click', () => dialog.close());
    cancel.addEventListener('click', () => dialog.close());

    form.append(
      el('header', {}, el('div', {}, title, meta), close),
      el('label', {}, 'Название', name),
      el('label', {}, 'Описание', description),
      el('label', {}, 'Цена, ₽', price),
      el('section', { className: 'admin-photos' }, el('h3', { text: 'Фотографии' }), photoSlot, uploadLabel),
      el('footer', {}, cancel, save),
    );

    dialog = el('dialog', { className: 'admin-dialog' }, form);
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();

    api('product', { query: { id } })
      .then(data => {
        if (!dialog.isConnected) return;
        product = data;
        state.products.set(String(product.id), product);
        meta.textContent = `${product.category} · ${product.sku || 'артикул уточняется'}`;
        name.value = product.name;
        description.value = product.description;
        price.value = product.price_rub !== null ? String(product.price_rub).replace('.', ',') : '';
        renderPhotos();
        save.disabled = false;

        const target = requestedField === 'description' ? description
          : requestedField === 'price' ? price
            : requestedField === 'images' ? uploadLabel
              : name;
        target.focus({ preventScroll: true });
        if (requestedField === 'images') {
          dialog.querySelector('.admin-photos')?.scrollIntoView({ block: 'nearest' });
        }
      })
      .catch(error => {
        toast(error.message, true);
        if (dialog.isConnected) dialog.close();
      });
  }

  window.FerratAdmin = { init, openEditor, applyProduct, applyImages, toast, state };
})();
