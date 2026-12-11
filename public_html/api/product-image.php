<?php
declare(strict_types=1);

/**
 * Отдаёт фотографии товаров из приватной папки storage/product-images.
 * В публичной директории лежат только файлы, попавшие в Git; загрузки
 * администратора не смешиваются с ассетами сборки.
 */

$root = dirname(__DIR__, 2);
$file = (string)($_GET['file'] ?? '');

if (!preg_match('/^[a-f0-9]{32}\.(jpg|png|webp)$/', $file, $match)) {
    http_response_code(404);
    exit;
}

$type = ['jpg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp'][$match[1]];
$configured = trim((string)getenv('FERRAT_UPLOAD_DIR'));
$directory = rtrim($configured !== '' ? $configured : $root . '/storage/product-images', '/');
$path = $directory . '/' . $file;

if (!is_file($path)) {
    http_response_code(404);
    exit;
}

header('Content-Type: ' . $type);
header('Content-Length: ' . (string)filesize($path));
header('Cache-Control: public, max-age=31536000, immutable');
header('X-Content-Type-Options: nosniff');
readfile($path);
