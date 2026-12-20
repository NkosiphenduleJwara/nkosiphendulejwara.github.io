/*
 * Closed-test sign-up: <form data-tester-signup> posts to a Google Apps Script web app
 * that adds a row to a Google Sheet (setup: docs/closed-testing-signup.md).
 *
 * The body is sent as text/plain so the browser makes a "simple" request with no
 * CORS preflight, which Apps Script can't answer. The script replies with JSON
 * {ok: true} or {ok: false, error: "..."}.
 *
 * No hCaptcha here: the site uses the shared free key, so there is no secret to verify
 * it with. Spam is held back by the honeypot, a minimum fill time and the script's
 * own checks (email format, duplicates, rate limit).
 *
 * POPIA: nothing loads from Google until the visitor ticks the required consent box
 * and submits. Each row stores consent_recorded_at.
 */
(function () {
    var cfg = window.SITE_CONFIG || {};
    var fallbackEmail = (cfg.requestEmail || []).join('@');
    var url = cfg.testerSignupUrl || '';
    var urlReady = /^https:\/\/script\.google\.com\//.test(url);
    var MIN_FILL_MS = 2500;

    document.querySelectorAll('[data-request-email]').forEach(function (el) {
        el.textContent = fallbackEmail;
        if (el.tagName === 'A') el.href = 'mailto:' + fallbackEmail;
    });

    var forms = document.querySelectorAll('form[data-tester-signup]');
    Array.prototype.forEach.call(forms, function (form) {
        var status = form.querySelector('.form-status');
        var button = form.querySelector('[type="submit"]');
        var openedAt = Date.now();

        function setStatus(kind, html) {
            if (!status) return;
            status.className = 'form-status' + (kind ? ' is-' + kind : '');
            status.innerHTML = html;
        }

        function mailtoHref(email, name) {
            var body = 'Please add me to the Opti Gainz Track AI closed test.\n\n' +
                'Play Store email: ' + email + '\n' +
                'Name: ' + (name || 'Not provided');
            return 'mailto:' + fallbackEmail +
                '?subject=' + encodeURIComponent('Opti Gainz Track AI - Closed test sign-up') +
                '&body=' + encodeURIComponent(body);
        }

        function fallback(reason, email, name) {
            setStatus('error', reason + ' You can <a href="' + mailtoHref(email, name).replace(/"/g, '&quot;') +
                '">send it by email instead</a> (opens your email app with the details filled in).');
        }

        form.addEventListener('submit', function (event) {
            event.preventDefault();

            var trap = form.querySelector('[name="botcheck"]');
            if (trap && trap.checked) return;
            if (!form.reportValidity()) return;

            var email = form.elements.email.value.trim().toLowerCase();
            var name = form.elements.name ? form.elements.name.value.trim() : '';

            if (!urlReady) {
                fallback('Online sign-up is not set up yet.', email, name);
                return;
            }
            if (Date.now() - openedAt < MIN_FILL_MS) {
                setStatus('error', 'That was quick! Please wait a moment and try again.');
                return;
            }

            var payload = {
                app: form.getAttribute('data-app') || '',
                email: email,
                name: name,
                popia_consent: 'Yes',
                consent_recorded_at: new Date().toISOString(),
                page: location.pathname
            };

            if (button) button.disabled = true;
            setStatus('', 'Sending…');

            fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                body: JSON.stringify(payload)
            })
                .then(function (res) { return res.json(); })
                .then(function (json) {
                    if (!json || !json.ok) throw new Error((json && json.error) || 'failed');
                    var optIn = document.getElementById('optInLink');
                    setStatus('success', (json.duplicate
                        ? '✅ You were already on the list. '
                        : '✅ You\'re on the list! ') +
                        'I\'ll email you once you\'ve been added in Google Play' +
                        (optIn ? ', then use <a href="' + optIn.href + '" target="_blank" rel="noopener noreferrer">the tester link</a> to join.' : '.'));
                    form.reset();
                })
                .catch(function (err) {
                    var msg = err && err.message === 'invalid_email'
                        ? 'That email doesn\'t look right. Please check it.'
                        : 'Sorry, the sign-up could not be sent right now.';
                    if (err && err.message === 'invalid_email') setStatus('error', msg);
                    else fallback(msg, email, name);
                })
                .then(function () {
                    if (button) button.disabled = false;
                });
        });
    });
})();
