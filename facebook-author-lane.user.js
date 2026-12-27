// ==UserScript==
// @name         Facebook Author Lane
// @namespace    local.facebook.minimal
// @version      1.4.4
// @description  Arrange authors, media and post actions around the desktop Home feed.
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
            padding-left:var(--fal-lane) !important; padding-block:4px !important;
            min-height:var(--fal-height,52px) !important;
        }
        .fal-header {
            position:absolute !important; top:0 !important; left:0 !important;
            width:var(--fal-lane) !important; max-width:none !important;
            margin:0 !important; box-sizing:border-box !important;
            padding:5px 6px 4px 7px !important;
            border-right:1px solid #8883;
            overflow-wrap:anywhere; text-align:start;
        }
        .fal-header :is(h2,h3,h4,strong,[role="heading"],a) {
            white-space:normal !important; overflow-wrap:anywhere;
        }
        .fal-header div { min-width:0 }
        /* Remove Facebook's centering wrappers only along the normalized text path. */
        .fal-row:has(.fcm-plain) { display:block !important }
        .fal-row :not(.fal-header):not(.fal-row):has(> .fcm-plain),
        .fal-row > :not(.fal-header):has(.fcm-plain),
        .fal-row > :not(.fal-header) :not(.fal-header):has(.fcm-plain) {
            display:block !important; width:auto !important; max-width:none !important;
            min-width:0 !important; margin-inline:0 !important;
            transform:none !important; position:static !important;
        }
        .fal-avatar-overflow { overflow:visible !important }
        .fal-header { z-index:2 }
        .fal-centered-avatar { translate:0 var(--fal-avatar-offset, 0px) !important }
        .fal-card { position:relative }
        .fal-card:focus-within, .fal-card:hover { z-index:2 }
        .fal-mt { margin-top:2px !important }
        .fal-mb { margin-bottom:3px !important }
        .fal-pt { padding-top:2px !important }
        .fal-pb { padding-bottom:2px !important }
        .fal-tight-feed { row-gap:4px !important }
        .fal-card :is(div,section):has(> .fal-actions:only-child):not(.fal-row) {
            min-height:0 !important; height:0 !important; margin-block:0 !important;
            padding-block:0 !important; border-block:0 !important;
        }
        .fal-header .fal-hidden-control { display:none !important }
        .fal-header .fal-lines {
            display:flex !important; flex-wrap:wrap !important;
            align-items:center !important; gap:2px !important;
        }
        .fal-header .fal-byline {
            flex:0 0 100% !important; width:100% !important;
            max-width:100% !important; min-width:0 !important;
        }
        .fal-header .fal-lines > :not(.fal-byline) { flex-shrink:0 }
        .fal-header :is(h2,h3,h4,strong,[role="heading"],a) {
            word-break:normal !important; overflow-wrap:break-word !important;
        }
        html:has(.fcm-lane:popover-open) #fb-side-rail { display:none !important }
        .fcm-attachment.fcm-lane:popover-open {
            --fal-end:calc(var(--fcm-left) + var(--fcm-width));
            left:max(12px,calc(var(--fal-end) - 490px)) !important;
            width:min(490px,calc(var(--fal-end) - 12px)) !important;
        }
        .fal-row .fcm-attachment.fcm-lane:popover-open {
            left:var(--fal-preview-left) !important;
            width:var(--fal-preview-width) !important;
        }
        .fal-actions:popover-open {
            position:absolute !important; inset:var(--fal-y) auto auto var(--fal-x) !important;
            width:var(--fal-w) !important; min-width:0 !important; max-width:none !important;
            box-sizing:border-box !important; margin:0 !important; padding:0 3px !important;
            background:var(--card-background,Canvas); color:var(--secondary-text,CanvasText);
            border:0 !important; border-radius:8px; box-shadow:0 1px 3px #0002;
            overflow:visible !important; transform:scale(.8) !important;
            transform-origin:top left !important; transition:none !important;
        }
        .fal-actions::backdrop { pointer-events:none; background:transparent }
        @media (hover:hover) {
            .fal-card:not(:focus-within,:hover) .fal-actions:not(:focus-within,:hover) {
                opacity:0 !important; pointer-events:none !important;
            }
            /* Bridge the gap so the controls stay reachable with a mouse. */
            .fal-actions:popover-open::before {
                content:""; position:absolute; inset:-5px 100% -5px -16px;
            }
        }
        .fal-actions:not(:popover-open) { display:none !important }
        .fal-actions .fal-buttons, .fal-actions.fal-buttons:popover-open {
            display:flex !important; align-items:center; justify-content:space-between;
            flex-wrap:wrap !important; min-width:0 !important; gap:2px;
        }
        .fal-buttons > * { min-width:0 !important; margin-inline:0 !important }
        html:has([role="dialog"][aria-modal="true"]) .fal-actions { visibility:hidden !important }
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
            if (rows.get(row) === target) {
                row.style.setProperty('--fal-height',Math.ceil(target.getBoundingClientRect().height + 1) + 'px');
                requestAnimationFrame(() => centerShortAvatar(row, target));
            }
        }
    });
    function centerShortAvatar(row, header) {
        if (rows.get(row) !== header || !row.isConnected) return;
        const image = header.querySelector(avatar);
        const picture = image?.closest('svg') || image;
        if (!picture) return;
        const card = row.closest(boundary) || row;
        picture.classList.remove('fal-centered-avatar');
        picture.style.removeProperty('--fal-avatar-offset');
        const box = card.getBoundingClientRect(), pic = picture.getBoundingClientRect();
        if (box.height <= pic.height + 8 && pic.height > 0) {
            const offset = (box.top + box.bottom - pic.top - pic.bottom) / 2;
            picture.style.setProperty('--fal-avatar-offset', offset + 'px');
            picture.classList.add('fal-centered-avatar');
        }
    }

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
        const start = 12;
        const end = Math.floor(row.getBoundingClientRect().left) - 14;
        const preview = Math.min(490,Math.max(1,end - start));
        row.style.setProperty('--fal-preview-left',(end - preview) + 'px');
        row.style.setProperty('--fal-preview-width',preview + 'px');
        row.style.setProperty('--fal-lane',Math.min(225,Math.floor(width * 0.33)) + 'px');
        row.classList.add('fal-row');
        header.classList.add('fal-header');
        rows.set(row,header);
        heights.observe(header);
        sizes.observe(row);
        arrangeName(header);
        compact(row,header);
        requestAnimationFrame(() => centerShortAvatar(row,header));
        visible.observe(row);
    }

    const compacted = new Map();
    function compact(row,header) {
        const card = row.closest(boundary) || row;
        const marked = new Set();
        compacted.set(row,{card,marked});
        card.classList.add('fal-card');
        // A post can have an inner article and additional clipping wrappers
        // outside it. Keep the path visible up to the feed itself.
        for (let p = header; p && !p.matches(root); p = p.parentElement) {
            p.classList.add('fal-avatar-overflow');
            marked.add(p);
        }
        // Keep the picture's own SVG mask, but remove clipping from its HTML wrappers.
        const picture = header.querySelector(avatar);
        for (let p = (picture?.closest('svg') || picture)?.parentElement; p && p !== header; p = p.parentElement) {
            p.classList.add('fal-avatar-overflow');
            marked.add(p);
        }
        function trim(el) {
            const css = getComputedStyle(el);
            for (const [prop,tag] of [['marginTop','mt'],['marginBottom','mb'],
                ['paddingTop','pt'],['paddingBottom','pb']]) {
                const px = parseFloat(css[prop]);
                if (px >= 5 && px <= 24) {
                    el.classList.add('fal-'+tag);
                    marked.add(el);
                }
            }
        }
        // Limit adjustments to the card shell, byline and message wrappers.
        for (let p = row; p && !p.matches(root); p = p.parentElement) {
            trim(p);
            if (p === card) break;
        }
        const feed = card.parentElement;
        if (feed?.matches('[role="feed"]') && parseFloat(getComputedStyle(feed).rowGap) > 4)
            feed.classList.add('fal-tight-feed');
        for (const el of header.querySelectorAll('div,h2,h3,h4')) trim(el);
        const text = row.querySelector(message) || row.querySelector(':scope > p');
        if (text && !text.closest('.fcm-attachment,[role="comment"]')) {
            for (let p = text; p && p !== row; p = p.parentElement) trim(p);
        }
    }

    function arrangeName(header) {
        // Hide only menu/dismiss controls, including their otherwise empty spacing.
        for (const button of header.querySelectorAll('button,[role="button"],[aria-haspopup="menu"],[tabindex="0"]')) {
            const label = button.getAttribute('aria-label') || button.title || button.textContent.trim();
            const rect = button.getBoundingClientRect(), box = header.getBoundingClientRect();
            const trailingIcon = !button.textContent.trim() && !button.closest('a,[role="link"]') &&
                !button.querySelector('img,svg image') && !!button.querySelector('svg,i,[role="img"]') &&
                rect.width >= 14 && rect.width <= 48 && rect.height <= 48 &&
                box.right - rect.right < 36 && rect.top - box.top < 34;
            const menu = button.getAttribute('aria-haspopup') === 'menu' && !button.textContent.trim() && !label;
            const dismiss = /^(hide$|hide all|show less|not interested|remove$|close post|ซ่อน$)/i.test(label);
            const options = /^(actions for |more actions|more options|options for |post options|hide post|hide ad|hide this |remove post|dismiss|close$|\.\.\.$|…$|×$|ซ่อนโพสต์|ตัวเลือกเพิ่มเติม|การดำเนินการสำหรับ|ปิด$|ẩn bài viết|tùy chọn khác)/i.test(label);
            if (!trailingIcon && !menu && !dismiss && !options) continue;
            let wrapper = button;
            while (wrapper.parentElement !== header && wrapper.parentElement.children.length === 1 &&
                !wrapper.parentElement.textContent.trim()) wrapper = wrapper.parentElement;
            wrapper.classList.add('fal-hidden-control');
        }
        const author = Array.from(header.querySelectorAll('a[href],[role="link"]'))
            .find(el => el.textContent.trim() && !el.querySelector(avatar)) || header.querySelector(name);
        if (!author) return;
        const extra = Array.from(header.querySelectorAll('button,[role="button"],a,[role="link"],span'))
            .find(el => !author.contains(el) && !el.contains(author) &&
                /^(follow(ing)?|join|subscribe|ติดตาม|กำลังติดตาม|เข้าร่วม|theo dõi|tham gia)$/i.test(el.textContent.trim()));
        if (!extra) return;
        let line = author;
        while (line.parentElement !== header && !line.parentElement.contains(extra)) line = line.parentElement;
        const group = line.parentElement;
        if (group === header || group.querySelector(avatar)) return;
        group.classList.add('fal-lines');
        line.classList.add('fal-byline');
    }

    // Only promote the action strip. Keep replies, comments and other cards in flow.
    const action = '[role="button"],button,a[aria-label]';
    const live = new Set(), strips = new Map(), scanned = new Set();
    const sizes = new ResizeObserver(records => {
        schedule();
        for (const {target} of records) {
            const header = rows.get(target);
            if (header) requestAnimationFrame(() => centerShortAvatar(target, header));
        }
    });
    let motion = 0;
    function getActions(row) {
        let post = row.closest(boundary) || row;
        if (post === row && !row.matches(boundary)) {
            for (let i = 0; i < 4 && !post.querySelector('[aria-label="Like"],[aria-label="Share"]'); i++) {
                const parent = post.parentElement;
                if (!parent || parent.matches(root) || parent.querySelectorAll('.fal-row').length !== 1 ||
                    parent.querySelectorAll(message).length > 1 || parent.querySelector(composer)) break;
                post = parent;
            }
        }
        const buttons = Array.from(post.querySelectorAll(action)).filter(el =>
            !el.closest('.fal-header,.fcm-attachment,[role="comment"],[contenteditable="true"]') &&
            (!el.closest(boundary) || el.closest(boundary) === post) &&
            (row.compareDocumentPosition(el) & 4));
        const label = el => el.getAttribute('aria-label') || el.getAttribute('title') || '';
        const like = buttons.find(el => /^(like|unlike|react|remove like|ถูกใจ|เลิกถูกใจ|thích|bỏ thích)/i.test(label(el)));
        const share = buttons.find(el => /^(share|send this to friends|แชร์|chia sẻ)/i.test(label(el))) ||
            buttons.find(el => /^(comment|leave a comment|แสดงความคิดเห็น|bình luận)/i.test(label(el)));
        if (!like || !share) return;
        let strip = like.parentElement;
        while (strip && strip !== post && !strip.contains(share)) strip = strip.parentElement;
        if (!strip || strip === post || strip.contains(rows.get(row)) || strip.hasAttribute('popover') ||
            strip.querySelector(message + ',[contenteditable],article,[role="article"],textarea') ||
            strip.offsetHeight > 85 || !strip.offsetHeight || !strip.showPopover) return;
        const group = strip;
        const outer = strip.parentElement;
        if (!outer.contains(rows.get(row)) && outer !== post && outer !== row && outer.offsetHeight <= strip.offsetHeight + 12 &&
            outer.children.length > 1 && !outer.querySelector('textarea,[contenteditable],'+message) &&
            !outer.hasAttribute('popover')) strip = outer;
        return {strip,group};
    }
    function putBack(row) {
        const item = strips.get(row);
        if (!item) return;
        const {strip,group} = item;
        strips.delete(row);
        if (strip.matches(':popover-open')) strip.hidePopover();
        strip.removeAttribute('popover');
        strip.classList.remove('fal-actions');
        group.classList.remove('fal-buttons');
        for (const key of ['x','y','w']) strip.style.removeProperty('--fal-'+key);
    }
    function positionActions() {
        motion = 0;
        for (const row of live) {
            const r = row.getBoundingClientRect();
            const available = Math.floor((document.documentElement.clientWidth - r.right - 28) / .8);
            let width = Math.min(strips.get(row)?.preferredWidth || 255,available);
            if (width < 235) {
                putBack(row);
                continue;
            }
            let item = strips.get(row);
            if (item && !item.strip.isConnected) {
                putBack(row);
                scanned.delete(row);
                item = null;
            }
            if (!item) {
                if (scanned.has(row)) continue;
                scanned.add(row);
                item = getActions(row);
                if (!item) continue;
                strips.set(row,item);
                item.group.classList.add('fal-buttons');
                item.strip.classList.add('fal-actions');
                item.strip.setAttribute('popover','manual');
            }
            const {strip} = item;
            // Absolute top-layer boxes scroll natively with the document.
            strip.style.setProperty('--fal-x',Math.round(r.right + window.scrollX + 8)+'px');
            strip.style.setProperty('--fal-y',Math.round(r.top + window.scrollY + 4)+'px');
            strip.style.setProperty('--fal-w',Math.floor(width)+'px');
            if (!strip.matches(':popover-open')) {
                try {
                    strip.showPopover();
                    if ((strip.offsetHeight > 52 || strip.scrollWidth > width + 4) && available > width) {
                        width = item.preferredWidth = Math.min(295,available);
                        strip.style.setProperty('--fal-w',width+'px');
                    }
                    if (strip.scrollWidth > width + 4 || strip.offsetHeight * .8 > r.height - 4)
                        putBack(row);
                } catch { putBack(row); }
            }
        }
    }
    function schedule() {
        if (!motion && live.size) motion = requestAnimationFrame(positionActions);
    }
    const visible = new IntersectionObserver(records => {
        for (const {target,isIntersecting} of records) {
            if (isIntersecting && rows.has(target)) live.add(target);
            else {
                live.delete(target);
                scanned.delete(target);
                const strip = strips.get(target)?.strip;
                if (strip?.matches(':popover-open')) strip.hidePopover();
            }
        }
        schedule();
    },{rootMargin:'350px 0px'});

    function restore(row,header) {
        for (const picture of header.querySelectorAll('.fal-centered-avatar')) {
            picture.classList.remove('fal-centered-avatar');
            picture.style.removeProperty('--fal-avatar-offset');
        }
        const layout = compacted.get(row);
        if (layout) {
            layout.card.classList.remove('fal-card');
            for (const el of layout.marked) el.classList.remove('fal-mt','fal-mb','fal-pt','fal-pb','fal-avatar-overflow');
            compacted.delete(row);
        }
        visible.unobserve(row);
        sizes.unobserve(row);
        live.delete(row);
        scanned.delete(row);
        putBack(row);
        for (const el of header.querySelectorAll('.fal-lines,.fal-byline,.fal-hidden-control'))
            el.classList.remove('fal-lines','fal-byline','fal-hidden-control');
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
        schedule();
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
            if (r.addedNodes.length && r.target.nodeType === 1) {
                const row = r.target.closest('.fal-row') || r.target.closest(boundary)?.querySelector('.fal-row');
                if (row && live.has(row)) {
                    scanned.delete(row);
                    if (r.target.closest('.fal-header')) arrangeName(rows.get(row));
                    schedule();
                }
            }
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
        document.querySelectorAll('.fal-tight-feed').forEach(el => el.classList.remove('fal-tight-feed'));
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
        GM_registerMenuCommand('Author Lane 1.4.4 – Rescan and show status', () => {
            setup();
            setTimeout(() => alert([
                'Author Lane 1.4.4',
                'Action lanes: ' + strips.size,
                'Message markers: ' + document.querySelectorAll(message).length,
                'Feed units: ' + document.querySelectorAll(boundary).length,
                'Author rows: ' + rows.size
            ].join('\n')),250);
        });
    }
    setup();
})();
