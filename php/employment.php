<?php
/*
 * Handles the résumé form on jobs.html.
 * Résumés are checked, renamed, and stored in the private folder outside the website,
 * never inside public_html. Résumés older than resume_keep_days are deleted automatically.
 */
declare(strict_types=1);
define('ALTN_FORM', true);
require __DIR__ . '/lib.php';

$page = 'jobs.html';
altn_require_post($page);
$settings = altn_settings();

// A file larger than the server's own limit empties the whole form; report it as "too large".
if (empty($_POST) && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
    altn_redirect($page, 'toolarge');
}

$bot = altn_bot_check();
if ($bot === 'spam') {
    altn_redirect($page, 'submitted'); // tell bots it worked; nothing is saved
}
if ($bot !== '') {
    altn_redirect($page, $bot);
}

$first   = altn_line('first_name', 60);
$last    = altn_line('last_name', 60);
$email   = altn_email('email');
$phone   = altn_phone('phone');
$work    = altn_line('work_type', 20);
$message = altn_text('message', 3000);

if ($first === '' || $last === '' || $email === '' || $phone === ''
    || !in_array($work, ['Part time', 'Full time', 'Either'], true)) {
    altn_redirect($page, 'missing');
}
if (altn_link_count($message) > 2) {
    altn_redirect($page, 'links');
}

// ---- Check the résumé file ----
$file = $_FILES['resume'] ?? null;
if (!is_array($file) || !isset($file['error']) || is_array($file['error'])) {
    altn_redirect($page, 'file');
}
if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE) {
    altn_redirect($page, 'toolarge');
}
if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
    altn_redirect($page, 'file');
}
if ($file['size'] <= 0 || $file['size'] > (int) $settings['resume_max_bytes']) {
    altn_redirect($page, 'toolarge');
}

$tmp  = $file['tmp_name'];
$ext  = strtolower(pathinfo((string) $file['name'], PATHINFO_EXTENSION));
$mime = (string) (new finfo(FILEINFO_MIME_TYPE))->file($tmp);
$head = (string) file_get_contents($tmp, false, null, 0, 8);

if ($ext === 'pdf') {
    if ($mime !== 'application/pdf' || !str_starts_with($head, '%PDF-')) {
        altn_redirect($page, 'file');
    }
    if (!altn_pdf_is_clean($tmp)) {
        altn_redirect($page, 'rejected');
    }
} elseif ($ext === 'docx') {
    $docxMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (!str_starts_with($head, "PK\x03\x04") || !in_array($mime, [$docxMime, 'application/zip', 'application/octet-stream'], true)) {
        altn_redirect($page, 'file');
    }
    if (!altn_docx_is_clean($tmp, $mime === $docxMime)) {
        altn_redirect($page, 'rejected');
    }
} else {
    altn_redirect($page, 'file');
}

// Count only valid submissions, so an applicant who picks the wrong file isn't locked out.
if (altn_rate_limited('jobs', (int) $settings['jobs_per_hour'])) {
    altn_redirect($page, 'busy');
}

// ---- Store it privately ----
$dir = altn_private_path('resumes');
if ($dir === '') {
    altn_redirect($page, 'error');
}

$id = date('Ymd-His') . '-' . bin2hex(random_bytes(6));
$target = $dir . '/' . $id . '.' . $ext;
if (!move_uploaded_file($tmp, $target)) {
    error_log('altnavl forms: could not save résumé');
    altn_redirect($page, 'error');
}
@chmod($target, 0600);

$record = [
    'id'           => $id,
    'submitted_at' => date('c'),
    'first_name'   => $first,
    'last_name'    => $last,
    'email'        => $email,
    'phone'        => $phone,
    'work_type'    => $work,
    'message'      => $message,
    'resume_file'  => basename($target),
    'delete_after' => date('Y-m-d', time() + 86400 * (int) $settings['resume_keep_days']),
];
file_put_contents($dir . '/' . $id . '.json', json_encode($record, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES), LOCK_EX);
@chmod($dir . '/' . $id . '.json', 0600);

altn_purge_old_resumes($dir, (int) $settings['resume_keep_days']);

// The notification does NOT attach the résumé; it stays in the private folder.
$body = "New future-opportunity registration from altnavl.com\n\n"
      . "Name:            $first $last\n"
      . "Email:           $email\n"
      . "Phone:           $phone\n"
      . "Work preference: $work\n"
      . "Résumé file:     " . basename($target) . " (in the private résumés folder)\n"
      . "Delete after:    " . $record['delete_after'] . "\n\n"
      . ($message !== '' ? $message . "\n" : '');

if (!altn_mail('Future applicant: ' . $first . ' ' . $last, $body, $email)) {
    error_log('altnavl forms: applicant email failed to send (résumé ' . $id . ' was saved)');
}

altn_redirect($page, 'submitted');


// ---------------------------------------------------------------------------

/** Rejects PDFs carrying scripts, launch actions, or embedded files. */
function altn_pdf_is_clean(string $path): bool
{
    $data = (string) file_get_contents($path);
    return preg_match('~/(JavaScript|JS|Launch|EmbeddedFiles?|RichMedia|XFA)(?![A-Za-z])~', $data) !== 1;
}

/** Rejects Word files with macros, ActiveX controls, or embedded objects. */
function altn_docx_is_clean(string $path, bool $mimeIsDocx): bool
{
    if (!class_exists('ZipArchive')) {
        // Can't look inside; accept only files the server positively identifies as .docx.
        return $mimeIsDocx;
    }
    $zip = new ZipArchive();
    if ($zip->open($path, ZipArchive::RDONLY) !== true) {
        return false;
    }
    $ok = $zip->numFiles > 0 && $zip->numFiles < 1000 && $zip->locateName('word/document.xml') !== false;
    $types = (string) $zip->getFromName('[Content_Types].xml');
    if (stripos($types, 'macroEnabled') !== false) {
        $ok = false;
    }
    for ($i = 0; $ok && $i < $zip->numFiles; $i++) {
        $name = (string) $zip->getNameIndex($i);
        if (preg_match('~(vbaProject|vbaData|activeX/|embeddings/|\.\.)~i', $name)) {
            $ok = false;
        }
    }
    $zip->close();
    return $ok;
}

function altn_purge_old_resumes(string $dir, int $days): void
{
    $cutoff = time() - 86400 * max(1, $days);
    foreach (glob($dir . '/*.{pdf,docx,json}', GLOB_BRACE) ?: [] as $f) {
        if (@filemtime($f) < $cutoff) {
            @unlink($f);
        }
    }
}
