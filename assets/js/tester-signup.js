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

    // ---- pop-up + confetti, for NEW sign-ups only ----
    // Extra thank-you line per app (keyed by the form's data-app).
    var THANKS = {
        optigainz: 'Thanks for joining, enjoy the gainz! 💪'
    };

    function celebrate(messageHtml, app) {
        var dialog = document.getElementById('signupDialog');
        if (!dialog || typeof dialog.showModal !== 'function') return; // inline status still shows
        dialog.querySelector('[data-dialog-message]').innerHTML = messageHtml;
        var thanks = dialog.querySelector('[data-dialog-thanks]');
        thanks.textContent = THANKS[app] || '';
        thanks.hidden = !THANKS[app];
        dialog.showModal();
        dialog.addEventListener('click', function onBackdrop(e) {
            if (e.target === dialog) { dialog.close(); dialog.removeEventListener('click', onBackdrop); }
        });
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            confetti(dialog.querySelector('.confetti-canvas'));
        }
    }

    function confetti(canvas) {
        if (!canvas || !canvas.getContext) return;
        var ctx = canvas.getContext('2d');
        var dpr = window.devicePixelRatio || 1;
        var w = canvas.width = innerWidth * dpr;
        var h = canvas.height = innerHeight * dpr;
        var colors = ['#2563eb', '#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#a855f7'];
        var pieces = [];
        // Two bursts from the bottom corners, aimed up and inwards.
        [[0.1, -1], [0.9, 1]].forEach(function (src) {
            for (var i = 0; i < 90; i++) {
                var angle = (-Math.PI / 2) + src[1] * -(0.15 + Math.random() * 0.55);
                var speed = (14 + Math.random() * 12) * dpr;
                pieces.push({
                    x: w * src[0], y: h,
                    vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
                    size: (6 + Math.random() * 6) * dpr,
                    rot: Math.random() * Math.PI, vrot: (Math.random() - 0.5) * 0.3,
                    color: colors[(Math.random() * colors.length) | 0],
                    life: 0
                });
            }
        });
        var start = performance.now();
        (function frame(now) {
            ctx.clearRect(0, 0, w, h);
            var alive = false;
            pieces.forEach(function (p) {
                p.vy += 0.35 * dpr;          // gravity
                p.vx *= 0.99; p.vy *= 0.99;  // drag
                p.x += p.vx; p.y += p.vy; p.rot += p.vrot;
                if (p.y < h + 40) alive = true;
                ctx.save();
                ctx.translate(p.x, p.y);
                ctx.rotate(p.rot);
                ctx.fillStyle = p.color;
                ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
                ctx.restore();
            });
            if (alive && now - start < 6000) requestAnimationFrame(frame);
            else ctx.clearRect(0, 0, w, h);
        })(start);
    }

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
                    var next = 'I\'ll email you once you\'ve been added in Google Play' +
                        (optIn ? ', then use <a href="' + optIn.href + '" target="_blank" rel="noopener noreferrer">the tester link</a> to join.' : '.');
                    setStatus('success', (json.duplicate ? '✅ You were already on the list. ' : '✅ You\'re on the list! ') + next);
                    if (!json.duplicate) celebrate(next, payload.app);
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
