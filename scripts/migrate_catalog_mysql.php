<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit(1);
}

$root = dirname(__DIR__);
require_once __DIR__ . '/import_catalog_mysql.php';

try {
    if (!extension_loaded('pdo_mysql')) {
        throw new RuntimeException('Для миграций требуется расширение PHP pdo_mysql.');
    }
    $db = catalogConnection(dbSettings($root . '/.env'));
    // Prevent concurrent deploys from running the same migration simultaneously.
    $lock = $db->query("SELECT GET_LOCK('ferratpro_catalog_migrations', 30)")->fetchColumn();
    if ((int)$lock !== 1) {
        throw new RuntimeException('Не удалось получить блокировку миграций MySQL.');
    }
    $db->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS catalog_schema_migrations (
  version VARCHAR(160) NOT NULL PRIMARY KEY,
  checksum CHAR(64) NOT NULL,
  applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci
SQL);
    $history = $db->query('SELECT version, checksum FROM catalog_schema_migrations')->fetchAll(PDO::FETCH_KEY_PAIR);
    $files = glob(__DIR__ . '/migrations/[0-9]*_*.php');
    sort($files, SORT_STRING);
    if (!$files) {
        throw new RuntimeException('Файлы миграций не найдены.');
    }
    $record = $db->prepare('INSERT INTO catalog_schema_migrations (version, checksum) VALUES (?, ?)');
    foreach ($files as $file) {
        $version = basename($file, '.php');
        $checksum = hash_file('sha256', $file);
        if (isset($history[$version])) {
            if (!hash_equals($history[$version], $checksum)) {
                throw new RuntimeException("Миграция {$version} изменена после применения. Создайте новый файл миграции.");
            }
            continue;
        }
        $migration = require $file;
        if (!is_callable($migration)) {
            throw new RuntimeException("Миграция {$version} не возвращает функцию.");
        }
        $migration($db, $root);
        $record->execute([$version, $checksum]);
        echo "Применена миграция {$version}." . PHP_EOL;
    }
    echo 'Все миграции применены.' . PHP_EOL;
} catch (Throwable $error) {
    if (isset($db) && $db->inTransaction()) {
        $db->rollBack();
    }
    fwrite(STDERR, 'Миграции не выполнены: ' . (
        $error instanceof PDOException ? 'ошибка MySQL; проверьте доступ, права и схему.'
            : $error->getMessage()
    ) . PHP_EOL);
    exit(1);
} finally {
    if (isset($db) && (int)($lock ?? 0) === 1) {
        $db->query("SELECT RELEASE_LOCK('ferratpro_catalog_migrations')");
    }
}
