/*
 * Form helpers for altnavl.com (contact and jobs pages).
 * 1. Fills in the hidden spam-protection fields (bots that don't run JavaScript leave them empty).
 * 2. Checks the résumé size before upload.
 * 3. Shows a success or error message after the form is submitted.
 */
(function () {
  'use strict';

  var loadedAt = Date.now();
  var PHONE = '828-812-2586';

  var MESSAGES = {
    common: {
      missing: ['error', 'Please complete all required fields and try again.'],
      links: ['error', 'Please remove website links from your message and try again.'],
      nojs: ['error', 'Your browser blocked part of this form. Please enable JavaScript and try again, or call us at ' + PHONE + '.'],
      busy: ['error', 'We’ve received several submissions from your connection recently. Please try again later or call us at ' + PHONE + '.'],
      error: ['error', 'Something went wrong on our end. Please try again later or call us at ' + PHONE + '.']
    },
    contact: {
      sent: ['success', 'Thank you! Your message has been sent. We’ll follow up as soon as possible.']
    },
    jobs: {
      submitted: ['success', 'Thank you! Your information and résumé have been received. We’ll keep them on file and contact you if a suitable opportunity opens.'],
      file: ['error', 'Please attach your résumé as a PDF or Word (.docx) file.'],
      rejected: ['error', 'We couldn’t accept that file. Please save your résumé as a plain PDF or Word (.docx) file and try again.'],
      toolarge: ['error', 'Your résumé is larger than 5 MB. Please attach a smaller file.']
    }
  };

  function showStatus(formName, code) {
    var box = document.getElementById('form-status');
    var set = MESSAGES[formName] || {};
    var msg = set[code] || MESSAGES.common[code];
    if (!box || !msg) return;
    box.className = 'form-status form-status-' + msg[0];
    box.setAttribute('role', msg[0] === 'error' ? 'alert' : 'status');
    box.textContent = msg[1];
    box.hidden = false;
    box.scrollIntoView({ block: 'center' });
    box.focus({ preventScroll: true });
  }

  var forms = document.querySelectorAll('form[data-form]');

  Array.prototype.forEach.call(forms, function (form) {
    var jsCheck = form.querySelector('input[name="js_check"]');
    if (jsCheck) jsCheck.value = 'ok';

    form.addEventListener('submit', function (event) {
      var elapsed = form.querySelector('input[name="form_elapsed"]');
      if (elapsed) elapsed.value = String(Date.now() - loadedAt);

      var file = form.querySelector('input[type="file"][data-max-bytes]');
      if (file && file.files && file.files[0]) {
        var max = Number(file.getAttribute('data-max-bytes'));
        if (max && file.files[0].size > max) {
          event.preventDefault();
          showStatus(form.getAttribute('data-form'), 'toolarge');
          return;
        }
      }

      var button = form.querySelector('button[type="submit"]');
      if (button) {
        button.setAttribute('data-label', button.textContent);
        button.disabled = true;
        button.textContent = 'Sending…';
      }
    });
  });

  // Re-enable the button if the visitor comes back with the browser's Back button.
  window.addEventListener('pageshow', function () {
    Array.prototype.forEach.call(document.querySelectorAll('button[data-label]'), function (button) {
      button.disabled = false;
      button.textContent = button.getAttribute('data-label');
    });
  });

  // Show the result passed back by the server (for example ?status=sent).
  var status = new URLSearchParams(window.location.search).get('status');
  if (status && forms.length) {
    showStatus(forms[0].getAttribute('data-form'), status);
  }
})();
