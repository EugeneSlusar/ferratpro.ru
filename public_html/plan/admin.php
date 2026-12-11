<?php
declare(strict_types=1);

require dirname(__DIR__, 2) . '/plan-auth.php';

$root = dirname(__DIR__, 2);
$asset = static function (string $path) use ($root): string {
    $file = $root . '/public_html/assets/' . $path;
    return '../assets/' . $path . '?v=' . dechex((int)filemtime($file));
};
?>
<!doctype html>
<html lang="ru">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" />
    <title>Админка товаров — FerratPro</title>
    <link rel="stylesheet" href="../assets/plan.css" />
    <link rel="stylesheet" href="<?= htmlspecialchars($asset('admin.css'), ENT_QUOTES, 'UTF-8') ?>" />
  </head>
  <body>
    <main class="admin-page">
      <a class="plan-link" href="./">← План и акт работ</a>
      <p class="eyebrow">FERRATPRO · ВНУТРЕННИЙ РАЗДЕЛ</p>
      <h1>Админка товаров</h1>
      <p class="lead">Название, описание, цена и фотографии сохраняются сразу. Откройте публичную карточку или каталог — при авторизации в плане поля получат пунктирную обводку и будут редактироваться двойным кликом.</p>

      <div class="admin-toolbar">
        <label class="admin-search">Поиск
          <input id="admin-search" type="search" placeholder="Название, артикул или раздел" autocomplete="off" />
        </label>
        <span id="admin-count" class="admin-count">Загрузка…</span>
      </div>
      <p id="admin-message" class="product-message" role="status"></p>

      <div class="admin-table-wrap">
        <table class="admin-table">
          <thead>
            <tr>
              <th>Артикул</th>
              <th>Товар</th>
              <th>Раздел</th>
              <th>Цена</th>
              <th>Статус</th>
              <th></th>
            </tr>
          </thead>
          <tbody id="admin-products"></tbody>
        </table>
      </div>
    </main>

    <script src="<?= htmlspecialchars($asset('catalog-shared.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($asset('admin-core.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
    <script src="<?= htmlspecialchars($asset('admin-page.js'), ENT_QUOTES, 'UTF-8') ?>" defer></script>
  </body>
</html>
