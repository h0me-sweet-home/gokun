// ==UserScript==
// @name         Facebook Author Lane
// @namespace    local.facebook.minimal
// @version      1.0.0
// @description  Place the original author header beside each desktop Home feed post.
// @match        https://www.facebook.com/*
// @match        https://facebook.com/*
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        window.onurlchange
// @noframes
// ==/UserScript==

(() => {
    'use strict';
    const desktop = matchMedia('(min-width: 1100px)');
    const heading = 'h2,h3,h4,[role="heading"],strong,a[role="link"] [dir="auto"]';
    const avatar = 'svg image,img';
    const boundary = '[data-pagelet^="FeedUnit"],[role="article"],article,[role="feed"] > *';
    const ignore = '[role="dialog"],[role="comment"],[role="navigation"],[contenteditable="true"],[aria-label^="Comment by"],[aria-label^="Reply by"],.fcm-attachment';
    const body = '[data-ad-preview="message"],[data-ad-comet-preview="message"],[data-ad-rendering-role="story_message"],[role="toolbar"],[aria-label="Like"],[contenteditable="true"],video,.fcm-attachment';
    GM_addStyle(`
        .fal-wide {
            width:var(--fal-width) !important; max-width:none !important;
            flex-shrink:0 !important; box-sizing:border-box !important;
        }
        .fal-row {
            position:relative !important; box-sizing:border-box !important;
            padding-left:var(--fal-lane) !important; padding-top:7px !important;
            min-height:var(--fal-height,64px) !important;
        }
        .fal-header {
            position:absolute !important; top:0 !important; left:0 !important;
            width:var(--fal-lane) !important; max-width:none !important;
            margin:0 !important; box-sizing:border-box !important;
            padding:10px 8px 8px 10px !important;
            border-right:1px solid #8883;
            overflow-wrap:anywhere; text-align:start;
        }
        .fal-header :is(h2,h3,h4,strong,[role="heading"],a) {
            white-space:normal !important; overflow-wrap:anywhere;
        }
        .fal-header div { min-width:0 }
        .fal-row .fcm-attachment.fcm-lane {
            left:var(--fal-preview-left) !important;
            width:var(--fal-preview-width) !important;
        }
    `);

    const rows = new Map();
    const wide = new Set();
    const seen = new Set();
    let frame = 0, resizeTimer;
    const heights = new ResizeObserver(records => {
        for (const {target} of records) {
            const row = target.parentElement;
            if (rows.get(row) === target)
                row.style.setProperty('--fal-height',Math.ceil(target.getBoundingClientRect().height + 3) + 'px');
        }
    });

    function widen(row) {
        // Expand only the centered column. Leave its left edge beside the media lane.
        const viewport = document.documentElement.clientWidth;
        const path = [];
        for (let p = row; p && p !== document.body; p = p.parentElement) {
            if (wide.has(p)) break;
            const r = p.getBoundingClientRect();
            if (r.width > 760 || r.width < 480 || Math.abs(r.left + r.right - viewport) > 60) break;
            path.push(p);
        }
        const column = path.at(-1);
        if (!column) return;
        if (wide.has(column.parentElement)) {
            for (const p of path) {
                p.style.setProperty('--fal-width','100%');
                p.classList.add('fal-wide');
                wide.add(p);
            }
            return;
        }
        const before = column.getBoundingClientRect();
        const extra = Math.min(250,Math.floor(viewport - before.right - 28));
        if (extra < 150 || column.parentElement.clientWidth < before.width + extra) return;
        for (const p of path) {
            if (p !== column && getComputedStyle(p).maxWidth === 'none') continue;
            p.style.setProperty('--fal-width',p === column ? (before.width + extra) + 'px' : '100%');
            p.classList.add('fal-wide');
            wide.add(p);
        }
        const after = column.getBoundingClientRect();
        const shift = Math.round(before.left - after.left);
        if (shift && getComputedStyle(column).translate === 'none') {
            column.style.setProperty('--fal-shift',shift + 'px');
            column.classList.add('fal-offset');
        }
    }
    GM_addStyle('.fal-offset { translate:var(--fal-shift) 0 !important }');

    function inspect(title) {
        if (!title.isConnected || title.closest(ignore + ',.fal-row,.fal-header,' + body) ||
            !title.closest('main,[role="main"],[role="feed"]')) return;
        const post = title.closest(boundary);
        if (post && post.querySelector('.fal-header')) return;
        // The first full-width row containing both the byline and avatar is the header.
        let header = title;
        while (header && header !== post && !header.matches('main,[role="main"],[role="feed"]')) {
            if (header.querySelector(body)) return;
            if (header.querySelector(avatar) && header.offsetWidth >= 450 &&
                header.offsetHeight > 0 && header.offsetHeight < 150) break;
            header = header.parentElement;
        }
        if (!header || header === post || header.matches('main,[role="main"],[role="feed"]')) return;
        // Include the outer wrapper with the overflow menu, but never the message.
        while (header.parentElement !== post &&
               (header.parentElement.children.length === 1 ||
                (header.parentElement.querySelector('[role="button"],button') &&
                 !header.parentElement.querySelector(body))) &&
               !header.parentElement.matches('main,[role="main"],[role="feed"],article,[role="article"]') &&
               header.parentElement.offsetHeight <= header.offsetHeight + 32) header = header.parentElement;
        const row = header.parentElement;
        if (!row || rows.has(row) || row.matches('[role="feed"],main,[role="main"]') ||
            !header.nextElementSibling || row.offsetWidth < 480 || header.querySelector(body)) return;
        if (!post && !row.querySelector(body) && !row.closest('[data-virtualized]') &&
            !header.querySelector('a[href]')) return;
        widen(row);
        const width = row.clientWidth;
        const start = Math.ceil(document.getElementById('fb-side-rail')?.getBoundingClientRect().right || 0) + 12;
        const end = Math.floor(row.getBoundingClientRect().left) - 14;
        const preview = Math.min(490,Math.max(1,end - start));
        row.style.setProperty('--fal-preview-left',(end - preview) + 'px');
        row.style.setProperty('--fal-preview-width',preview + 'px');
        row.style.setProperty('--fal-lane',Math.min(250,Math.floor(width * 0.32)) + 'px');
        row.classList.add('fal-row');
        header.classList.add('fal-header');
        rows.set(row,header);
        heights.observe(header);
    }

    function restore(row,header) {
        heights.unobserve(header);
        header.classList.remove('fal-header');
        row.classList.remove('fal-row');
        row.style.removeProperty('--fal-height');
        row.style.removeProperty('--fal-lane');
        row.style.removeProperty('--fal-preview-left');
        row.style.removeProperty('--fal-preview-width');
        rows.delete(row);
    }
    function flush() {
        frame = 0;
        for (const [row,header] of rows) {
            if (!row.isConnected || header.parentElement !== row) restore(row,header);
        }
        for (const el of wide) if (!el.isConnected) resetWidth(el);
        for (const title of seen) inspect(title);
        seen.clear();
    }
    function queue(el) {
        if (el.nodeType !== 1) return;
        if (el.matches(heading)) seen.add(el);
        for (const title of el.querySelectorAll(heading)) seen.add(title);
        if (el.matches(avatar)) {
            const title = el.closest(boundary)?.querySelector(heading);
            if (title) seen.add(title);
        }
    }
    const observer = new MutationObserver(records => {
        let removed = false;
        for (const r of records) {
            for (const n of r.addedNodes) queue(n);
            if (r.removedNodes.length) removed = true;
        }
        if (!frame && (seen.size || removed)) frame = requestAnimationFrame(flush);
    });
    function resetWidth(el) {
        el.classList.remove('fal-wide','fal-offset');
        el.style.removeProperty('--fal-width');
        el.style.removeProperty('--fal-shift');
        wide.delete(el);
    }
    function setup() {
        observer.disconnect();
        cancelAnimationFrame(frame);
        frame = 0;
        seen.clear();
        for (const [row,header] of rows) restore(row,header);
        for (const el of wide) resetWidth(el);
        if (!desktop.matches || !['/', '/home.php'].includes(location.pathname)) return;
        observer.observe(document.body,{childList:true,subtree:true});
        queue(document.body);
        frame = requestAnimationFrame(flush);
    }
    window.addEventListener('resize',() => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(setup,160);
    });
    window.addEventListener('urlchange',setup);
    window.addEventListener('popstate',setup);
    setup();
})();
