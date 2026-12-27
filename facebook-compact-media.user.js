// ==UserScript==
// @name         Facebook Compact Post Media
// @namespace    local.facebook.minimal
// @version      1.7.1
// @description  Press H for media previews and ; for See more / See less on the focused post.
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
    const backgrounds = '[style*="background-image"],[style*="background-color"],[style*="background:"]';
    const candidates = assets + ',' + backgrounds + ',' + message;
    GM_addStyle(`
        [data-fcm="closed"] > .fcm-attachment { display:none !important }
        .fcm-video-shell:has([data-fcm="closed"]),
        .fcm-video-shell[data-fcm="closed"],
        .fcm-video-shell:has(.fcm-lane:popover-open) {
            height:0 !important; min-height:0 !important; max-height:0 !important;
            padding-block:0 !important; margin-block:0 !important;
            aspect-ratio:auto !important; border:0 !important; overflow:visible !important;
        }
        .fcm-plain, .fcm-plain :is(div,span,p,strong,b,a) {
            background:none !important; color:var(--primary-text,CanvasText) !important;
            text-shadow:none !important; text-align:start !important;
            font-size:15px !important; font-weight:400 !important; line-height:1.4 !important;
            position:static !important; transform:none !important; aspect-ratio:auto !important;
            height:auto !important; min-height:0 !important; max-height:none !important;
            width:auto !important; max-width:none !important; padding:0 !important;
            margin:0 !important; overflow:visible !important; -webkit-line-clamp:unset !important;
            align-items:stretch !important; justify-content:start !important;
        }
        .fcm-plain { display:block !important; padding:6px 12px !important; overflow-wrap:anywhere }
        .fcm-plain a { color:var(--accent,#0866ff) !important }
        .fcm-plain .fcm-decoration { display:none !important }
        .fcm-attachment.fcm-lane {
            position:fixed !important; inset:0 auto auto var(--fcm-left) !important;
            width:var(--fcm-width) !important; min-width:0 !important; max-width:none !important;
            height:100dvh !important; min-height:0 !important; max-height:100dvh !important;
            margin:0 !important; padding:0 !important; border:0 !important;
            box-sizing:border-box !important; overflow:auto !important;
            border-radius:0; background-color:var(--card-background,white);
            box-shadow:0 2px 14px #0002; color:inherit; transform:none !important;
        }
        .fcm-lane :is(img,video) { max-width:100% !important }
        .fcm-lane .fcm-fill {
            display:block !important; box-sizing:border-box !important;
            height:100% !important; min-height:0 !important; max-height:100% !important;
            width:100% !important; max-width:100% !important;
            padding:0 !important; margin:0 !important; aspect-ratio:auto !important;
            object-fit:contain !important; object-position:center !important;
        }
        .fcm-lane.fcm-backdrop, .fcm-lane .fcm-backdrop {
            background-size:contain !important; background-position:center !important;
            background-repeat:no-repeat !important;
        }
        :is(img,video).fcm-lane { object-fit:contain !important }
        .fcm-lane::backdrop { pointer-events:none; background:transparent }
        .fcm-lane:popover-open { display:var(--fcm-display,block) !important }
        .fcm-lane :is(img,video):only-child:not([style*="position"]) {
            object-fit:contain;
        }
    `);

    const entries = new Map();
    let selected = null, layoutFrame = 0, laneViewport = 0;
    // Stretch only the wrappers of one attachment. Keep native album tiles intact.
    function fitSingle({media,asset,gallery}) {
        if (gallery || media.querySelectorAll('video').length > 1) return;
        const video = media.querySelector('video');
        if (!video && media.querySelectorAll('img,svg image').length > 1) return;
        const target = video || asset.closest('svg') || asset;
        if (!media.contains(target)) return;
        if (target.matches('[style*="background-image"]')) target.classList.add('fcm-backdrop');
        for (let node = target; node !== media; node = node.parentElement)
            node.classList.add('fcm-fill');
    }
    function place(entry) {
        const {media,box} = entry;
        const viewport = document.documentElement.clientWidth;
        // Allow for inset shared posts and the rounded edge of the outer card.
        let edge = box.getBoundingClientRect().left;
        for (let p = box.parentElement; p && p !== document.body; p = p.parentElement) {
            const r = p.getBoundingClientRect();
            if (r.width >= 420 && r.width <= viewport - 200 &&
                Math.abs((r.left + r.right) / 2 - viewport / 2) < 60) edge = Math.min(edge,r.left);
            if (p.matches('[role="feed"],main,[role="main"]')) break;
        }
        const rail = document.getElementById('fb-side-rail');
        const start = Math.ceil(rail?.getBoundingClientRect().right || 0) + 12;
        const right = Math.floor(edge) - 14;
        const width = Math.min(490,right - start);
        const left = right - width;
        if (width < 210 || !media.showPopover || media.hasAttribute('popover')) return false;
        // The browser's top layer escapes overflow clipping without moving React nodes.
        media.style.setProperty('--fcm-left',left + 'px');
        media.style.setProperty('--fcm-width',width + 'px');
        laneViewport = viewport;
        fitSingle(entry);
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
        media.classList.remove('fcm-lane','fcm-backdrop');
        for (const node of media.querySelectorAll('.fcm-fill,.fcm-backdrop'))
            node.classList.remove('fcm-fill','fcm-backdrop');
        for (const key of ['left','width']) media.style.removeProperty('--fcm-' + key);
    }
    function align() {
        layoutFrame = 0;
        if (!selected) return;
        const {box} = selected;
        const r = (postFor(box) || box).getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) return selected.toggle(false);
    }
    function scheduleAlign() {
        if (!layoutFrame) layoutFrame = requestAnimationFrame(align);
    }
    function onResize() {
        if (document.documentElement.clientWidth !== laneViewport) dismiss();
    }
    function dismiss() { selected?.toggle(false); }
    function stopLane() {
        window.removeEventListener('scroll',scheduleAlign);
        window.removeEventListener('resize',onResize);
        release(selected.media);
        selected = null;
    }
    function clear(post) {
        const old = entries.get(post);
        if (!old) return;
        if (old === selected) dismiss();
        const {box, media} = old;
        for (const shell of old.shells || []) shell.classList.remove('fcm-video-shell');
        box.removeAttribute('data-fcm');
        media.classList.remove('fcm-attachment');
        media.style.removeProperty('--fcm-display');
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

    // A Facebook background post has live text, sometimes over a separate decorative image.
    // Keep the original text nodes, emoji and links so selection and translation still work.
    function normalizeText(seed) {
        if (seed.closest('.fcm-plain') || seed.closest(exclude) || !seed.closest(scope)) return;
        const photo = 'video,a[href*="/photo"],a[href*="/videos/"],a[href*="/reel/"]';
        if (seed.closest(photo)) return;
        let card = seed;
        if (seed.matches('img,svg image')) {
            if (!isAttachment(seed)) return;
            card = seed.parentElement;
        }
        for (let i = 0; card && i < 7; i++, card = card.parentElement) {
            if (card.matches(scope + ',article,' + controls) || card.querySelector(controls + ',' + photo)) return;
            if (!card.textContent.trim()) continue;
            const text = [card,...card.querySelectorAll('[dir="auto"],span,p,div')].find(el => {
                if (!el.textContent.trim()) return false;
                const style = getComputedStyle(el);
                return parseFloat(style.fontSize) >= 19 && style.textAlign.includes('center');
            });
            if (!text) return;
            const pictures = Array.from(card.querySelectorAll('img,svg image')).filter(isAttachment);
            const style = getComputedStyle(card);
            if (!pictures.length && style.backgroundImage === 'none' &&
                ['transparent','rgba(0, 0, 0, 0)'].includes(style.backgroundColor) &&
                !card.querySelector(backgrounds)) continue;
            const box = card.closest('[data-fcm]') || card.querySelector('[data-fcm]');
            if (box && entries.has(box) && (entries.get(box).media.contains(card) ||
                card.contains(entries.get(box).media))) clear(box);
            card.classList.add('fcm-plain');
            for (const picture of pictures) (picture.closest('svg') || picture).classList.add('fcm-decoration');
            return;
        }
    }
    // Ads can have several rows of linked tiles, each with its own overlay.
    // Find their shared container before the single-attachment walk stops at a label.
    function galleryFor(asset,boundary) {
        let gallery = null;
        const stop = controls + ',' + message + ',.fcm-plain,article,[role="article"],[data-pagelet^="FeedUnit"]';
        for (let node = asset.parentElement; node && node !== boundary; node = node.parentElement) {
            if (node.matches(stop) || node.querySelector(stop)) break;
            if (node.children.length < 2) continue;
            let tiles = 0, caption = false;
            for (const child of node.children) {
                if (child.contains(asset) || child.matches('.fcm-attachment') ||
                    child.querySelector('.fcm-attachment') ||
                    (child.matches(assets) && isAttachment(child)) ||
                    Array.from(child.querySelectorAll(assets)).some(isAttachment)) {
                    tiles++;
                } else if (child.textContent.trim() && !/^\+\s*\d+$/.test(child.textContent.trim())) {
                    caption = true;
                    break;
                }
            }
            if (caption) {
                if (gallery) break;
                continue;
            }
            if (tiles >= 2) gallery = node;
        }
        return gallery;
    }
    function inspect(asset) {
        if (asset.closest('.fcm-plain,.fcm-attachment') || !asset.closest(scope) || !isAttachment(asset)) return;
        const boundary = asset.closest(scope);
        if (!boundary) return;
        const gallery = galleryFor(asset,boundary);
        // Walk out from the photo, stopping before the header or reactions.
        // This also handles multiple posts under a single feed child.
        let media = gallery || asset.closest('svg') || asset;
        const link = asset.closest('a,[role="link"]');
        if (link && link.contains(media) && boundary.contains(link) && !link.querySelector(controls + ',' + message)) media = link;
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
                wrap.querySelector('[data-fcm]') || wrap.querySelector(message) ||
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
        if (gallery) {
            // Replace partial entries if further tiles arrived after the first render.
            if (entries.has(gallery)) clear(gallery);
            for (const part of gallery.querySelectorAll('[data-fcm]')) clear(part);
            const display = getComputedStyle(media).display;
            if (['flex','grid','inline-flex','inline-grid'].includes(display))
                media.style.setProperty('--fcm-display',display);
        }
        media.classList.add('fcm-attachment');
        const shells = [];
        if (asset.tagName === 'VIDEO' || media.querySelector('video')) {
            let child = media;
            for (let parent = box; parent && parent !== boundary &&
                 !parent.matches('main,[role="main"],[role="feed"],.fal-row');
                 child = parent, parent = parent.parentElement) {
                const otherContent = Array.from(parent.children).some(el => el !== child &&
                    (el.textContent.trim() || el.matches('img,video,button,a,[role="button"],[role="link"],[contenteditable]') ||
                     el.querySelector('img,video,button,a,[role="button"],[role="link"],[contenteditable]')));
                if (otherContent) break;
                shells.push(parent);
                parent.classList.add('fcm-video-shell');
            }
        }
        const entry = {box,asset,media,gallery,shells,toggle};
        function toggle(open) {
            if (open && selected) dismiss();
            if (!open && selected === entry) stopLane();
            if (open) selected = entry;
            if (open && place(entry)) {
                window.addEventListener('scroll',scheduleAlign,{passive:true});
                window.addEventListener('resize',onResize);
                scheduleAlign();
            }
            box.setAttribute('data-fcm',open ? 'open' : 'closed');
            if (!open) media.querySelectorAll('video').forEach(v => v.pause());
            if (!open && media.tagName === 'VIDEO') media.pause();
        }
        entries.set(box,entry);
        toggle(false);
        if (following && !selected && document.activeElement !== document.body) schedulePreview();
    }

    const posts = '[data-pagelet^="FeedUnit"],article,[role="article"],[role="feed"] > *';
    function postFor(node) {
        return node.closest('[data-pagelet^="FeedUnit"]') ||
            node.closest('article,[role="article"]') || node.closest('[role="feed"] > *');
    }
    function focusTarget() {
        const focus = document.activeElement;
        const id = focus?.getAttribute('aria-activedescendant');
        return (id && document.getElementById(id)) || focus;
    }
    function currentEntry(allowHover = false) {
        const target = focusTarget();
        // Facebook can focus the card itself or a link inside the card.
        if (target && target !== document.body) {
            const post = postFor(target);
            for (let node = target; node && !node.matches('main,[role="main"],[role="feed"],body'); node = node.parentElement) {
                const box = node.matches('[data-fcm]') ? node : node.querySelector('[data-fcm]');
                if (entries.has(box)) return entries.get(box);
                if (node === post) return null;
            }
            if (!target.closest(scope)) return null;
        }
        // With no keyboard focus, prefer a hovered card, then the first visible card.
        const hovered = allowHover && document.querySelector('main article:hover,[role="article"]:hover,[data-pagelet^="FeedUnit"]:hover,[role="feed"] > :hover');
        if (hovered) return entries.get(hovered.matches('[data-fcm]') ? hovered : hovered.querySelector('[data-fcm]'));
        for (const card of document.querySelectorAll(posts + ',[data-fcm]')) {
            const r = card.getBoundingClientRect();
            if (r.bottom < 48 || r.top >= innerHeight || !r.width) continue;
            return entries.get(card.matches('[data-fcm]') ? card : card.querySelector('[data-fcm]'));
        }
    }
    // Follow mode survives posts without attachments and temporarily hidden previews.
    let following = false, previewFrame = 0, settleTimer = 0;
    function syncPreview(allowHover = false) {
        if (!following) return;
        const entry = currentEntry(allowHover);
        if (entry === selected) return;
        if (entry) entry.toggle(true);
        else dismiss();
    }
    function schedulePreview() {
        if (!following || previewFrame) return;
        previewFrame = requestAnimationFrame(() => {
            previewFrame = 0;
            syncPreview();
        });
    }
    function onFocus(e) {
        if (e.target.closest?.(scope) && !e.target.isContentEditable) schedulePreview();
    }
    function stopFollowing() {
        following = false;
        document.removeEventListener('focusin',onFocus,true);
        cancelAnimationFrame(previewFrame);
        previewFrame = 0;
        clearTimeout(settleTimer);
        dismiss();
    }
    function togglePostText(event) {
        const target = focusTarget();
        if (!target || target === document.body || target.closest(exclude)) return;
        const card = postFor(target) || target.closest('.fal-row') ||
            (target.matches('[tabindex]') && target.closest(scope) && !target.matches(scope) &&
             target.querySelector('.fal-row'));
        if (!card) return;
        const skip = exclude + ',.fal-header,.fal-actions,.fcm-attachment,[data-ad-rendering-role="comment"]';
        // Comments can be articles too. Only accept the article that owns the post header.
        const articles = 'article,[role="article"]';
        const owner = card.closest(articles) || card.querySelector('.fal-header')?.closest(articles);
        if (owner?.parentElement?.closest(articles)) return;
        const focusedArticle = target.closest(articles);
        if (focusedArticle && focusedArticle !== owner) return;
        const inPost = el => {
            if (el.closest(skip)) return false;
            const article = el.closest(articles);
            return !article || article === owner;
        };
        const text = Array.from(card.querySelectorAll(message + ',.fcm-plain')).find(inPost);
        const buttons = (text || card).querySelectorAll('button,[role="button"],[role="link"]:not([href])');
        const labels = /^(see more|see less|ดูเพิ่มเติม|ดูน้อยลง|แสดงน้อยลง|xem thêm|ẩn bớt|thu gọn)$/i;
        const control = Array.from(buttons).find(el => {
            if (!inPost(el) || !el.getClientRects().length || el.matches(':disabled,[aria-disabled="true"]')) return false;
            if (!text && !el.closest('[dir="auto"],p')) return false;
            return [el.textContent,el.getAttribute('aria-label')].some(value =>
                value && labels.test(value.trim().replace(/^[.…\s]+/,'')));
        });
        if (!control) return;
        event.preventDefault();
        event.stopPropagation();
        const top = card.getBoundingClientRect().top;
        control.click();
        requestAnimationFrame(() => {
            if (!active || !card.isConnected || focusTarget() !== target) return;
            const delta = card.getBoundingClientRect().top - top;
            if (Math.abs(delta) > 1) window.scrollBy({top:delta,behavior:'instant'});
        });
    }
    function shortcut(e) {
        if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
            e.target.isContentEditable || e.target.closest?.('input,textarea,select,[role="textbox"],[role="searchbox"],[role="combobox"],[role="dialog"]')) return;
        const key = e.key.toLowerCase();
        if (key === ';' && !e.repeat) return togglePostText(e);
        if (following && key === 'escape') return stopFollowing();
        if (following && (key === 'j' || key === 'k')) {
            // Read Facebook's selection after its own handler and any delayed scroll.
            schedulePreview();
            clearTimeout(settleTimer);
            settleTimer = setTimeout(schedulePreview,250);
            return; // Facebook owns navigation.
        }
        if (key !== 'h' || e.repeat) return;
        e.preventDefault();
        e.stopPropagation();
        if (following) return stopFollowing();
        following = true;
        document.addEventListener('focusin',onFocus,true);
        syncPreview(true);
    }

    let active = false, frame = 0;
    const pending = new Set();
    function queue(node) {
        if (!active || node.nodeType !== 1) return;
        if (node.matches(candidates)) pending.add(node);
        for (const asset of node.querySelectorAll(candidates)) pending.add(asset);
        const parent = node.parentElement?.closest(message + ',.fcm-attachment');
        if (parent && !parent.closest('.fcm-plain')) pending.add(parent);
        if (!frame && pending.size) frame = requestAnimationFrame(flush);
    }
    function flush() {
        frame = 0;
        for (const [box,old] of entries) {
            if (!box.isConnected ||
                old.media.parentElement !== box || !old.media.contains(old.asset)) {
                clear(box);
                if (box.isConnected) queue(box);
            }
        }
        for (const asset of pending) if (asset.isConnected && !asset.matches('video')) normalizeText(asset);
        for (const asset of pending) if (asset.isConnected && asset.matches(assets)) inspect(asset);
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
            window.addEventListener('keydown',shortcut,true);
            observer.observe(document.body,{childList:true,subtree:true});
            document.addEventListener('load',onLoad,true);
            document.addEventListener('play',onPlay,true);
            queue(document.body);
        } else {
            stopFollowing();
            window.removeEventListener('keydown',shortcut,true);
            observer.disconnect();
            document.removeEventListener('load',onLoad,true);
            document.removeEventListener('play',onPlay,true);
            cancelAnimationFrame(frame);
            frame = 0;
            pending.clear();
            for (const post of entries.keys()) clear(post);
            document.querySelectorAll('.fcm-plain,.fcm-decoration').forEach(el =>
                el.classList.remove('fcm-plain','fcm-decoration'));
        }
    }
    window.addEventListener('urlchange',route);
    window.addEventListener('popstate',route);
    if (typeof GM_registerMenuCommand === 'function') {
        GM_registerMenuCommand('Compact Media 1.7.1 – Rescan and show status', () => {
            route();
            if (!active) return alert('Compact Media is only active on Facebook Home.');
            for (const box of entries.keys()) clear(box);
            queue(document.body);
            requestAnimationFrame(() => alert('Compact Media 1.7.1 · Home\n' +
                document.querySelectorAll('.fcm-plain').length + ' normalized text posts\n' +
                'Follow mode: ' + (following ? 'on' : 'off') + '\n' +
                document.querySelectorAll('[role="feed"]').length + ' feed containers\n' +
                Array.from(document.querySelectorAll(assets)).filter(el => el.closest(scope)).length +
                ' media candidates (including icons)\n' + entries.size + ' attachments'));
        });
    }
    route();
})();
