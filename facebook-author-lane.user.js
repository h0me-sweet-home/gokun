// ==UserScript==
// @name         Facebook Author Lane
// @namespace    local.facebook.minimal
// @version      1.1.0
// @description  Place the original author header beside each desktop Home feed post.
// @match        https://www.facebook.com/*
// @match        https://facebook.com/*
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        window.onurlchange
// @noframes
// ==/UserScript==

(() => {
    'use strict';
    const desktop = matchMedia('(min-width: 1100px)');
    const message = '[data-ad-preview="message"],[data-ad-comet-preview="message"],[data-ad-rendering-role="story_message"],.fcm-plain';
    const name = '[data-ad-rendering-role="profile_name"],h2,h3,h4,[role="heading"],strong';
    const avatar = 'svg image,img';
    const seeds = message + ',' + avatar + ',' + name;
    const boundary = '[data-pagelet^="FeedUnit"],[role="article"],article,[role="feed"] > *';
    const root = 'main,[role="main"],[role="feed"],body';
    const composer = '[data-pagelet*="Composer"],[aria-label="Create a post"],[aria-label="Create post"]';
    const ignore = composer + ',[role="dialog"],[role="comment"],[role="navigation"],[contenteditable="true"],[aria-label^="Comment by"],[aria-label^="Reply by"],.fcm-attachment,.fal-row';
    const content = message + ',.fcm-attachment,video,[role="toolbar"],[aria-label="Like"],a[href*="/photo/"]';
    GM_addStyle(`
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
    const deferred = new IntersectionObserver(records => {
        for (const {target,isIntersecting} of records) if (isIntersecting) {
            deferred.unobserve(target);
            for (const seed of target.querySelectorAll(seeds)) seen.add(seed);
        }
        if (seen.size && !frame) frame = requestAnimationFrame(flush);
    });
    const seen = new Set();
    let frame = 0, resizeTimer;
    const heights = new ResizeObserver(records => {
        for (const {target} of records) {
            const row = target.parentElement;
            if (rows.get(row) === target)
                row.style.setProperty('--fal-height',Math.ceil(target.getBoundingClientRect().height + 3) + 'px');
        }
    });

    function has(node,selector) {
        return node.matches(selector) || !!node.querySelector(selector);
    }

    function isHeader(node) {
        if (node.offsetHeight < 24 || node.offsetHeight > 148 ||
            has(node,composer + ',[role="feed"],[contenteditable="true"],' + message + ',video')) return false;
        const picture = node.querySelector(avatar);
        if (!picture) return false;
        const size = (picture.closest('svg') || picture).getBoundingClientRect();
        if (size.width < 22 || size.width > 76 || size.height > 76) return false;
        // Composer avatars have no linked byline or post heading beside them.
        return !!node.querySelector(name) || Array.from(node.querySelectorAll('a[href],[role="link"]'))
            .some(link => link.textContent.trim() && !link.contains(picture));
    }

    // Find the two branches of a single card, never a composer/feed pair.
    function findPair(seed) {
        const limit = seed.closest(boundary);
        const fromText = seed.matches(message);
        for (let part = seed; part && part !== limit; part = part.parentElement) {
            const row = part.parentElement;
            if (!row || row.matches(root) || row.closest(ignore)) break;
            if (row.offsetWidth < 460 || row.offsetWidth > 980) continue;
            let header = part;
            if (fromText) {
                header = part.previousElementSibling;
                while (header && !header.offsetHeight) header = header.previousElementSibling;
                if (!header) continue;
            }
            if (!header.nextElementSibling || !isHeader(header)) continue;
            if (row.querySelector('[role="feed"],[data-pagelet^="FeedUnit"],.fal-row,' + composer)) break;
            if (!limit && row.querySelectorAll('[data-ad-preview="message"]').length > 1) break;
            if (!fromText) {
                let next = header.nextElementSibling;
                while (next && !next.offsetHeight && !has(next,content)) next = next.nextElementSibling;
                if (!next || next.matches(boundary) || next.querySelector('article,[role="article"]') &&
                    !has(next,message)) continue;
                if (!has(next,content) && !(has(next,'[dir="auto"],p') &&
                    next.textContent.trim() && !next.querySelector(name))) continue;
            }
            return {row,header};
        }
    }

    function inspect(seed) {
        if (!seed.isConnected || seed.closest(ignore) ||
            !seed.closest('main,[role="main"],[role="feed"]')) return;
        if (seed.matches(avatar)) {
            const picture = seed.closest('svg') || seed;
            if (picture.clientWidth > 76 || picture.clientWidth < 22) return;
        }
        const card = seed.closest(boundary);
        if (card?.querySelector('.fal-header')) return;
        if (!seed.getClientRects().length) return;
        const pair = findPair(seed);
        if (!pair) return;
        const {row,header} = pair;
        const width = row.clientWidth;
        const start = Math.ceil(document.getElementById('fb-side-rail')?.getBoundingClientRect().right || 0) + 12;
        const end = Math.floor(row.getBoundingClientRect().left) - 14;
        const preview = Math.min(490,Math.max(1,end - start));
        row.style.setProperty('--fal-preview-left',(end - preview) + 'px');
        row.style.setProperty('--fal-preview-width',preview + 'px');
        row.style.setProperty('--fal-lane',Math.min(225,Math.floor(width * 0.33)) + 'px');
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

        for (const seed of seen) inspect(seed);
        seen.clear();
    }
    function queue(el) {
        if (el.nodeType !== 1) return;
        if (el.matches('[role="feed"] > *')) deferred.observe(el);
        for (const unit of el.querySelectorAll('[role="feed"] > *')) deferred.observe(unit);
        if (el.matches(seeds)) seen.add(el);
        for (const seed of el.querySelectorAll(seeds)) seen.add(seed);
    }
    const observer = new MutationObserver(records => {
        let removed = false;
        for (const r of records) {
            for (const n of r.addedNodes) queue(n);
            if (r.removedNodes.length) removed = true;
        }
        if (!frame && (seen.size || removed)) frame = requestAnimationFrame(flush);
    });
    function setup() {
        observer.disconnect();
        cancelAnimationFrame(frame);
        frame = 0;
        seen.clear();
        for (const [row,header] of rows) restore(row,header);
        deferred.disconnect();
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
    if (typeof GM_registerMenuCommand === 'function') {
        GM_registerMenuCommand('Author Lane 1.1 – Rescan and show status', () => {
            setup();
            requestAnimationFrame(() => alert([
                'Author Lane 1.1',
                'Message markers: ' + document.querySelectorAll(message).length,
                'Feed units: ' + document.querySelectorAll(boundary).length,
                'Author rows: ' + rows.size
            ].join('\n')));
        });
    }
    setup();
})();
