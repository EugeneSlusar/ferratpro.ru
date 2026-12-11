<?php
declare(strict_types=1);

require dirname(__DIR__, 2) . '/plan-auth.php';

$root = dirname(__DIR__, 2);
$actFile = $root . '/ACT_COMPLETED_WORK.md';
$act = is_file($actFile) ? (string)file_get_contents($actFile) : '';

function planEscape(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function planPlural(int $number, string $one, string $few, string $many): string
{
    $mod100 = $number % 100;
    $mod10 = $number % 10;
    if ($mod100 >= 11 && $mod100 <= 14) {
        return $many;
    }
    return match ($mod10) {
        1 => $one,
        2, 3, 4 => $few,
        default => $many,
    };
}

function planHoursLabel(float $hours): string
{
    $minutes = (int)round($hours * 60);
    $whole = intdiv($minutes, 60);
    $rest = $minutes % 60;
    if ($whole === 0) {
        return $rest . ' ' . planPlural($rest, 'минута', 'минуты', 'минут');
    }
    $label = $whole . ' ' . planPlural($whole, 'час', 'часа', 'часов');
    if ($rest > 0) {
        $label .= ' ' . $rest . ' ' . planPlural($rest, 'минута', 'минуты', 'минут');
    }
    return $label;
}

function planNumber(string $value): float
{
    return (float)str_replace(',', '.', trim($value));
}

$completedStart = strpos($act, '## Выполненные работы');
$plannedStart = strpos($act, '## Запланированные работы');
$totalsStart = strpos($act, '## Итоги проекта');
$completedText = $completedStart !== false && $plannedStart !== false
    ? substr($act, $completedStart, $plannedStart - $completedStart)
    : '';
$plannedText = $plannedStart !== false && $totalsStart !== false
    ? substr($act, $plannedStart, $totalsStart - $plannedStart)
    : '';
$totalsText = $totalsStart !== false ? substr($act, $totalsStart) : '';

$completed = [];
if (preg_match_all('/^\| (\d+) \| (.+?) \| (.+?) \| (.+?) \| ([\d\s]+) ₽ \|$/mu', $completedText, $matches, PREG_SET_ORDER)) {
    foreach ($matches as $match) {
        $completed[] = [
            'number' => $match[1],
            'work' => $match[2],
            'time' => $match[3],
            'rate' => $match[4],
            'cost' => trim($match[5]),
        ];
    }
}

$plannedGroups = [];
$currentGroup = null;
foreach (preg_split('/\R/u', $plannedText) ?: [] as $line) {
    if (preg_match('/^\| \*\*(.+?)\*\* \|  \|  \|$/u', trim($line), $match)) {
        $currentGroup = $match[1];
        $plannedGroups[$currentGroup] = [];
        continue;
    }
    if ($currentGroup !== null && preg_match('/^\| (\d+) \| (.+?) \| ([\d,]+) \|$/u', trim($line), $match)) {
        $plannedGroups[$currentGroup][] = [
            'number' => $match[1],
            'work' => $match[2],
            'hours' => planNumber($match[3]),
        ];
    }
}

$totals = ['completed' => 20.75, 'planned' => 34.25, 'total' => 55.0];
if (preg_match('/^\| Выполненные работы \| ([\d,]+) \|/mu', $totalsText, $match)) {
    $totals['completed'] = planNumber($match[1]);
}
if (preg_match('/^\| Запланированные работы \| ([\d,]+) \|/mu', $totalsText, $match)) {
    $totals['planned'] = planNumber($match[1]);
}
if (preg_match('/^\| \*\*Всего по проекту\*\* \| \*\*([\d,]+)\*\* \|/mu', $totalsText, $match)) {
    $totals['total'] = planNumber($match[1]);
}
?><!doctype html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="robots" content="noindex, nofollow, noarchive, nosnippet" />
  <title>План и акт работ FerratPro</title>
  <link rel="stylesheet" href="../assets/plan.css" />
</head>
<body>
  <main>
    <header class="top">
      <div>
        <p class="eyebrow">ВНУТРЕННИЙ ДОКУМЕНТ · ОБНОВЛЕНО 11.12.2026</p>
        <h1>План и акт работ FerratPro</h1>
      </div>
      <p class="brand">FERRAT<span>PRO</span></p>
    </header>

    <section class="summary">
      <div><span>Выполнено</span><b><?= planEscape(planHoursLabel($totals['completed'])) ?></b></div>
      <div><span>Запланировано</span><b><?= planEscape(planHoursLabel($totals['planned'])) ?></b></div>
      <div><span>Всего по проекту</span><b><?= planEscape(planHoursLabel($totals['total'])) ?></b></div>
    </section>

    <nav class="document-links" aria-label="Документы проекта">
      <span>План и акт работ</span>
      <a href="titan-structure.php">Структура сайта</a>
      <a href="research.php">Исследование</a>
      <a href="technical-specification.php">Техническое задание</a>
      <a href="admin.php">Админка товаров</a>
    </nav>

    <p>Страница собирается из акта выполненных работ, чтобы часы и стоимость на плане не расходились с документом. Галочка означает выполненную работу, прочерк — задачу из плана.</p>

    <section class="group">
      <h2>Выполненные работы</h2>
      <table class="work-table">
        <thead><tr><th>№</th><th>Работа</th><th>Время</th><th>Ставка</th><th>Стоимость</th></tr></thead>
        <tbody>
        <?php foreach ($completed as $row): ?>
          <tr class="is-completed">
            <td class="status">✓ <?= planEscape($row['number']) ?></td>
            <td><?= planEscape($row['work']) ?></td>
            <td><?= planEscape($row['time']) ?></td>
            <td><?= planEscape($row['rate']) ?></td>
            <td><?= planEscape($row['cost']) ?> ₽</td>
          </tr>
        <?php endforeach; ?>
        </tbody>
      </table>
    </section>

    <section id="planned" class="group">
      <h2>План работ</h2>
      <?php foreach ($plannedGroups as $group => $rows): ?>
        <section class="group">
          <h3><?= planEscape($group) ?></h3>
          <table class="work-table">
            <thead><tr><th>Выполнено</th><th>№</th><th>Работа</th><th>Часы</th></tr></thead>
            <tbody>
            <?php foreach ($rows as $row): ?>
              <tr<?= $row['hours'] <= 0 ? ' class="is-completed"' : '' ?>>
                <td class="status" aria-label="<?= $row['hours'] <= 0 ? 'Выполнено' : 'Не выполнено' ?>"><?= $row['hours'] <= 0 ? '✓' : '—' ?></td>
                <td><?= planEscape($row['number']) ?></td>
                <td><?= planEscape($row['work']) ?></td>
                <td><?= $row['hours'] <= 0 ? '0' : planEscape(str_replace('.', ',', (string)$row['hours'])) ?></td>
              </tr>
            <?php endforeach; ?>
            </tbody>
          </table>
        </section>
      <?php endforeach; ?>
    </section>

    <section class="group">
      <h3>Итоги проекта</h3>
      <table>
        <tbody>
          <tr><td>Выполнено</td><td><?= planEscape(planHoursLabel($totals['completed'])) ?></td></tr>
          <tr><td>Запланировано</td><td><?= planEscape(planHoursLabel($totals['planned'])) ?></td></tr>
          <tr class="total"><td>Всего</td><td><?= planEscape(planHoursLabel($totals['total'])) ?></td></tr>
        </tbody>
      </table>
    </section>

    <p class="note">Страница не добавлена в меню, закрыта от индексации и предназначена для рабочего учёта проекта.</p>
  </main>
</body>
</html>
