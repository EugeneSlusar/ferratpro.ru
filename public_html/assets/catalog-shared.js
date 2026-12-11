// Shared catalog helpers: one product model for marketplace listings and the
// database draft, demo prices, cart storage and category copy.
(() => {
  const FALLBACK_CATEGORY = 'Резинки, хомуты и крепёж';
  const PRICE_STEPS = [690, 890, 1090, 1290, 1490, 1790, 1990, 2290, 2590, 2990, 3490, 3990, 4490, 4990, 5990, 6990, 8490, 9990];
  const MODEL_NAMES = {
    priora: 'LADA Priora', kalina: 'LADA Kalina', granta: 'LADA Granta', vesta: 'LADA Vesta',
    xray: 'LADA XRAY', largus: 'LADA Largus', oka: 'Ока', 'niva-chevrolet': 'Chevrolet Niva',
    'niva-21214': 'LADA Niva Legend', 'vis-2346': 'ВИС-2346',
  };
  const CATEGORY_INFO = {
    'Основные глушители': 'Основные глушители для LADA: городские и трассовые решения, а также детали для замены изношенной системы.',
    'Дополнительные глушители': 'Дополнительные глушители и секции выпуска для настройки звука и конфигурации системы.',
    'Глушители Sport': 'Спортивные глушители с более выразительным звуком для согласованных конфигураций.',
    'Глушители заводской конструкции': 'Глушители в заводской геометрии для восстановления штатной выхлопной системы.',
    'Гофры Interlock': 'Гофры Interlock для компенсации вибраций и подвижек выпускной системы.',
    'Гофры Interbraid': 'Гофры Interbraid с плотным плетением для повышенных нагрузок и ресурса.',
    'Коллекторные пламегасители': 'Пламегасители коллекторного типа для контроля температуры и звука выпуска.',
    'Выпускные коллекторы (пауки)': 'Выпускные коллекторы и «пауки» для LADA с разными схемами соединения.',
    'Пайпы и ремонтные вставки': 'Прямые и поворотные участки труб, ремонтные вставки и переходники.',
    'Универсальные катализаторы': 'Универсальные катализаторы для замены штатных элементов выпуска.',
    'Обманки датчика кислорода': 'Обманки и переходники для датчиков кислорода при изменении конфигурации выпуска.',
    'Комплекты под ГБО': 'Комплекты деталей выпуска для автомобилей с газобаллонным оборудованием.',
    'Резинки, хомуты и крепёж': 'Подушки, хомуты, болты, прокладки и ремонтные комплекты для крепления выхлопной системы.',
    'Насадки на глушитель': 'Насадки на выпускную трубу для изменения внешнего вида и звука.',
  };

  function hash(value) {
    let result = 0;
    for (const char of String(value)) result = (result * 31 + char.codePointAt(0)) >>> 0;
    return result;
  }

  function demoPrice(id) {
    const first = hash(id);
    const step = PRICE_STEPS[first % PRICE_STEPS.length];
    return step + (first % 9) * 10;
  }

  function money(value) {
    return new Intl.NumberFormat('ru-RU', {
      style: 'currency', currency: 'RUB', maximumFractionDigits: 0,
    }).format(Number(value));
  }

  function number(value) {
    return new Intl.NumberFormat('ru-RU').format(Number(value));
  }

  function modelName(code) {
    return MODEL_NAMES[code] || String(code).replace(/^vaz-/, 'ВАЗ-').replace(/^niva-/, 'Нива ');
  }

  function categoryInfo(name) {
    return {
      name,
      description: CATEGORY_INFO[name] || 'Товары раздела требуют подтверждения ассортимента и совместимости.',
    };
  }

  function defaultDescription(product) {
    if (product.ozonUrl) {
      return `Товар FerratPro из раздела «${product.category}». Представлен на Ozon; перед заказом уточните совместимость с вашей моделью, годом выпуска и размерами старой детали.`;
    }
    return `Предварительная позиция раздела «${product.category}». Применимость и точные характеристики требуют подтверждения FerratPro.`;
  }

  function normalizeProduct(product) {
    const rawPrice = Number(product.price_rub);
    const hasRealPrice = Number.isFinite(rawPrice) && rawPrice > 0;
    const category = product.category || FALLBACK_CATEGORY;
    const normalized = {
      ...product,
      category,
      description: product.description || defaultDescription({ ...product, category }),
      vehicles: Array.isArray(product.vehicles) ? product.vehicles : [],
      years: Array.isArray(product.years) ? product.years : [],
      dimensions: Array.isArray(product.dimensions) ? product.dimensions : [],
      specs: Array.isArray(product.specs) ? product.specs : [],
      images: Array.isArray(product.images) ? product.images : [],
      price_rub: hasRealPrice ? rawPrice : demoPrice(product.id),
      price_is_demo: !hasRealPrice,
      sku: product.sku || (product.ozonUrl ? product.id : null),
      approved: Boolean(product.approved),
      marketplace: Boolean(product.ozonUrl),
    };
    return normalized;
  }

  async function loadProducts() {
    const response = await fetch('api/catalog.php', { headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error('Каталог недоступен');
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('Некорректные данные каталога');
    const merged = new Map();
    for (const product of data) merged.set(String(product.id), product);
    // Marketplace listings win on id collisions: they carry photos and the Ozon link.
    for (const product of window.FERRAT_PRODUCTS || []) merged.set(String(product.id), product);
    return [...merged.values()].map(normalizeProduct);
  }

  function readCart() {
    let cart;
    try { cart = JSON.parse(localStorage.getItem('ferratpro-cart') || '{}'); } catch { cart = {}; }
    if (!cart || typeof cart !== 'object' || Array.isArray(cart)) return {};
    const clean = {};
    for (const [id, raw] of Object.entries(cart)) {
      const quantity = Number(raw);
      if (Number.isInteger(quantity) && quantity >= 1 && quantity <= 99) clean[id] = quantity;
    }
    return clean;
  }

  function writeCart(cart) {
    try {
      localStorage.setItem('ferratpro-cart', JSON.stringify(cart));
      document.dispatchEvent(new CustomEvent('ferrat:cart'));
      return true;
    } catch {
      return false;
    }
  }

  function addToCart(id, quantity = 1) {
    const cart = readCart();
    const amount = Math.max(1, Math.min(99, Number(quantity) || 1));
    cart[id] = Math.min(99, (cart[id] || 0) + amount);
    return writeCart(cart) ? cart[id] : null;
  }

  function cartCount() {
    return Object.values(readCart()).reduce((sum, quantity) => sum + quantity, 0);
  }

  function refreshCartBadges() {
    const count = cartCount();
    for (const link of document.querySelectorAll('a[href$="cart.html"], a[href="/cart.html"]')) {
      let badge = link.querySelector('.cart-badge');
      if (!count) {
        badge?.remove();
        continue;
      }
      if (!badge) {
        badge = document.createElement('span');
        badge.className = 'cart-badge';
        badge.setAttribute('aria-hidden', 'true');
        link.append(badge);
      }
      badge.textContent = String(count);
    }
  }

  document.addEventListener('ferrat:cart', refreshCartBadges);
  refreshCartBadges();
  document.addEventListener('DOMContentLoaded', refreshCartBadges);

  window.FerratCatalog = {
    categoryInfo, demoPrice, loadProducts, modelName, money, normalizeProduct,
    number, readCart, writeCart, addToCart, cartCount, refreshCartBadges,
  };
})();
