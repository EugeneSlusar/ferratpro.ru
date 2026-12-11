<?php
declare(strict_types=1);

return static function (PDO $db, string $root): void {
    $column = $db->query(<<<'SQL'
SELECT COUNT(*)
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'catalog_products'
  AND COLUMN_NAME = 'images_json'
SQL)->fetchColumn();

    if ((int)$column === 0) {
        $db->exec('ALTER TABLE catalog_products ADD COLUMN images_json JSON NULL AFTER years_json');
    }
};
