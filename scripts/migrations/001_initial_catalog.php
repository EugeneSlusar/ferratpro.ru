<?php
declare(strict_types=1);

return static function (PDO $db, string $root): void {
    $result = importCatalog($db, $root . '/data/catalog-seed.json');
    if ($result['products'] < 446 || $result['links'] < 323) {
        throw new RuntimeException('После импорта в базе меньше 446 товаров или 323 связей. Проверьте таблицы.');
    }
    echo "Каталог: {$result['products']} товаров, {$result['links']} связей; "
        . "добавлено {$result['added']} товаров и {$result['links_added']} связей." . PHP_EOL;
};
