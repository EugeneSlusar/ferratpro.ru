// Включает деликатный режим редактирования на публичных страницах, если
// браузер уже авторизован в /plan/ (та же Basic-пара и тот же realm).
(() => {
  function bar() {
    const hide = () => {
      document.body.classList.remove('admin-editing');
      document.querySelector('.admin-bar')?.remove();
    };
    const node = document.createElement('div');
    node.className = 'admin-bar';
    node.innerHTML = '<span><strong>Режим редактирования</strong> · двойной клик по названию, цене, описанию или фото</span>'
      + '<a href="/plan/admin.php">Все товары</a>';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Скрыть';
    button.addEventListener('click', hide);
    node.append(button);
    document.body.append(node);
  }

  (async () => {
    if (!window.FerratAdmin) return;
    const authenticated = await window.FerratAdmin.init();
    if (!authenticated) return;

    document.body.classList.add('admin-editing');
    bar();

    // В режиме редактирования одиночный клик по ссылке-названию не должен
    // уводить со страницы: администратор открывает редактор двойным кликом.
    document.addEventListener('click', event => {
      if (!document.body.classList.contains('admin-editing')) return;
      const field = event.target.closest('[data-admin-field]');
      if (field?.closest('a') && field.matches('a, a *')) {
        event.preventDefault();
      }
    });

    document.addEventListener('dblclick', event => {
      if (!document.body.classList.contains('admin-editing')) return;
      const field = event.target.closest('[data-admin-field]');
      const holder = event.target.closest('[data-product-id]');
      if (!field || !holder || holder.dataset.adminEditable !== '1') return;
      event.preventDefault();
      event.stopPropagation();
      window.FerratAdmin.openEditor(holder.dataset.productId, field.dataset.adminField);
    });
  })();
})();
