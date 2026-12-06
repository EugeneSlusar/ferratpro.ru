<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    header('Allow: GET');
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

try {
    if (!extension_loaded('pdo_mysql')) {
        throw new RuntimeException('pdo_mysql is unavailable');
    }
    $root = dirname(__DIR__, 2);
    require_once $root . '/scripts/catalog_db.php';
    $db = catalogConnection(dbSettings($root . '/.env'));

    // Whitelist only public review fields. In particular, never serve
    // source_sku, source_url, source_price_rub or private FerratPro stock.
    $products = $db->query(<<<'SQL'
SELECT p.id, p.name, p.description, p.dimensions_json, p.specs_json, p.years_json,
       c.name AS category
FROM catalog_products p
JOIN catalog_categories c ON c.id = p.category_id
WHERE p.approval_status IN ('draft', 'approved')
ORDER BY p.id
SQL)->fetchAll();

    $fitments = $db->query(<<<'SQL'
SELECT pv.product_id, pv.vehicle_code
FROM catalog_product_vehicles pv
JOIN catalog_products p ON p.id = pv.product_id
WHERE p.approval_status IN ('draft', 'approved')
ORDER BY pv.product_id, pv.vehicle_code
SQL)->fetchAll();
    $vehicles = [];
    foreach ($fitments as $fitment) {
        $vehicles[$fitment['product_id']][] = $fitment['vehicle_code'];
    }
    $result = [];
    foreach ($products as $product) {
        $result[] = [
            'id' => $product['id'],
            'name' => $product['name'],
            'category' => $product['category'],
            'description' => $product['description'],
            'vehicles' => $vehicles[$product['id']] ?? [],
            'years' => json_decode($product['years_json'], true, 512, JSON_THROW_ON_ERROR),
            'dimensions' => json_decode($product['dimensions_json'], true, 512, JSON_THROW_ON_ERROR),
            'specs' => json_decode($product['specs_json'], true, 512, JSON_THROW_ON_ERROR),
        ];
    }
    echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
} catch (Throwable $error) {
    error_log('FerratPro catalog API unavailable: ' . get_class($error));
    http_response_code(503);
    echo json_encode(['error' => 'Каталог временно недоступен'], JSON_UNESCAPED_UNICODE);
}
