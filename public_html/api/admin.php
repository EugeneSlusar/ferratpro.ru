<?php
declare(strict_types=1);

/**
 * Внутренний API админки каталога.
 *
 * Авторизация — та же HTTP Basic-пара, что у /plan/. Браузер повторно
 * присылает её на /api/admin.php, поэтому отдельного входа не требуется.
 * Для изменения данных дополнительно проверяется CSRF-токен из сессии.
 */

define('FERRAT_AUTH_MANUAL', true);
$root = dirname(__DIR__, 2);
require_once $root . '/plan-auth.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');

function adminSession(): void
{
    ferratSessionStart();
}

function adminRespond(array $payload, int $status = 200): never
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    exit;
}

function adminCsrfToken(): string
{
    adminSession();
    if (empty($_SESSION['ferrat_admin_csrf'])) {
        $_SESSION['ferrat_admin_csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['ferrat_admin_csrf'];
}

function adminRequireAuth(): void
{
    if (ferratPlanCredentialsValid()) {
        ferratRememberAuth();
        return;
    }
    if (ferratSessionAuthenticated()) {
        return;
    }
    adminRespond(['error' => 'Требуется авторизация FerratPro.'], 401);
}

function adminRequireCsrf(): void
{
    adminSession();
    $provided = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    $expected = $_SESSION['ferrat_admin_csrf'] ?? '';
    if ($expected === '' || $provided === '' || !hash_equals($expected, $provided)) {
        adminRespond(['error' => 'Сессия устарела. Обновите страницу.'], 403);
    }
}

function adminLength(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value) : strlen($value);
}

function adminId(mixed $value): string
{
    $id = (string)$value;
    if (!preg_match('/^[a-zA-Z0-9_-]{1,32}$/', $id)) {
        adminRespond(['error' => 'Некорректный идентификатор товара.'], 422);
    }
    return $id;
}

function adminImages(mixed $json): array
{
    if (!is_string($json) || $json === '') {
        return [];
    }
    $images = json_decode($json, true);
    if (!is_array($images)) {
        return [];
    }
    return array_values(array_filter($images, static fn($value): bool => is_string($value) && $value !== ''));
}

function adminProduct(PDO $db, string $id): array
{
    $statement = $db->prepare(<<<'SQL'
SELECT p.id, p.name, p.description, p.price_rub, p.ferrat_sku, p.approval_status,
       p.images_json, p.updated_at, c.name AS category
FROM catalog_products p
JOIN catalog_categories c ON c.id = p.category_id
WHERE p.id = ?
SQL);
    $statement->execute([$id]);
    $product = $statement->fetch();
    if (!$product) {
        adminRespond(['error' => 'Товар не найден.'], 404);
    }
    return [
        'id' => $product['id'],
        'name' => $product['name'],
        'description' => $product['description'],
        'category' => $product['category'],
        'sku' => $product['ferrat_sku'],
        'approval_status' => $product['approval_status'],
        'price_rub' => $product['price_rub'] !== null ? (float)$product['price_rub'] : null,
        'images' => adminImages($product['images_json']),
        'updated_at' => $product['updated_at'],
    ];
}

function adminUploadDirectory(string $root): string
{
    $configured = trim((string)getenv('FERRAT_UPLOAD_DIR'));
    $directory = $configured !== '' ? $configured : $root . '/storage/product-images';
    if (!is_dir($directory) && !mkdir($directory, 0775, true) && !is_dir($directory)) {
        adminRespond(['error' => 'Не удалось создать папку для фотографий.'], 500);
    }
    if (!is_writable($directory)) {
        adminRespond(['error' => 'Папка для фотографий недоступна для записи.'], 500);
    }
    return rtrim($directory, '/');
}

function adminStorePhoto(array $file, string $root): string
{
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        adminRespond(['error' => 'Файл не загружен.'], 422);
    }
    if (($file['size'] ?? 0) > 8 * 1024 * 1024) {
        adminRespond(['error' => 'Фотография больше 8 МБ.'], 422);
    }
    if (!is_uploaded_file((string)($file['tmp_name'] ?? ''))) {
        adminRespond(['error' => 'Некорректная загрузка файла.'], 422);
    }

    $finfo = new finfo(FILEINFO_MIME_TYPE);
    $mime = $finfo->file((string)$file['tmp_name']);
    $extensions = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
    if (!isset($extensions[$mime])) {
        adminRespond(['error' => 'Поддерживаются JPEG, PNG и WebP.'], 422);
    }
    if (getimagesize((string)$file['tmp_name']) === false) {
        adminRespond(['error' => 'Файл не похож на изображение.'], 422);
    }

    $name = bin2hex(random_bytes(16)) . '.' . $extensions[$mime];
    $directory = adminUploadDirectory($root);
    if (!move_uploaded_file((string)$file['tmp_name'], $directory . '/' . $name)) {
        adminRespond(['error' => 'Не удалось сохранить фотографию.'], 500);
    }
    return '/api/product-image.php?file=' . rawurlencode($name);
}

function adminPhotoFilename(string $url): ?string
{
    $prefix = '/api/product-image.php?file=';
    if (!str_starts_with($url, $prefix)) {
        return null;
    }
    $name = rawurldecode(substr($url, strlen($prefix)));
    return preg_match('/^[a-f0-9]{32}\.(?:jpg|png|webp)$/', $name) ? $name : null;
}

try {
    $action = (string)($_GET['action'] ?? '');
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

    if ($action === 'status' && $method === 'GET') {
        if (ferratPlanCredentialsValid()) {
            ferratRememberAuth();
        } elseif (!ferratSessionAuthenticated()) {
            adminRespond(['authenticated' => false], 401);
        }
        adminRespond(['authenticated' => true, 'csrf' => adminCsrfToken()]);
    }

    adminRequireAuth();

    if (in_array($action, ['update', 'upload', 'delete-image'], true)) {
        if ($method !== 'POST') {
            header('Allow: POST');
            adminRespond(['error' => 'Метод не поддерживается.'], 405);
        }
        adminRequireCsrf();
    }

    if (!extension_loaded('pdo_mysql')) {
        adminRespond(['error' => 'На сервере недоступен pdo_mysql.'], 503);
    }
    require_once $root . '/scripts/catalog_db.php';
    $db = catalogConnection(dbSettings($root . '/.env'));

    if ($action === 'products' && $method === 'GET') {
        $rows = $db->query(<<<'SQL'
SELECT p.id, p.name, p.price_rub, p.ferrat_sku, p.approval_status, c.name AS category
FROM catalog_products p
JOIN catalog_categories c ON c.id = p.category_id
ORDER BY p.id
SQL)->fetchAll();
        adminRespond(array_map(static fn(array $row): array => [
            'id' => $row['id'],
            'name' => $row['name'],
            'category' => $row['category'],
            'sku' => $row['ferrat_sku'],
            'approval_status' => $row['approval_status'],
            'price_rub' => $row['price_rub'] !== null ? (float)$row['price_rub'] : null,
        ], $rows));
    }

    if ($action === 'product' && $method === 'GET') {
        adminRespond(adminProduct($db, adminId($_GET['id'] ?? '')));
    }

    if ($action === 'update' && $method === 'POST') {
        $payload = json_decode((string)file_get_contents('php://input'), true);
        if (!is_array($payload)) {
            adminRespond(['error' => 'Некорректные данные.'], 422);
        }
        $id = adminId($payload['id'] ?? '');
        $name = trim((string)($payload['name'] ?? ''));
        $description = trim((string)($payload['description'] ?? ''));
        $rawPrice = $payload['price'] ?? null;

        if ($name === '' || adminLength($name) > 512) {
            adminRespond(['error' => 'Название должно быть от 1 до 512 символов.'], 422);
        }
        if (adminLength($description) > 10000) {
            adminRespond(['error' => 'Описание длиннее 10 000 символов.'], 422);
        }

        $price = null;
        if ($rawPrice !== null && $rawPrice !== '') {
            $normalized = str_replace([' ', "\u{00A0}", ','], ['', '', '.'], (string)$rawPrice);
            if (!preg_match('/^\d{1,8}(?:\.\d{1,2})?$/', $normalized) || (float)$normalized <= 0) {
                adminRespond(['error' => 'Цена должна быть положительным числом.'], 422);
            }
            $price = number_format((float)$normalized, 2, '.', '');
        }

        $statement = $db->prepare('UPDATE catalog_products SET name = ?, description = ?, price_rub = ? WHERE id = ?');
        $statement->execute([$name, $description, $price, $id]);
        adminRespond(adminProduct($db, $id));
    }

    if ($action === 'upload' && $method === 'POST') {
        $id = adminId($_POST['id'] ?? '');
        $product = adminProduct($db, $id);
        $url = adminStorePhoto($_FILES['photo'] ?? [], $root);
        $images = $product['images'];
        $images[] = $url;
        $statement = $db->prepare('UPDATE catalog_products SET images_json = ? WHERE id = ?');
        $statement->execute([json_encode($images, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR), $id]);
        adminRespond(['images' => $images, 'added' => $url]);
    }

    if ($action === 'delete-image' && $method === 'POST') {
        $payload = json_decode((string)file_get_contents('php://input'), true);
        if (!is_array($payload)) {
            adminRespond(['error' => 'Некорректные данные.'], 422);
        }
        $id = adminId($payload['id'] ?? '');
        $url = (string)($payload['url'] ?? '');
        $product = adminProduct($db, $id);
        $images = array_values(array_filter($product['images'], static fn(string $item): bool => $item !== $url));
        $statement = $db->prepare('UPDATE catalog_products SET images_json = ? WHERE id = ?');
        $statement->execute([json_encode($images, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR), $id]);

        $filename = adminPhotoFilename($url);
        if ($filename !== null) {
            $directory = adminUploadDirectory($root);
            $path = $directory . '/' . $filename;
            if (is_file($path)) {
                @unlink($path);
            }
        }
        adminRespond(['images' => $images]);
    }

    adminRespond(['error' => 'Неизвестное действие.'], 404);
} catch (Throwable $error) {
    error_log('FerratPro admin API error: ' . get_class($error) . ': ' . $error->getMessage());
    adminRespond(['error' => 'Не удалось выполнить операцию. Попробуйте ещё раз.'], 500);
}
