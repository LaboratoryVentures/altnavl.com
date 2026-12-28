ANY LAB TEST NOW ASHEVILLE — STAFF & CAREERS PORTAL

Upload the CONTENTS of this folder to the public web directory for altnavl.com.

Structure:
  index.html
  jobs.html
  contact.html
  assets/images/        website pictures, graphics, and ALTN logo
  assets/videos/        website movie and video files
  css/styles.css
  php/contact.php
  php/employment.php
  uploads/resumes/.htaccess

Before launch:
1. Confirm PHP mail is configured by the hosting provider.
2. Confirm the PHP process can write to uploads/resumes.
3. Keep uploads/resumes blocked from public web access. The supplied .htaccess does this on Apache; configure an equivalent deny rule if the server uses Nginx or IIS.
4. Test both forms and verify messages arrive at kkatechis@goaltn.com.
5. The Team Intranet links point directly to https://intranet.altnavl.com/.
6. Add pictures to assets/images and movies to assets/videos. Each folder contains a short usage example.

Audience:
This site is intended only for internal staff and potential employees. Every page includes noindex, nofollow, and noarchive directives. These directives discourage search indexing but do not provide access control; protect internal resources at https://intranet.altnavl.com/ with authentication.

The supplied blue-and-black ALTN logo is stored at assets/images/altn-logo-blue-black.png and is linked to the home page from every page header.
