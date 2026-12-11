(() => {
  const categories = document.querySelector('#home-categories');
  const models = document.querySelector('#home-models');
  const select = document.querySelector('#home-vehicle');
  const names = {
    granta:'LADA Granta',vesta:'LADA Vesta',priora:'LADA Priora',kalina:'LADA Kalina',
    'niva-21214':'LADA Niva Legend',largus:'LADA Largus',xray:'LADA XRAY',
    'niva-chevrolet':'Chevrolet Niva',
  };
  const featured = ['granta','vesta','priora','kalina','niva-21214','largus','xray','niva-chevrolet'];
  const modelVisuals = {
    granta:'assets/visual/model-granta-20261207.webp?v=e2bc212235f2',
    vesta:'assets/visual/model-vesta-20261207.webp?v=a40117a4ed9f',
    priora:'assets/visual/model-priora-20261207.webp?v=8b82d122155d',
    kalina:'assets/visual/model-kalina-20261207.webp?v=cb9e10fddc53',
    'niva-21214':'assets/visual/model-niva-legend-20261207.webp?v=a9701c9b2a18',
    largus:'assets/visual/model-largus-20261207.webp?v=28652b375989',
    xray:'assets/visual/model-xray-20261207.webp?v=04246754f58c',
    'niva-chevrolet':'assets/visual/model-chevrolet-niva-20261207.webp?v=bf7c38fc93be',
  };
  const label = code => names[code] || code.replace(/^vaz-/, 'ВАЗ-').replace(/^niva-/, 'Нива ');
  const tile = (title, subtitle, link, visual) => {
    const item = document.createElement('a');
    item.href = link;
    const heading = document.createElement('strong');
    heading.textContent = title;
    const info = document.createElement('small');
    info.textContent = subtitle;
    item.append(heading, info);
    if (visual) {
      const image = document.createElement('img');
      image.className = 'model-art';
      image.src = visual;
      image.alt = '';
      image.width = 480;
      image.height = 240;
      image.loading = 'lazy';
      image.decoding = 'async';
      item.append(image);
    }
    return item;
  };
  fetch('api/catalog.php')
    .then(response => { if (!response.ok) throw new Error('Catalog unavailable'); return response.json(); })
    .then(products => {
      const byCategory = new Map();
      const byVehicle = new Map();
      const merged = new Map();
      for (const product of products) merged.set(String(product.id), product);
      for (const product of window.FERRAT_PRODUCTS || []) merged.set(String(product.id), product);
      for (const product of merged.values()) {
        byCategory.set(product.category, (byCategory.get(product.category) || 0) + 1);
        for (const code of product.vehicles || []) byVehicle.set(code, (byVehicle.get(code) || 0) + 1);
      }
      categories.replaceChildren(...[...byCategory.entries()]
        .sort((a,b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, count]) => tile(name, `${count} позиций →`, 'category.html?category=' + encodeURIComponent(name))));
      models.replaceChildren(...featured.filter(code => byVehicle.has(code))
        .map(code => tile(label(code), `${byVehicle.get(code)} позиций с указанной применимостью →`, 'catalog.html?vehicle=' + encodeURIComponent(code), modelVisuals[code])));
      window.FerratReveal?.observe(categories, 'a');
      window.FerratReveal?.observe(models, 'a');
      for (const code of [...byVehicle.keys()].sort((a,b) => label(a).localeCompare(label(b), 'ru'))) {
        select.add(new Option(label(code), code));
      }
    })
    .catch(() => {
      categories.textContent = 'Категории временно недоступны.';
      models.textContent = 'Подбор по автомобилю временно недоступен.';
    });
})();
