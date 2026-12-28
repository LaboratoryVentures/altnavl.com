<?php
/*
 * Settings for the altnavl.com contact and jobs forms.
 * Edit the values below; nothing in this file is shown to visitors.
 */
if (!defined('ALTN_FORM')) {
    http_response_code(404);
    exit;
}

return [
    // Where form notifications are emailed.
    'mail_to'        => 'kkatechis@goaltn.com',

    // The "From" address on notifications. It must be an @altnavl.com address so mail
    // servers trust it (see README step 4 about SPF).
    'mail_from'      => 'website@altnavl.com',
    'mail_from_name' => 'ALTN Asheville Website',

    // A folder OUTSIDE the public website folder (httpdocs), where résumés and
    // spam-protection records are stored and no web address can reach them.
    // This is the standard Plesk location for altnavl.com; create the folder in
    // Plesk File Manager (README step 2). Change only if your server differs.
    'private_dir'    => '/var/www/vhosts/altnavl.com/altnavl_private',

    // Résumé rules.
    'resume_max_bytes' => 5 * 1024 * 1024, // 5 MB (also change data-max-bytes in jobs.html)
    'resume_keep_days' => 365,             // résumés older than this are deleted automatically

    // Spam protection: maximum submissions per hour from one internet connection.
    'contact_per_hour' => 5,
    'jobs_per_hour'    => 3,
];
