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
  const label = code => names[code] || code.replace(/^vaz-/, 'ВАЗ-').replace(/^niva-/, 'Нива ');
  const tile = (title, subtitle, link) => {
    const item = document.createElement('a');
    item.href = link;
    const heading = document.createElement('strong');
    heading.textContent = title;
    const info = document.createElement('small');
    info.textContent = subtitle;
    item.append(heading, info);
    return item;
  };
  fetch('api/catalog.php')
    .then(response => { if (!response.ok) throw new Error('Catalog unavailable'); return response.json(); })
    .then(products => {
      const byCategory = new Map();
      const byVehicle = new Map();
      for (const product of products) {
        byCategory.set(product.category, (byCategory.get(product.category) || 0) + 1);
        for (const code of product.vehicles) byVehicle.set(code, (byVehicle.get(code) || 0) + 1);
      }
      categories.replaceChildren(...[...byCategory.entries()]
        .sort((a,b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, count]) => tile(name, `${count} предварительных позиций →`, 'category.html?category=' + encodeURIComponent(name))));
      models.replaceChildren(...featured.filter(code => byVehicle.has(code))
        .map(code => tile(label(code), `${byVehicle.get(code)} позиций с указанной применимостью →`, 'catalog.html?vehicle=' + encodeURIComponent(code))));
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
