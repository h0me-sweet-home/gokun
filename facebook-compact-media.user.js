// ==UserScript==
// @name         Facebook Compact Post Media
// @namespace    local.facebook.minimal
// @version      1.2.0
// @description  Show the selected post's original media in the unused right margin.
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
    const scope = 'main,[role="main"],[role="feed"],[role="article"],[data-pagelet^="FeedUnit"]';
    const assets = 'img,video,svg image,[style*="background-image"][style*="url("]';
    const message = '[data-ad-preview="message"],[data-ad-comet-preview="message"],[data-ad-rendering-role="story_message"]';
    const exclude = '[role="dialog"],[role="comment"],[aria-label^="Comment by"],[aria-label^="Reply by"],[contenteditable="true"],[role="banner"],[role="navigation"],[role="complementary"],[role="toolbar"],[data-pagelet*="Stories"],h2,h3,h4';
    const controls = 'h2,h3,h4,[contenteditable="true"],[role="toolbar"],[aria-label="Like"],[aria-label="Comment"]';
    GM_addStyle(`
        [data-fcm="closed"] > .fcm-attachment { display:none !important }
        button.fcm-toggle {
            display:flex; align-items:center; gap:7px; align-self:flex-start;
            margin:5px 12px 9px; padding:5px 11px; border:0; border-radius:16px;
            cursor:pointer; color:var(--accent,#0866ff); background:#1877f215;
            font:600 13px/18px system-ui,sans-serif;
        }
        button.fcm-toggle:hover { background:#1877f22b }
        button.fcm-toggle:focus-visible { outline:2px solid currentColor }
        button.fcm-toggle::before { content:"+"; font-size:16px }
        button.fcm-toggle[aria-expanded="true"]::before { content:"−" }
        button.fcm-toggle { min-width:112px; justify-content:center }
        button.fcm-toggle[aria-expanded="true"] { background:#0866ff; color:white }
        .fcm-attachment.fcm-lane {
            position:fixed !important; inset:var(--fcm-top) auto auto var(--fcm-left) !important;
            width:var(--fcm-width) !important; min-width:0 !important; max-width:none !important;
            height:auto !important; max-height:calc(100dvh - 32px) !important;
            margin:0 !important; padding:0 !important; border:0 !important;
            box-sizing:border-box !important; overflow:auto !important;
            border-radius:14px; background-color:var(--card-background,white);
            box-shadow:0 2px 14px #0002; color:inherit; transform:none !important;
        }
        .fcm-lane :is(img,video) { max-width:100% !important }
        :is(img,video).fcm-lane { object-fit:contain !important }
        .fcm-lane::backdrop { pointer-events:none; background:transparent }
        .fcm-lane:popover-open { display:block !important }
        .fcm-lane :is(img,video):only-child:not([style*="position"]) {
            object-fit:contain;
        }
    `);

    const entries = new Map();
    let selected = null, layoutFrame = 0;
    function place(entry) {
        const {media,button,box} = entry;
        const viewport = document.documentElement.clientWidth;
        // Allow for inset shared posts and the rounded edge of the outer card.
        let edge = box.getBoundingClientRect().right;
        for (let p = box.parentElement; p && p !== document.body; p = p.parentElement) {
            const r = p.getBoundingClientRect();
            if (r.width >= 420 && r.width <= viewport - 200 &&
                Math.abs((r.left + r.right) / 2 - viewport / 2) < 60) edge = Math.max(edge,r.right);
            if (p.matches('[role="feed"],main,[role="main"]')) break;
        }
        const left = Math.ceil(edge) + 14;
        const width = Math.min(490,viewport - left - 12);
        if (width < 210 || !media.showPopover || media.hasAttribute('popover')) return false;
        // The browser's top layer escapes overflow clipping without moving React nodes.
        media.style.setProperty('--fcm-left',left + 'px');
        media.style.setProperty('--fcm-width',width + 'px');
        media.style.setProperty('--fcm-top','16px');
        media.classList.add('fcm-lane');
        media.setAttribute('popover','manual');
        try {
            media.showPopover();
            return true;
        } catch {
            release(media);
            return false;
        }
    }
    function release(media) {
        if (!media.classList.contains('fcm-lane')) return;
        if (media.matches(':popover-open')) media.hidePopover();
        media.removeAttribute('popover');
        media.classList.remove('fcm-lane');
        for (const key of ['left','width','top']) media.style.removeProperty('--fcm-' + key);
    }
    function align() {
        layoutFrame = 0;
        if (!selected) return;
        const {button,media} = selected;
        const r = button.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return selected.toggle(false);
        const maxTop = innerHeight - media.getBoundingClientRect().height - 16;
        const top = Math.round(Math.max(16,Math.min(r.top - 10,maxTop)));
        media.style.setProperty('--fcm-top',top + 'px');
    }
    function scheduleAlign() {
        if (!layoutFrame) layoutFrame = requestAnimationFrame(align);
    }
    const resize = new ResizeObserver(scheduleAlign);
    function dismiss() { selected?.toggle(false); }
    function escape(e) { if (e.key === 'Escape') dismiss(); }
    function stopLane() {
        resize.disconnect();
        window.removeEventListener('scroll',scheduleAlign);
        window.removeEventListener('resize',dismiss);
        document.removeEventListener('keydown',escape);
        release(selected.media);
        selected = null;
    }
    function clear(post) {
        const old = entries.get(post);
        if (!old) return;
        if (old === selected) dismiss();
        const {box, media, button} = old;
        button.remove();
        box.removeAttribute('data-fcm');
        media.classList.remove('fcm-attachment');
        entries.delete(post);
    }

    function isAttachment(el) {
        if (el.closest(exclude)) return false;
        if (el.tagName === 'VIDEO') return true;
        const size = el.closest('svg') || el;
        const width = size.clientWidth || Number(size.getAttribute('width'));
        const height = size.clientHeight || Number(size.getAttribute('height'));
        if ((width && width < 90) || (height && height < 60)) return false;
        return !!el.closest('a[href*="/photo"],a[href*="/videos/"],a[href*="/reel/"]') ||
            width >= 155 || (!width && el.naturalWidth >= 300);
    }

    function inspect(asset) {
        if (asset.closest('.fcm-attachment') || !asset.closest(scope) || !isAttachment(asset)) return;
        const boundary = asset.closest(scope);
        if (!boundary) return;
        // Walk out from the photo, stopping before the header or reactions.
        // This also handles multiple posts under a single feed child.
        let media = asset.closest('svg') || asset;
        const link = asset.closest('a,[role="link"]');
        if (link && boundary.contains(link) && !link.querySelector(controls + ',' + message)) media = link;
        while (media !== boundary) {
            const wrap = media.parentElement;
            if (!wrap || wrap.matches('[role="feed"],main,[role="main"]')) break;
            let prev = media.previousElementSibling;
            while (prev && !prev.textContent.trim() && !prev.querySelector(assets) &&
                !prev.matches(assets)) prev = prev.previousElementSibling;
            if (prev && !prev.matches(controls) && !prev.querySelector(controls) &&
                (prev.matches(message) || prev.querySelector(message) ||
                (prev.textContent.trim() && (prev.matches('[dir="auto"]') ||
                prev.querySelector('[dir="auto"]'))))) {
                break;
            }
            if (wrap === boundary || wrap.matches(controls) || wrap.querySelector(controls) ||
                wrap.querySelector('.fcm-toggle') || wrap.querySelector(message) ||
                wrap.querySelector('[role="article"],[data-pagelet^="FeedUnit"]')) break;
            if (wrap.textContent.trim() && !wrap.matches('a,[role="link"]') &&
                wrap.children.length > 1 && !wrap.matches('[role="button"]') &&
                !wrap.querySelector('[aria-label="Play"]')) break;
            if (wrap.parentElement?.matches('main,[role="main"],[role="feed"]')) break;
            media = wrap;
        }
        const box = media.parentElement;
        if (!box || box.hasAttribute('data-fcm') || box.matches('main,[role="main"],[role="feed"]') ||
            box.closest('a,button,[role="button"]') ||
            media.querySelector(controls) || media === boundary) return;
        const post = box;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'fcm-toggle';
        media.classList.add('fcm-attachment');
        const entry = {box,asset,media,button,toggle};
        function toggle(open) {
            if (open && selected) dismiss();
            if (!open && selected === entry) stopLane();
            if (open && place(entry)) {
                selected = entry;
                resize.observe(media);
                window.addEventListener('scroll',scheduleAlign,{passive:true});
                window.addEventListener('resize',dismiss);
                document.addEventListener('keydown',escape);
                scheduleAlign();
            }
            box.setAttribute('data-fcm',open ? 'open' : 'closed');
            button.setAttribute('aria-expanded',String(open));
            button.textContent = open ? 'Hide media' : 'Show media';
            if (!open) media.querySelectorAll('video').forEach(v => v.pause());
            if (!open && media.tagName === 'VIDEO') media.pause();
        }
        button.addEventListener('click', e => {
            e.stopPropagation();
            toggle(box.getAttribute('data-fcm') !== 'open');
        });
        entries.set(post,entry);
        media.before(button);
        toggle(false);
    }

    let active = false, frame = 0;
    const pending = new Set();
    function queue(node) {
        if (!active || node.nodeType !== 1) return;
        if (node.matches(assets)) pending.add(node);
        for (const asset of node.querySelectorAll(assets)) pending.add(asset);
        if (!frame && pending.size) frame = requestAnimationFrame(flush);
    }
    function flush() {
        frame = 0;
        for (const [box,old] of entries) {
            if (!box.isConnected || old.button.parentElement !== box ||
                old.media.parentElement !== box || !old.media.contains(old.asset)) {
                clear(box);
                if (box.isConnected) queue(box);
            }
        }
        for (const asset of pending) if (asset.isConnected) inspect(asset);
        pending.clear();
    }
    const observer = new MutationObserver(records => {
        for (const record of records) {
            for (const added of record.addedNodes) queue(added);
            if (record.removedNodes.length && !frame && entries.size)
                frame = requestAnimationFrame(flush);
        }
    });
    function onLoad(e) {
        if (e.target.tagName === 'IMG') queue(e.target);
    }
    function onPlay(e) {
        if (e.target.closest?.('[data-fcm="closed"] > .fcm-attachment')) e.target.pause();
    }
    function route() {
        const home = ['/', '/home.php'].includes(location.pathname);
        if (active === home) return;
        active = home;
        if (active) {
            observer.observe(document.body,{childList:true,subtree:true});
            document.addEventListener('load',onLoad,true);
            document.addEventListener('play',onPlay,true);
            queue(document.body);
        } else {
            observer.disconnect();
            document.removeEventListener('load',onLoad,true);
            document.removeEventListener('play',onPlay,true);
            cancelAnimationFrame(frame);
            frame = 0;
            pending.clear();
            for (const post of entries.keys()) clear(post);
        }
    }
    window.addEventListener('urlchange',route);
    window.addEventListener('popstate',route);
    if (typeof GM_registerMenuCommand === 'function') {
        GM_registerMenuCommand('Compact Media 1.2 – Rescan and show status', () => {
            route();
            if (!active) return alert('Compact Media is only active on Facebook Home.');
            for (const box of entries.keys()) clear(box);
            queue(document.body);
            requestAnimationFrame(() => alert('Compact Media 1.2 · Home\n' +
                document.querySelectorAll('[role="feed"]').length + ' feed containers\n' +
                Array.from(document.querySelectorAll(assets)).filter(el => el.closest(scope)).length +
                ' media candidates (including icons)\n' + entries.size + ' media toggles'));
        });
    }
    route();
})();
