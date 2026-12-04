<?php
declare(strict_types=1);

// CLI-only importer; credentials never live in the public_html directory.
if (PHP_SAPI !== 'cli') {
    exit(1);
}

$root = dirname(__DIR__);
$envFile = $root . '/.env';
$csvFile = $root . '/documents/Номенклатура_FerratPro_черновик_для_согласования.csv';

function configuration(string $path): array
{
    if (!is_file($path)) {
        throw new RuntimeException('Создайте .env из .env.example и укажите ключ и ID таблицы.');
    }
    $values = [];
    foreach (file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#') {
            continue;
        }
        $parts = explode('=', $line, 2);
        if (count($parts) === 2) {
            $values[trim($parts[0])] = trim(trim($parts[1]), " \t\"'");
        }
    }
    foreach (['GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE', 'GOOGLE_SHEETS_SPREADSHEET_ID'] as $name) {
        if (empty($values[$name])) {
            throw new RuntimeException("Не задано {$name} в .env.");
        }
    }
    if (!preg_match('/^[A-Za-z0-9_-]+$/', $values['GOOGLE_SHEETS_SPREADSHEET_ID'])) {
        throw new RuntimeException('Некорректный ID таблицы Google.');
    }
    if (str_starts_with($values['GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE'], '~/')) {
        $values['GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE'] = getenv('HOME') . substr($values['GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE'], 1);
    }
    if (!is_file($values['GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE']) || !is_readable($values['GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE'])) {
        throw new RuntimeException('Ключ сервисного аккаунта недоступен по указанному пути.');
    }
    return $values;
}

function base64Url(string $value): string
{
    return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
}

function requestJson(string $url, string $method, array $headers, ?array $payload = null): array
{
    $curl = curl_init($url);
    if ($payload !== null) {
        $headers[] = 'Content-Type: application/json';
    }
    curl_setopt_array($curl, [
        CURLOPT_CUSTOMREQUEST => $method,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 60,
    ]);
    if ($payload !== null) {
        curl_setopt($curl, CURLOPT_POSTFIELDS, json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
    }
    $body = curl_exec($curl);
    $error = curl_error($curl);
    $status = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    if ($body === false) {
        throw new RuntimeException('Ошибка подключения к Google: ' . $error);
    }
    $data = json_decode($body, true);
    if ($status < 200 || $status >= 300 || !is_array($data)) {
        $message = is_array($data) ? ($data['error']['message'] ?? 'HTTP ' . $status) : 'HTTP ' . $status;
        throw new RuntimeException('Google API: ' . $message);
    }
    return $data;
}

function accessToken(string $keyFile): string
{
    $key = json_decode((string)file_get_contents($keyFile), true);
    if (!is_array($key) || empty($key['client_email']) || empty($key['private_key'])) {
        throw new RuntimeException('Некорректный ключ сервисного аккаунта.');
    }
    // The token endpoint is fixed: do not send a signed assertion to a URL from a key file.
    $tokenUrl = 'https://oauth2.googleapis.com/token';
    $now = time();
    $unsigned = base64Url(json_encode(['alg' => 'RS256', 'typ' => 'JWT']))
        . '.' . base64Url(json_encode([
            'iss' => $key['client_email'],
            'scope' => 'https://www.googleapis.com/auth/spreadsheets',
            'aud' => $tokenUrl,
            'iat' => $now,
            'exp' => $now + 3600,
        ]));
    if (!openssl_sign($unsigned, $signature, $key['private_key'], OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('Не удалось подписать запрос сервисного аккаунта.');
    }
    $curl = curl_init($tokenUrl);
    curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query([
            'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            'assertion' => $unsigned . '.' . base64Url($signature),
        ]),
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 10,
        CURLOPT_TIMEOUT => 30,
    ]);
    $body = curl_exec($curl);
    $status = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    $data = $body === false ? null : json_decode($body, true);
    if ($status !== 200 || empty($data['access_token'])) {
        throw new RuntimeException('Google не выдал токен. Проверьте ключ и включение Google Sheets API.');
    }
    return $data['access_token'];
}

function catalogRows(string $path): array
{
    if (!is_file($path)) {
        throw new RuntimeException('CSV каталога отсутствует на сервере: ' . $path);
    }
    $file = fopen($path, 'rb');
    if ($file === false) {
        throw new RuntimeException('Не найден CSV каталога.');
    }
    $rows = [];
    while (($row = fgetcsv($file, 0, ';', '"', '\\')) !== false) {
        if (isset($row[0])) {
            $row[0] = preg_replace('/^\xEF\xBB\xBF/', '', $row[0]);
        }
        // All fields remain strings (especially temporary SKUs and source prices).
        $rows[] = $row;
    }
    fclose($file);
    if (count($rows) < 2) {
        throw new RuntimeException('CSV каталога пуст.');
    }
    $columns = count($rows[0]);
    foreach ($rows as $index => $row) {
        if (count($row) !== $columns) {
            throw new RuntimeException('Неверное число столбцов в CSV, строка ' . ($index + 1));
        }
    }
    return $rows;
}

try {
    if (!extension_loaded('curl') || !extension_loaded('openssl')) {
        throw new RuntimeException('Требуются расширения PHP curl и openssl.');
    }
    $config = configuration($envFile);
    $rows = catalogRows($csvFile);
    $token = accessToken($config['GOOGLE_SHEETS_SERVICE_ACCOUNT_FILE']);
    $headers = ['Authorization: Bearer ' . $token];
    $url = 'https://sheets.googleapis.com/v4/spreadsheets/' . rawurlencode($config['GOOGLE_SHEETS_SPREADSHEET_ID']);
    $spreadsheet = requestJson($url . '?fields=sheets(properties(sheetId,title,gridProperties))', 'GET', $headers);
    $title = 'Номенклатура — черновик';
    foreach ($spreadsheet['sheets'] ?? [] as $sheet) {
        if (($sheet['properties']['title'] ?? '') === $title) {
            throw new RuntimeException('Лист «' . $title . '» уже существует. Импорт отменён, чтобы не затереть согласования.');
        }
    }
    $sheet = requestJson($url . ':batchUpdate', 'POST', $headers, [
        'requests' => [
            ['addSheet' => ['properties' => [
                'title' => $title,
                'gridProperties' => ['rowCount' => max(1000, count($rows) + 1), 'columnCount' => max(26, count($rows[0])), 'frozenRowCount' => 1],
            ]]],
        ],
    ]);
    $sheetId = $sheet['replies'][0]['addSheet']['properties']['sheetId'] ?? null;
    if ($sheetId === null) {
        throw new RuntimeException('Google не вернул ID созданного листа.');
    }
    // Send in batches so failures never affect unrelated tabs; reruns refuse to overwrite.
    foreach (array_chunk($rows, 100) as $chunkIndex => $chunk) {
        $start = $chunkIndex * 100 + 1;
        $range = rawurlencode("'" . $title . "'!A" . $start);
        requestJson($url . '/values/' . $range . '?valueInputOption=RAW', 'PUT', $headers, [
            'majorDimension' => 'ROWS',
            'values' => $chunk,
        ]);
    }
    echo 'Импортировано ' . (count($rows) - 1) . ' товаров: https://docs.google.com/spreadsheets/d/'
        . $config['GOOGLE_SHEETS_SPREADSHEET_ID'] . '/edit#gid=' . $sheetId . PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . PHP_EOL);
    exit(1);
}
