// ==UserScript==
// @name         Facebook Minimal Lite
// @namespace    local.facebook.minimal
// @version      1.0.0
// @description  Minimal Facebook feed with reduced rendering and autoplay
// @match        https://www.facebook.com/*
// @match        https://facebook.com/*
// @run-at       document-start
// @grant        GM_addStyle
// @grant        window.onurlchange
// @noframes
// ==/UserScript==

(() => {
    'use strict';

    const config = {
        hideSidebars: true,
        hideStories: true,
        hideReels: true,
        stopAutoplay: true,
        reduceAnimations: true,
        optimizeRendering: true,
    };

    const root = document.documentElement;
    const scope = 'html.fb-minimal';

    function isFeed() {
        return ['/', '/home.php'].includes(location.pathname);
    }

    function updatePage() {
        root.classList.toggle('fb-minimal', isFeed());
    }

    let css = '';

    if (config.hideSidebars) {
        css += `
            ${scope} [role="complementary"],
            ${scope} [role="navigation"][aria-label="Shortcuts"],
            ${scope} [role="navigation"][aria-label="Your shortcuts"],
            ${scope} [role="navigation"][aria-label="Lối tắt"],
            ${scope} [role="navigation"][aria-label="Lối tắt của bạn"] {
                display: none !important;
            }
        `;
    }

    if (config.hideStories) {
        css += `
            ${scope} [role="main"] [aria-label="Stories"],
            ${scope} [role="main"] [aria-label="Tin"],
            ${scope} [role="main"] [aria-label="Create a story"] {
                display: none !important;
            }
        `;
    }

    if (config.hideReels) {
        css += `
            ${scope} [role="main"] [aria-label="Reels"],
            ${scope} [role="main"] [aria-label="Reels and short videos"] {
                display: none !important;
            }
        `;
    }

    if (config.reduceAnimations) {
        css += `
            ${scope} [role="main"] *,
            ${scope} [role="main"] *::before,
            ${scope} [role="main"] *::after {
                animation-duration: 0.01ms !important;
                animation-iteration-count: 1 !important;
                transition-duration: 0s !important;
                scroll-behavior: auto !important;
            }
        `;
    }

    if (config.optimizeRendering) {
        css += `
            @supports (content-visibility: auto) {
                ${scope} [role="feed"] > div {
                    content-visibility: auto;
                    contain-intrinsic-size: auto 600px;
                }
            }
        `;
    }

    GM_addStyle(css);

    updatePage();
    window.addEventListener('urlchange', updatePage);
    window.addEventListener('popstate', updatePage);

    if (config.stopAutoplay) {
        const allowedVideos = new WeakSet();
        let recentInteraction = 0;

        function rememberInteraction(event) {
            if (event.isTrusted && isFeed()) {
                recentInteraction = Date.now();
            }
        }

        document.addEventListener(
            'pointerdown', rememberInteraction, true
        );

        document.addEventListener(
            'keydown', rememberInteraction, true
        );

        document.addEventListener('play', event => {
            const video = event.target;

            if (!isFeed()) return;
            if (!(video instanceof HTMLVideoElement)) return;
            if (!video.closest('[role="main"]')) return;
            if (allowedVideos.has(video)) return;

            if (Date.now() - recentInteraction < 800) {
                allowedVideos.add(video);
                return;
            }

            video.pause();
            video.autoplay = false;
            video.preload = 'none';
        }, true);

        document.addEventListener('emptied', event => {
            allowedVideos.delete(event.target);
        }, true);
    }
})();
