<?php
declare(strict_types=1);

// Run via CLI only. Never expose database credentials or the import endpoint over HTTP.
if (PHP_SAPI !== 'cli') {
    exit(1);
}

$root = dirname(__DIR__);

function dbSettings(string $file): array
{
    if (!is_file($file)) {
        throw new RuntimeException('Создайте .env из .env.example и задайте DB_HOST, DB_NAME, DB_USER, DB_PASSWORD.');
    }
    $settings = [];
    foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#') {
            continue;
        }
        $pair = explode('=', $line, 2);
        if (count($pair) === 2) {
            $settings[trim($pair[0])] = trim(trim($pair[1]), " \t\"'");
        }
    }
    foreach (['DB_HOST', 'DB_NAME', 'DB_USER'] as $name) {
        if (empty($settings[$name])) {
            throw new RuntimeException("Не задано {$name} в .env.");
        }
    }
    $settings['DB_PASSWORD'] ??= '';
    $settings['DB_PORT'] ??= '3306';
    if (!ctype_digit($settings['DB_PORT']) || (int)$settings['DB_PORT'] < 1 || (int)$settings['DB_PORT'] > 65535) {
        throw new RuntimeException('Некорректный DB_PORT.');
    }
    return $settings;
}

function createSchema(PDO $db): void
{
    $db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS catalog_categories (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(190) NOT NULL UNIQUE
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
SQL);
    $db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS catalog_vehicles (
  code VARCHAR(80) NOT NULL PRIMARY KEY
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
SQL);
    $db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS catalog_products (
  id VARCHAR(32) NOT NULL PRIMARY KEY,
  category_id INT UNSIGNED NOT NULL,
  name VARCHAR(512) NOT NULL,
  description TEXT NOT NULL,
  dimensions_json JSON NOT NULL,
  specs_json JSON NOT NULL,
  years_json JSON NOT NULL,
  ferrat_sku VARCHAR(100) NULL UNIQUE,
  source_sku VARCHAR(120) NULL,
  source_url VARCHAR(1000) NULL,
  source_price_rub DECIMAL(12,2) NULL,
  price_rub DECIMAL(12,2) NULL,
  stock_quantity INT UNSIGNED NULL,
  approval_status ENUM('draft','approved','rejected') NOT NULL DEFAULT 'draft',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_category_status (category_id, approval_status),
  CONSTRAINT fk_catalog_category FOREIGN KEY (category_id) REFERENCES catalog_categories(id)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
SQL);
    $db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS catalog_product_vehicles (
  product_id VARCHAR(32) NOT NULL,
  vehicle_code VARCHAR(80) NOT NULL,
  PRIMARY KEY (product_id, vehicle_code),
  KEY idx_vehicle (vehicle_code),
  CONSTRAINT fk_fitment_product FOREIGN KEY (product_id) REFERENCES catalog_products(id) ON DELETE CASCADE,
  CONSTRAINT fk_fitment_vehicle FOREIGN KEY (vehicle_code) REFERENCES catalog_vehicles(code)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
SQL);
}

function catalogConnection(array $settings): PDO
{
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $settings['DB_HOST'], (int)$settings['DB_PORT'], $settings['DB_NAME']
    );
    return new PDO($dsn, $settings['DB_USER'], $settings['DB_PASSWORD'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
}

function importCatalog(PDO $db, string $seedFile): array
{
    $items = json_decode((string)file_get_contents($seedFile), true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($items) || count($items) !== 446) {
        throw new RuntimeException('Ожидалось 446 позиций в файле data/catalog-seed.json.');
    }
    createSchema($db);
    $db->beginTransaction();
    $categoryInsert = $db->prepare('INSERT IGNORE INTO catalog_categories (name) VALUES (?)');
    $categoryId = $db->prepare('SELECT id FROM catalog_categories WHERE name = ?');
    $vehicleInsert = $db->prepare('INSERT IGNORE INTO catalog_vehicles (code) VALUES (?)');
    $productInsert = $db->prepare(<<<'SQL'
INSERT IGNORE INTO catalog_products
  (id, category_id, name, description, dimensions_json, specs_json, years_json, source_sku, source_url, source_price_rub)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
SQL);
    $fitmentInsert = $db->prepare('INSERT IGNORE INTO catalog_product_vehicles (product_id, vehicle_code) VALUES (?, ?)');
    $added = 0;
    $links = 0;
    $categories = [];
    foreach ($items as $item) {
        if (!isset($item['id'], $item['category'], $item['name'], $item['description'], $item['vehicles'])) {
            throw new RuntimeException('В файле импорта есть неполная карточка.');
        }
        $name = $item['category'];
        if (!isset($categories[$name])) {
            $categoryInsert->execute([$name]);
            $categoryId->execute([$name]);
            $categories[$name] = (int)$categoryId->fetchColumn();
        }
        $productInsert->execute([
            $item['id'], $categories[$name], $item['name'], $item['description'],
            json_encode($item['dimensions'] ?? [], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            json_encode($item['specs'] ?? [], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            json_encode($item['years'] ?? [], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR),
            $item['source_sku'] ?: null,
            $item['source_url'] ?: null,
            $item['source_price_rub'] === '' ? null : $item['source_price_rub'],
        ]);
        $inserted = $productInsert->rowCount() > 0;
        $added += (int)$inserted;
        if (!$inserted) {
            // Existing records may already have approved fitment; never add
            // source links back after a manager has removed them.
            continue;
        }
        foreach (array_unique($item['vehicles']) as $code) {
            $vehicleInsert->execute([$code]);
            $fitmentInsert->execute([$item['id'], $code]);
            $links += $fitmentInsert->rowCount();
        }
    }
    $db->commit();
    $total = (int)$db->query('SELECT COUNT(*) FROM catalog_products')->fetchColumn();
    $totalLinks = (int)$db->query('SELECT COUNT(*) FROM catalog_product_vehicles')->fetchColumn();
    return ['added' => $added, 'links_added' => $links, 'products' => $total, 'links' => $totalLinks];
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    try {
        if (!extension_loaded('pdo_mysql')) {
            throw new RuntimeException('Для импорта требуется расширение PHP pdo_mysql.');
        }
        $settings = dbSettings($root . '/.env');
        $db = catalogConnection($settings);
        $result = importCatalog($db, $root . '/data/catalog-seed.json');
        echo "Импорт завершён: новых товаров {$result['added']}, новых связей {$result['links_added']}; "
            . "в БД товаров {$result['products']}, связей {$result['links']}." . PHP_EOL;
        echo "Существующие товары и их согласованные данные не перезаписывались." . PHP_EOL;
    } catch (Throwable $error) {
        if (isset($db) && $db->inTransaction()) {
            $db->rollBack();
        }
        // Avoid echoing PDO exception details because they may include DSN or credentials.
        fwrite(STDERR, 'Импорт не выполнен: ' . (
            $error instanceof PDOException ? 'ошибка подключения или запроса MySQL; проверьте параметры, права и схему БД.'
                : $error->getMessage()
        ) . PHP_EOL);
        exit(1);
    }
}
