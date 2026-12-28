<?php
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); exit('Method not allowed.'); }
function clean($value) { return trim(str_replace(["\r", "\n"], ' ', $value ?? '')); }
$name = clean($_POST['name'] ?? '');
$email = filter_var($_POST['email'] ?? '', FILTER_VALIDATE_EMAIL);
$phone = clean($_POST['phone'] ?? '');
$subject = clean($_POST['subject'] ?? 'Website contact');
$message = trim($_POST['message'] ?? '');
if (!$name || !$email || !$message) { http_response_code(400); exit('Please complete all required fields.'); }
$body = "Name: $name\nEmail: $email\nPhone: $phone\n\n$message";
$headers = "From: website@altnavl.com\r\nReply-To: $email\r\nContent-Type: text/plain; charset=UTF-8";
$sent = mail('kkatechis@goaltn.com', "Website contact: $subject", $body, $headers);
if (!$sent) { http_response_code(500); exit('Your message could not be sent. Please call 828-812-2586.'); }
header('Location: ../contact.html?sent=1');
