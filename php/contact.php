<?php
/* Handles the form on contact.html. */
declare(strict_types=1);
define('ALTN_FORM', true);
require __DIR__ . '/lib.php';

$page = 'contact.html';
altn_require_post($page);

$bot = altn_bot_check();
if ($bot === 'spam') {
    altn_redirect($page, 'sent'); // tell bots it worked; nothing is sent
}
if ($bot !== '') {
    altn_redirect($page, $bot);
}

$name    = altn_line('name', 100);
$email   = altn_email('email');
$phone   = altn_line('phone', 40);
$subject = altn_line('subject', 150);
$message = altn_text('message', 5000);

if ($name === '' || $email === '' || $subject === '' || $message === '') {
    altn_redirect($page, 'missing');
}
if (altn_link_count($subject . ' ' . $message) > 2) {
    altn_redirect($page, 'links');
}
if (altn_rate_limited('contact', (int) altn_settings()['contact_per_hour'])) {
    altn_redirect($page, 'busy');
}

$body = "New message from the altnavl.com contact form\n\n"
      . "Name:    $name\n"
      . "Email:   $email\n"
      . "Phone:   " . ($phone !== '' ? $phone : '(not given)') . "\n"
      . "Subject: $subject\n\n"
      . $message . "\n";

if (!altn_mail('Website contact: ' . $subject, $body, $email)) {
    error_log('altnavl forms: contact email failed to send');
    altn_redirect($page, 'error');
}

altn_redirect($page, 'sent');
