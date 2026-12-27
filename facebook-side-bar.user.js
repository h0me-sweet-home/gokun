// ==UserScript==
// @name         Facebook Feed Sidebar
// @namespace    local.facebook.minimal
// @version      1.0.0
// @description  Replace the desktop feed header with a compact left rail.
// @match        https://www.facebook.com/*
// @match        https://facebook.com/*
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        window.onurlchange
// @noframes
// ==/UserScript==

(() => {
    'use strict';
    const wide = matchMedia('(min-width: 900px) and (min-height: 510px)');
    const rail = document.createElement('nav');
    rail.id = 'fb-side-rail';
    rail.setAttribute('aria-label', 'Feed shortcuts');
    document.body.append(rail);
    GM_addStyle(`
        #fb-side-rail { display:none }
        html.fbs-on #fb-side-rail {
            display:flex; flex-direction:column; align-items:center;
            position:fixed; left:10px; top:50%; transform:translateY(-50%);
            z-index:20; padding:6px; gap:2px; border-radius:24px;
            background:var(--card-background,white); color:var(--primary-text,#202124);
            box-shadow:0 2px 10px #0002;
        }
        #fb-side-rail :is(a,button) {
            box-sizing:border-box; display:grid; place-items:center;
            width:40px; height:40px; padding:0; border:0; border-radius:50%;
            color:inherit; background:transparent; cursor:pointer;
        }
        #fb-side-rail :is(a,button):is(:hover,:focus-visible,[aria-current]) {
            background:#1877f21a; color:#1877f2;
        }
        #fb-side-rail hr { width:26px; border:0; border-top:1px solid #8885; margin:4px 0 }
        html.fbs-on:not(.fbs-open) [data-fbs-banner] {
            visibility:hidden !important; pointer-events:none !important;
        }
        html.fbs-on:not(.fbs-open) [data-fbs-main] {
            margin-top:var(--fbs-margin) !important;
        }
    `);

    const root = document.documentElement;
    let banner, main, observer, timer;
    const close = () => root.classList.remove('fbs-open');
    function reveal(target) {
        root.classList.add('fbs-open');
        if (target?.matches('input')) target.focus();
        else target?.click();
    }
    function item(label, path, action) {
        const link = typeof action === 'string';
        const el = document.createElement(link ? 'a' : 'button');
        el.title = label;
        el.setAttribute('aria-label', label);
        if (link) el.href = action;
        else el.onclick = action;
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        for (const [k,v] of Object.entries({width:22,height:22,viewBox:'0 0 24 24',
            fill:'none',stroke:'currentColor','stroke-width':1.9,
            'stroke-linejoin':'round','stroke-linecap':'round','aria-hidden':true}))
            svg.setAttribute(k,v);
        const shape = document.createElementNS(ns,'path');
        shape.setAttribute('d',path);
        svg.append(shape);
        el.append(svg);
        rail.append(el);
        return el;
    }
    const shortcut = selector => () => reveal(banner.querySelector(selector));
    item('Home','M3 10L12 3L21 10V21H15V14H9V21H3Z','/').setAttribute('aria-current','page');
    item('Search','M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21',
        shortcut('input[role="combobox"],input[type="search"],[aria-label="Search Facebook"]'));
    item('Reels','M3 4H21V20H3ZM3 9H21M7 4L10 9M14 4L17 9M10 12L15 15L10 18Z','/reel/');
    item('Marketplace','M3 10L5 4H19L21 10Q19 15 15 11Q12 15 9 11Q5 15 3 10ZM5 13V21H19V13M10 21V16H14V21','/marketplace/');
    item('Groups','M15 8A3 3 0 1 1 9 8A3 3 0 1 1 15 8M6 20Q6 14 12 14Q18 14 18 20M5 6Q1 9 5 11M19 6Q23 9 19 11M2 18Q2 15 5 15M22 18Q22 15 19 15','/groups/');
    item('Gaming','M8 6H16Q20 6 21 13L22 17Q21 21 16 16H8Q3 21 2 17L3 13Q4 6 8 6ZM6 11H10M8 9V13M15 12H15.1M18 10H18.1','/gaming/');
    rail.append(document.createElement('hr'));
    item('Menu','M4 4H9V9H4ZM15 4H20V9H15ZM4 15H9V20H4ZM15 15H20V20H15Z',
        shortcut('[role="button"][aria-label="Menu"]'));
    item('Messenger','M4 17A9 9 0 1 1 8 20L4 21ZM7 14L11 10L14 13L17 10',
        shortcut('[role="button"][aria-label*="Messenger"]'));
    item('Notifications','M4 17H20L18 14V10Q18 4 12 4Q6 4 6 10V14ZM10 20Q12 22 14 20M12 2V4',
        shortcut('[role="button"][aria-label^="Notifications"]'));
    item('Account','M16 8A4 4 0 1 1 8 8A4 4 0 1 1 16 8M4 21Q4 15 12 15Q20 15 20 21Z',
        shortcut('[role="button"][aria-label="Account"],[role="button"][aria-label="Your profile"]'));
    item('Toggle original toolbar (Alt+Shift+B)','M3 4H21V20H3ZM3 9H21',
        () => root.classList.toggle('fbs-open'));

    function setup() {
        observer?.disconnect();
        clearTimeout(timer);
        root.classList.remove('fbs-on','fbs-open');
        banner?.removeAttribute('data-fbs-banner');
        main?.removeAttribute('data-fbs-main');
        main?.style.removeProperty('--fbs-margin');
        if (!wide.matches || !['/','/home.php'].includes(location.pathname)) return;
        function mount() {
            banner = document.querySelector('[role="banner"]');
            main = document.querySelector('[role="main"]');
            if (!banner || !main) return false;
            const bar = banner.getBoundingClientRect();
            const height = bar.height || parseFloat(getComputedStyle(root).getPropertyValue('--header-height')) || 56;
            if (height > 100) return false;
            const top = main.getBoundingClientRect().top + window.scrollY;
            const margin = parseFloat(getComputedStyle(main).marginTop) || 0;
            const padding = parseFloat(getComputedStyle(main).paddingTop) || 0;
            const lift = Math.min(height, Math.max(0, top + padding));
            main.style.setProperty('--fbs-margin', (margin - lift) + 'px');
            main.setAttribute('data-fbs-main','');
            banner.setAttribute('data-fbs-banner','');
            root.classList.add('fbs-on');
            return true;
        }
        if (mount()) return;
        // Wait only during initial loading or a route change.
        observer = new MutationObserver(() => {
            if (mount()) observer.disconnect();
        });
        observer.observe(document.body,{childList:true,subtree:true});
        timer = setTimeout(() => observer.disconnect(), 10000);
    }
    document.addEventListener('keydown', e => {
        if (!root.classList.contains('fbs-on')) return;
        if (e.altKey && e.shiftKey && e.code === 'KeyB') root.classList.toggle('fbs-open');
        if (e.key === 'Escape') close();
    });
    document.addEventListener('pointerdown', e => {
        if (root.classList.contains('fbs-open') && main?.contains(e.target)) close();
    }, true);
    wide.addEventListener('change',setup);
    window.addEventListener('urlchange', () => requestAnimationFrame(setup));
    window.addEventListener('popstate', () => requestAnimationFrame(setup));
    setup();
})();
