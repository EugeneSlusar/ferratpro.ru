<?php
declare(strict_types=1);

/**
 * Присваивает собственным черновым позициям артикулы FerratPro вида FR-000001.
 * Артикулы источника (Titan) остаются только в source_sku и не публикуются.
 */
return static function (PDO $db, string $root): void {
    $used = [];
    $next = 0;
    foreach ($db->query("SELECT ferrat_sku FROM catalog_products WHERE ferrat_sku IS NOT NULL AND ferrat_sku <> ''")->fetchAll(PDO::FETCH_COLUMN) as $sku) {
        $used[(string)$sku] = true;
        if (preg_match('/^FR-(\d{4,})$/', (string)$sku, $match)) {
            $next = max($next, (int)$match[1]);
        }
    }

    $missing = $db->query("SELECT id FROM catalog_products WHERE ferrat_sku IS NULL OR ferrat_sku = '' ORDER BY id")->fetchAll(PDO::FETCH_COLUMN);
    if (!$missing) {
        return;
    }

    $update = $db->prepare('UPDATE catalog_products SET ferrat_sku = ? WHERE id = ? AND (ferrat_sku IS NULL OR ferrat_sku = \'\')');
    $db->beginTransaction();
    try {
        foreach ($missing as $id) {
            do {
                $next++;
                $sku = sprintf('FR-%06d', $next);
            } while (isset($used[$sku]));
            $update->execute([$sku, $id]);
            $used[$sku] = true;
        }
        $db->commit();
    } catch (Throwable $error) {
        $db->rollBack();
        throw $error;
    }
};
