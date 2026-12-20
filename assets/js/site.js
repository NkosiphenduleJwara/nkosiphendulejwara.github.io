// Shared behaviour for every page: theme toggle, mobile menu, footer year, legacy links.
(function () {
    var root = document.documentElement;

    // Store listings link to /#delete-account. Send those visitors straight to the form.
    if ((location.pathname === '/' || location.pathname === '/index.html') && location.hash === '#delete-account') {
        location.replace('/delete-account/' + location.search);
        return;
    }

    // Theme toggle. The initial class is set by the inline snippet in <head> to avoid a flash.
    var toggle = document.getElementById('darkModeToggle');
    var icon = document.getElementById('themeIcon');

    function syncIcon() {
        var dark = root.classList.contains('dark-mode');
        if (icon) icon.textContent = dark ? '☀️' : '🌙';
        if (toggle) toggle.setAttribute('aria-pressed', dark ? 'true' : 'false');
    }

    syncIcon();

    if (toggle) {
        toggle.addEventListener('click', function () {
            root.classList.toggle('dark-mode');
            try {
                localStorage.setItem('theme', root.classList.contains('dark-mode') ? 'dark' : 'light');
            } catch (e) { /* storage blocked: theme just won't persist */ }
            syncIcon();
            document.dispatchEvent(new CustomEvent('themechange'));
        });
    }

    // Mobile menu
    var hamburger = document.getElementById('hamburger');
    var navMenu = document.getElementById('navMenu');

    function setMenu(open) {
        if (!hamburger || !navMenu) return;
        hamburger.classList.toggle('active', open);
        navMenu.classList.toggle('active', open);
        hamburger.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    if (hamburger && navMenu) {
        hamburger.addEventListener('click', function () {
            setMenu(!navMenu.classList.contains('active'));
        });
        navMenu.querySelectorAll('a').forEach(function (link) {
            link.addEventListener('click', function () { setMenu(false); });
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') setMenu(false);
        });
    }

    var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Blueprint glow: grid lights up under the cursor (styles.css, body::after).
    // Mouse/trackpad only; skipped when the visitor asks for less motion.
    if (window.matchMedia('(pointer: fine)').matches && !reduceMotion.matches) {
        var mx = 0, my = 0, queued = false;
        var paint = function () {
            queued = false;
            root.style.setProperty('--mx', mx + 'px');
            root.style.setProperty('--my', my + 'px');
            root.style.setProperty('--bp-glow-on', '1');
        };
        document.addEventListener('pointermove', function (e) {
            if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
            mx = e.clientX;
            my = e.clientY;
            if (!queued) { queued = true; requestAnimationFrame(paint); }
        }, { passive: true });
        var hideGlow = function () { root.style.setProperty('--bp-glow-on', '0'); };
        document.documentElement.addEventListener('pointerleave', hideGlow);
        window.addEventListener('blur', hideGlow);
    }

    // Hover glow ring (styles.css): line the ring's grid up with the page grid.
    // The page grid is fixed to the viewport; the ring moves with its element
    // (and its hover lift), so offset the ring's background to match.
    var GLOW = '.skill-card, .project-card, .app-card, .education-card, .contact-item, .info-tile, .btn, .btn-solid, .back-to-top, .cta-join';
    var alignRing = function (el) {
        var cs = getComputedStyle(el);
        var ring = parseFloat(getComputedStyle(el, '::after').getPropertyValue('--ring')) || 28;
        var lift = parseFloat(cs.getPropertyValue('--lift')) || 0;
        var shift = cs.transform && cs.transform !== 'none' ? new DOMMatrix(cs.transform).m42 : 0;
        var r = el.getBoundingClientRect();
        var top = r.top - shift + lift; // where it ends up once lifted
        el.style.setProperty('--gx', (ring - r.left) + 'px');
        el.style.setProperty('--gy', (ring - top) + 'px');
    };
    var alignFrom = function (node) {
        var el = node && node.closest ? node.closest(GLOW) : null;
        while (el) {
            alignRing(el);
            el = el.parentElement ? el.parentElement.closest(GLOW) : null;
        }
    };
    document.addEventListener('pointerover', function (e) { alignFrom(e.target); }, { passive: true });
    document.addEventListener('focusin', function (e) { alignFrom(e.target); });
    var ringQueued = false;
    window.addEventListener('scroll', function () {
        if (ringQueued) return;
        ringQueued = true;
        requestAnimationFrame(function () {
            ringQueued = false;
            document.querySelectorAll(':hover').forEach(function (el) { if (el.matches(GLOW)) alignRing(el); });
        });
    }, { passive: true });

    // Back to top (footer). href="#top" still works without JS.
    document.querySelectorAll('[data-back-to-top]').forEach(function (link) {
        link.addEventListener('click', function (e) {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
            // Put keyboard focus back at the top of the page without a second jump.
            document.body.setAttribute('tabindex', '-1');
            document.body.focus({ preventScroll: true });
            document.body.addEventListener('blur', function () {
                document.body.removeAttribute('tabindex');
            }, { once: true });
        });
    });

    // Hero typing line (home page): type a phrase, hold 3.3s to read, delete, next phrase.
    // The real subtitle stays in the page for screen readers; this line is aria-hidden.
    var typedLine = document.querySelector('.hero-typed');
    var typedText = typedLine && typedLine.querySelector('[data-typed]');
    if (typedLine && typedText) {
        var phrases = [];
        try { phrases = JSON.parse(typedLine.getAttribute('data-phrases') || '[]'); } catch (e) { /* keep the default text */ }
        if (reduceMotion.matches || phrases.length < 2) {
            typedText.textContent = typedLine.getAttribute('data-static') || typedText.textContent;
        } else {
            var pi = 0, ci = phrases[0].length, deleting = false;
            typedText.textContent = phrases[0];
            var step = function () {
                if (document.hidden) { setTimeout(step, 500); return; }
                var phrase = phrases[pi];
                var delay;
                if (!deleting) {
                    if (ci < phrase.length) { ci++; delay = 75; }
                    else { deleting = true; delay = 3300; } // reading time
                } else if (ci > 0) {
                    ci--; delay = 40;
                } else {
                    deleting = false;
                    pi = (pi + 1) % phrases.length;
                    phrase = phrases[pi];
                    delay = 600;
                }
                typedText.textContent = phrase.slice(0, ci);
                setTimeout(step, delay);
            };
            setTimeout(step, 1600);
        }
    }

    // Skill emojis: animate on hover (CSS). On touch screens, play once as each card scrolls in.
    if (window.matchMedia('(hover: none)').matches && !reduceMotion.matches && 'IntersectionObserver' in window) {
        var skillObserver = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    skillObserver.unobserve(entry.target);
                }
            });
        }, { threshold: 0.6 });
        document.querySelectorAll('.skill-card').forEach(function (card) { skillObserver.observe(card); });
    }

    // Footer year
    document.querySelectorAll('[data-year]').forEach(function (el) {
        el.textContent = new Date().getFullYear();
    });
})();
