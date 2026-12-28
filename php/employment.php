<?php
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); exit('Method not allowed.'); }
function clean($value) { return trim(str_replace(["\r", "\n"], ' ', $value ?? '')); }
$first = clean($_POST['first_name'] ?? ''); $last = clean($_POST['last_name'] ?? '');
$email = filter_var($_POST['email'] ?? '', FILTER_VALIDATE_EMAIL); $phone = clean($_POST['phone'] ?? '');
$work = clean($_POST['work_type'] ?? ''); $message = trim($_POST['message'] ?? '');
if (!$first || !$last || !$email || !$phone || !in_array($work, ['Part time','Full time','Either'], true)) { http_response_code(400); exit('Please complete all required fields.'); }
if (!isset($_FILES['resume']) || $_FILES['resume']['error'] !== UPLOAD_ERR_OK || $_FILES['resume']['size'] > 5242880) { http_response_code(400); exit('Please attach a résumé no larger than 5 MB.'); }
$allowed = ['pdf'=>'application/pdf','doc'=>'application/msword','docx'=>'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
$ext = strtolower(pathinfo($_FILES['resume']['name'], PATHINFO_EXTENSION));
$mime = (new finfo(FILEINFO_MIME_TYPE))->file($_FILES['resume']['tmp_name']);
if (!isset($allowed[$ext]) || $allowed[$ext] !== $mime) { http_response_code(400); exit('Only PDF, DOC, and DOCX files are accepted.'); }
$uploadDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'resumes';
if (!is_dir($uploadDir) && !mkdir($uploadDir, 0750, true)) { http_response_code(500); exit('Upload directory is unavailable.'); }
$safeName = date('Ymd-His') . '-' . bin2hex(random_bytes(6)) . '.' . $ext;
if (!move_uploaded_file($_FILES['resume']['tmp_name'], $uploadDir . DIRECTORY_SEPARATOR . $safeName)) { http_response_code(500); exit('The résumé could not be saved.'); }
$body = "Applicant: $first $last\nEmail: $email\nPhone: $phone\nWork preference: $work\nSaved résumé: $safeName\n\n$message";
$headers = "From: website@altnavl.com\r\nReply-To: $email\r\nContent-Type: text/plain; charset=UTF-8";
mail('kkatechis@goaltn.com', "Future applicant: $first $last", $body, $headers);
header('Location: ../jobs.html?submitted=1');
