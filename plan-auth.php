<?php
declare(strict_types=1);

/**
 * Единая HTTP Basic-авторизация для внутренних разделов FerratPro.
 *
 * Пароль намеренно хранится только в виде хеша. Те же учётные данные
 * используются закрытым разделом /plan/ и админкой товаров, поэтому браузер
 * повторно присылает их в API без отдельного входа.
 */
function ferratPlanCredentialsValid(): bool
{
    $username = 'plan';
    $passwordHash = '$2y$10$ajXJzB0FOEJ0UXr6TgyY9uguUj8Z0QGKFBf7cKaQYAjUrxgUjo83C';
    $providedUser = $_SERVER['PHP_AUTH_USER'] ?? '';
    $providedPassword = $_SERVER['PHP_AUTH_PW'] ?? '';

    return hash_equals($username, $providedUser)
        && password_verify($providedPassword, $passwordHash);
}

/**
 * Общая сессия нужна, чтобы после входа в /plan/ админка на публичных
 * страницах могла проверить авторизацию без повторного браузерного диалога.
 */
function ferratSessionStart(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    $secure = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443');
    session_set_cookie_params([
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => $secure,
    ]);
    session_start();
}

function ferratSessionAuthenticated(): bool
{
    if (session_status() !== PHP_SESSION_ACTIVE) {
        if (!isset($_COOKIE[session_name()])) {
            return false;
        }
        ferratSessionStart();
    }
    return !empty($_SESSION['ferrat_plan_authenticated']);
}

function ferratRememberAuth(): void
{
    ferratSessionStart();
    if (empty($_SESSION['ferrat_plan_authenticated'])) {
        session_regenerate_id(true);
        $_SESSION['ferrat_plan_authenticated'] = true;
    }
}

function ferratRequirePlanAuth(bool $challenge = true): void
{
    if (ferratPlanCredentialsValid()) {
        ferratRememberAuth();
        return;
    }

    if ($challenge) {
        header('WWW-Authenticate: Basic realm="FerratPro Plan", charset="UTF-8"');
    }
    header('HTTP/1.1 401 Unauthorized');
    exit('Требуется авторизация.');
}

// Обычные страницы /plan/ подключают файл и сразу требуют пароль. API может
// определить FERRAT_AUTH_MANUAL и ответить JSON без браузерного диалога.
if (!defined('FERRAT_AUTH_MANUAL')) {
    ferratRequirePlanAuth();
}
