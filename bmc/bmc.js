/**
 * Buy Me a Coffee — one script, configurable, reusable across domains.
 *
 *   <script src="https://raphi.website/bmc.js" data-id="raphi"></script>
 *
 * This bundles three things that used to be separate: the widget loader, the
 * fish icon override, and a fix for the widget's broken "show the message
 * once" logic.
 *
 * OPTIONS  (all optional; data-id is the only one worth setting)
 *
 *   data-id            BMC username.                      default "raphi"
 *   data-message       Bubble text. Empty disables it.
 *   data-description   Text inside the panel.
 *   data-color         Panel accent colour.                default #79D6B5
 *   data-position      "right" | "left"                    default right
 *   data-x-margin      px from that edge.                  default 10
 *   data-y-margin      px from the bottom.                 default 10
 *   data-once          "session" | "day" | "always"        default session
 *                      session — once per browser tab session
 *                      day     — once per 24 hours
 *                      always  — every page load (the vendor default)
 *   data-icon          "fish" | "coffee" | any image URL   default fish
 *   data-button-color  Colour of the round button.         default #81d2ca
 *
 * Safe to include on a page that has no other BMC tag; it will not add a
 * second widget if one is already present.
 */
(function () {
    'use strict';

    // document.currentScript is null for async scripts, so fall back to the
    // last matching tag — this file may be loaded from any domain.
    var me = document.currentScript;
    if (!me) {
        var all = document.querySelectorAll('script[src*="bmc"]');
        me = all.length ? all[all.length - 1] : null;
    }
    var d = (me && me.dataset) || {};

    var cfg = {
        id:          d.id          || 'raphi',
        description: d.description || 'שטיצט מיר אונטער מיט אַ הערינג!',
        message:     d.message === undefined
                       ? 'סײַ אַ קאַװע סײַ אַ פֿיש, װאָס איר קענט מיר געבן איז אַ הילף'
                       : d.message,
        color:       d.color       || '#79D6B5',
        position:    d.position    || 'right',
        xMargin:     d.xMargin     || '10',
        yMargin:     d.yMargin     || '10',
        once:        d.once        || 'session',
        icon:        d.icon        || 'fish',
        buttonColor: d.buttonColor || '#81d2ca'
    };

    // ------------------------------------------------------------------
    // Has the message already been shown?
    // ------------------------------------------------------------------
    var KEY = 'bmc_message_seen';

    function readCookie(name) {
        var parts = ('; ' + document.cookie).split('; ' + name + '=');
        return parts.length === 2 ? parts.pop().split(';').shift() : null;
    }

    function writeCookie(name, value, maxAgeSeconds) {
        var c = name + '=' + value + ';path=/;SameSite=Lax';
        if (maxAgeSeconds) { c += ';max-age=' + maxAgeSeconds; }
        if (location.protocol === 'https:') { c += ';Secure'; }
        try { document.cookie = c; } catch (e) { /* nothing to do */ }
    }

    function alreadyShown() {
        if (cfg.once === 'always') { return false; }

        if (cfg.once === 'day') {
            // localStorage is shared across tabs, so it was never affected by
            // the problem above; the cookie is only a fallback for when
            // storage is blocked outright.
            try {
                var at = parseInt(localStorage.getItem(KEY) || '0', 10);
                if (at && (Date.now() - at) < 86400000) { return true; }
                localStorage.setItem(KEY, String(Date.now()));
                return false;
            } catch (e) {
                if (readCookie(KEY)) { return true; }
                writeCookie(KEY, '1', 86400);
                return false;
            }
        }

        // Default: once per browser session, across tabs.
        if (readCookie(KEY) === '1') { return true; }
        writeCookie(KEY, '1', 0);

        // If cookies are refused the write silently does nothing, so fall
        // back to per-tab storage rather than showing the message forever.
        if (readCookie(KEY) !== '1') {
            try {
                if (sessionStorage.getItem(KEY) === '1') { return true; }
                sessionStorage.setItem(KEY, '1');
            } catch (e) { /* storage blocked too; show it and move on */ }
        }
        return false;
    }

    // ------------------------------------------------------------------
    // Icon
    // ------------------------------------------------------------------
    function nextTo(name) {
        try {
            return new URL(name, me && me.src ? me.src : location.href).href;
        } catch (e) {
            return name;
        }
    }


    function iconSrc() {
        if (cfg.icon === 'coffee') { return null; }      // leave BMC's own
        if (cfg.icon === 'fish')   { return nextTo('fish.png'); }
        return cfg.icon;                                 // an explicit URL
    }

    function paint(btn) {
        var src = iconSrc();
        if (cfg.buttonColor) { btn.style.background = cfg.buttonColor; }
        if (!src) { return; }
        var img = btn.querySelector('img');
        // When the panel is open the button shows a chevron instead of an
        // image. Leave that alone, or the close affordance disappears.
        if (!img) { return; }
        if (img.getAttribute('src') === src) { return; }

        // Only swap once the replacement is known to load.
        //
        // Assigning a src that 404s does not leave the old icon in place —
        // it replaces a perfectly good coffee cup with a broken-image glyph.
        // The fish is a separate file now, so "not deployed yet" is a real
        // state, and it should degrade to the vendor's own icon rather than
        // to a visibly broken button. The result is cached, so the repaints
        // driven by the MutationObserver cost nothing.
        probeIcon(src, function (ok) {
            if (!ok) { return; }                       // keep the coffee cup
            var now = btn.querySelector('img');        // may have been redrawn
            if (!now || now.getAttribute('src') === src) { return; }
            now.setAttribute('src', src);
            now.setAttribute('alt', 'Support me');
            now.style.height = '36px';
            now.style.width  = '36px';
        });
    }

    var iconState = null;      // null = untested, true = loads, false = missing
    var iconWaiting = [];

    function probeIcon(src, then) {
        if (iconState !== null) { then(iconState); return; }
        iconWaiting.push(then);
        if (iconWaiting.length > 1) { return; }        // probe already running
        var probe = new Image();
        probe.onload = function () { settleIcon(true); };
        probe.onerror = function () {
            // Say why, once. A missing icon is a deployment step that was
            // skipped, and silence makes that hard to find.
            if (window.console && console.warn) {
                console.warn('bmc.js: icon not found at ' + src
                           + ' — using the default. See admin/extract_fish.php');
            }
            settleIcon(false);
        };
        probe.src = src;
    }

    function settleIcon(ok) {
        iconState = ok;
        var queued = iconWaiting;
        iconWaiting = [];
        for (var i = 0; i < queued.length; i++) { queued[i](ok); }
    }

    function watchButton() {
        function attach(btn) {
            paint(btn);
            // The widget rewrites innerHTML when the panel opens and closes,
            // which throws the icon away. Repaint whenever that happens.
            new MutationObserver(function () { paint(btn); })
                .observe(btn, { childList: true, subtree: true });
        }
        var existing = document.getElementById('bmc-wbtn');
        if (existing) { attach(existing); return; }
        var watcher = new MutationObserver(function () {
            var btn = document.getElementById('bmc-wbtn');
            if (btn) { watcher.disconnect(); attach(btn); }
        });
        watcher.observe(document.documentElement,
                        { childList: true, subtree: true });
    }

    // ------------------------------------------------------------------
    // Load the widget
    // ------------------------------------------------------------------
    if (document.querySelector('script[data-name="BMC-Widget"]')) {
        // Something already loaded it. Still fix the icon.
        watchButton();
        return;
    }

    var s = document.createElement('script');
    s.setAttribute('data-name', 'BMC-Widget');
    s.src = 'https://cdnjs.buymeacoffee.com/1.0.0/widget.prod.min.js';
    s.setAttribute('data-id', cfg.id);
    s.setAttribute('data-description', cfg.description);
    s.setAttribute('data-message', alreadyShown() ? '' : cfg.message);
    s.setAttribute('data-color', cfg.color);
    s.setAttribute('data-position', cfg.position);
    s.setAttribute('data-x_margin', cfg.xMargin);
    s.setAttribute('data-y_margin', cfg.yMargin);
    // Keep execution order deterministic if a page loads several of these.
    s.async = false;
    s.onload = whenLoaded;
    (document.head || document.documentElement).appendChild(s);

    watchButton();

    function fireDomContentLoaded() {
        var ev;
        try {
            ev = new Event('DOMContentLoaded', { bubbles: true, cancelable: true });
        } catch (e) {                       // older browsers
            ev = document.createEvent('Event');
            ev.initEvent('DOMContentLoaded', true, true);
        }
        window.dispatchEvent(ev);
    }

    function ensureBuilt() {
        if (document.getElementById('bmc-wbtn')) { return; }  // already there
        fireDomContentLoaded();
    }

    function whenLoaded() {
        if (document.readyState === 'loading') {
            // The real event is still to come; the widget will catch it.
            // Verify afterwards rather than assuming.
            document.addEventListener('DOMContentLoaded', function () {
                setTimeout(ensureBuilt, 0);
            }, { once: true });
        } else {
            // Already past it — the widget's own listener will never run.
            setTimeout(ensureBuilt, 0);
        }
    }
})();
