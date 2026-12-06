<?php
declare(strict_types=1);

function dbSettings(string $file): array
{
    if (!is_file($file)) {
        throw new RuntimeException('Конфигурация базы данных отсутствует.');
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
            throw new RuntimeException("Не задано {$name} в конфигурации БД.");
        }
    }
    $settings['DB_PASSWORD'] ??= '';
    $settings['DB_PORT'] ??= '3306';
    if (!ctype_digit($settings['DB_PORT']) || (int)$settings['DB_PORT'] < 1 || (int)$settings['DB_PORT'] > 65535) {
        throw new RuntimeException('Некорректный DB_PORT.');
    }
    return $settings;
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
