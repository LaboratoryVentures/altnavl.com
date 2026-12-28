<?php
/*
 * Shared helpers for the altnavl.com forms. Included by contact.php and employment.php;
 * it does nothing when opened directly. Requires PHP 8.0 or newer.
 */
declare(strict_types=1);

if (!defined('ALTN_FORM')) {
    http_response_code(404);
    exit;
}

function altn_settings(): array
{
    static $settings = null;
    if ($settings === null) {
        $settings = require __DIR__ . '/settings.php';
    }
    return $settings;
}

/** Send the visitor back to the form page with a status code; js/forms.js shows the message. */
function altn_redirect(string $page, string $status): void
{
    header('Location: /' . $page . '?status=' . rawurlencode($status) . '#form-status', true, 303);
    exit;
}

/** Only allow POST; anything else goes back to the page. */
function altn_require_post(string $page): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
        header('Location: /' . $page, true, 303);
        exit;
    }
}

function altn_cut(string $value, int $max): string
{
    return function_exists('mb_substr') ? mb_substr($value, 0, $max, 'UTF-8') : substr($value, 0, $max);
}

/** A single-line text field: control characters and line breaks removed, length limited. */
function altn_line(string $key, int $max): string
{
    $value = $_POST[$key] ?? '';
    if (!is_string($value)) {
        return '';
    }
    $value = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $value) ?? '';   // also rejects invalid UTF-8
    $value = preg_replace('/\s+/u', ' ', $value) ?? '';
    return trim(altn_cut(trim($value), $max));
}

/** A multi-line text field: keeps line breaks, removes other control characters. */
function altn_text(string $key, int $max): string
{
    $value = $_POST[$key] ?? '';
    if (!is_string($value)) {
        return '';
    }
    $value = str_replace(["\r\n", "\r"], "\n", $value);
    $value = preg_replace('/[\x00-\x08\x0B-\x1F\x7F]/u', '', $value) ?? '';
    return trim(altn_cut($value, $max));
}

function altn_email(string $key): string
{
    $value = altn_line($key, 254);
    return filter_var($value, FILTER_VALIDATE_EMAIL) !== false ? $value : '';
}

function altn_phone(string $key): string
{
    $value = altn_line($key, 40);
    return preg_match('/^[0-9 ()+.\-x]{7,40}$/i', $value) === 1 ? $value : '';
}

/**
 * Spam checks that need no puzzle from the visitor.
 * Returns '' when the submission looks human, 'spam' for a bot (the bot is told it worked),
 * or 'nojs' when the browser did not run the page's script.
 */
function altn_bot_check(): string
{
    // Honeypot: a field hidden from people that bots fill in.
    $honeypot = $_POST['website'] ?? '';
    if (!is_string($honeypot) || $honeypot !== '') {
        return 'spam';
    }

    // Posted from another website?
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    $host = strtolower(preg_replace('/:\d+$/', '', (string) ($_SERVER['HTTP_HOST'] ?? '')) ?? '');
    if ($origin !== '' && $origin !== 'null' && strtolower((string) parse_url($origin, PHP_URL_HOST)) !== $host) {
        return 'spam';
    }

    // Set by js/forms.js. Most bots don't run JavaScript.
    if (($_POST['js_check'] ?? '') !== 'ok') {
        return 'nojs';
    }

    // People take more than 3 seconds to fill in a form; bots don't.
    $elapsed = filter_var($_POST['form_elapsed'] ?? '', FILTER_VALIDATE_INT);
    if ($elapsed === false || $elapsed < 3000) {
        return 'spam';
    }

    return '';
}

function altn_link_count(string $text): int
{
    return (int) preg_match_all('~(https?://|www\.|\[url)~i', $text);
}

/**
 * Returns a folder inside the private folder, creating it if needed.
 * Refuses (returns '') if the private folder is not set or is inside the public website.
 */
function altn_private_path(string $sub): string
{
    $base = rtrim((string) (altn_settings()['private_dir'] ?? ''), '/');
    if ($base === '' || str_contains($base, 'CPANEL_USERNAME')) {
        error_log('altnavl forms: set private_dir in php/settings.php');
        return '';
    }

    $dir = $base . '/' . $sub;
    if (!is_dir($dir) && !@mkdir($dir, 0700, true)) {
        error_log('altnavl forms: cannot create ' . $dir . ' (create ' . $base . ' in Plesk File Manager)');
        return '';
    }

    $real = realpath($dir);
    $docroot = realpath((string) ($_SERVER['DOCUMENT_ROOT'] ?? ''));
    if ($real === false) {
        return '';
    }
    if ($docroot !== false && $docroot !== '' && ($real === $docroot || str_starts_with($real, rtrim($docroot, '/') . '/'))) {
        error_log('altnavl forms: private_dir is inside the public website folder; refusing to store files there');
        return '';
    }

    // Extra safety in case the folder is ever moved under the website.
    $guard = $base . '/.htaccess';
    if (!is_file($guard)) {
        @file_put_contents($guard, "Require all denied\n");
    }

    return $real;
}

/** True when this connection has already sent $max submissions of this form in the past hour. */
function altn_rate_limited(string $form, int $max): bool
{
    $dir = altn_private_path('ratelimit');
    if ($dir === '') {
        return false;
    }

    // The IP address is stored only as a one-way hash.
    $key = hash('sha256', $form . '|' . ($_SERVER['REMOTE_ADDR'] ?? 'unknown') . '|' . __DIR__);
    $file = $dir . '/' . $key . '.json';
    $now = time();

    $handle = @fopen($file, 'c+');
    if ($handle === false) {
        return false;
    }
    flock($handle, LOCK_EX);
    $times = json_decode((string) stream_get_contents($handle), true);
    $times = array_values(array_filter(is_array($times) ? $times : [], fn ($t) => is_int($t) && $t > $now - 3600));
    $limited = count($times) >= $max;
    if (!$limited) {
        $times[] = $now;
    }
    ftruncate($handle, 0);
    rewind($handle);
    fwrite($handle, (string) json_encode($times));
    fflush($handle);
    flock($handle, LOCK_UN);
    fclose($handle);
    @chmod($file, 0600);

    // Now and then, clear out old records.
    if (random_int(1, 50) === 1) {
        foreach (glob($dir . '/*.json') ?: [] as $old) {
            if (@filemtime($old) < $now - 86400) {
                @unlink($old);
            }
        }
    }

    return $limited;
}

/** Plain-text notification email. $replyTo must already be a validated address. */
function altn_mail(string $subject, string $body, string $replyTo = ''): bool
{
    $s = altn_settings();
    $headers = [
        'From'                      => $s['mail_from_name'] . ' <' . $s['mail_from'] . '>',
        'MIME-Version'              => '1.0',
        'Content-Type'              => 'text/plain; charset=UTF-8',
        'Content-Transfer-Encoding' => '8bit',
    ];
    if ($replyTo !== '') {
        $headers['Reply-To'] = $replyTo;
    }
    if (function_exists('mb_encode_mimeheader')) {
        $subject = mb_encode_mimeheader($subject, 'UTF-8', 'B');
    }
    return mail($s['mail_to'], $subject, $body, $headers, '-f' . $s['mail_from']);
}
