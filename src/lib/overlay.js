"use strict";

const OVERLAY_BOOTSTRAP = `
(() => {
  if (window.__videoExplainerReady) return;
  window.__videoExplainerReady = true;

  const ease = 'cubic-bezier(.22,.61,.36,1)';
  const style = document.createElement('style');
  style.textContent = \`
    #__ve_cursor {
      position: fixed; left: 0; top: 0; width: 24px; height: 24px;
      z-index: 2147483647; pointer-events: none; will-change: transform;
      transform: translate3d(-100px,-100px,0);
      filter: drop-shadow(0 3px 6px rgba(0,0,0,.55));
    }
    #__ve_ripple {
      position: fixed; left: 0; top: 0; width: 14px; height: 14px;
      margin: -7px 0 0 -7px; border-radius: 50%;
      background: rgba(59,130,246,.55); border: 2px solid rgba(147,197,253,.95);
      z-index: 2147483646; pointer-events: none; opacity: 0;
      transform: translate3d(-100px,-100px,0) scale(1); will-change: transform, opacity;
    }
    @keyframes __ve_ripple_anim {
      0% { opacity: .9; transform: var(--rp) scale(.4); }
      100% { opacity: 0; transform: var(--rp) scale(4.2); }
    }
    #__ve_caption {
      position: fixed; left: 50%; max-width: 78%; padding: 16px 26px 17px;
      background: rgba(10,15,28,.93); backdrop-filter: blur(14px); color: #f1f5f9;
      font: 500 21px/1.45 -apple-system, BlinkMacSystemFont, 'Inter', system-ui, sans-serif;
      border-radius: 14px; border: 1px solid rgba(96,165,250,.32);
      box-shadow: 0 18px 50px rgba(0,0,0,.55); z-index: 2147483645;
      letter-spacing: .1px; text-align: center; opacity: 0;
      transform: translate3d(-50%,14px,0); transition: opacity 320ms \${ease}, transform 320ms \${ease};
      pointer-events: none;
    }
    #__ve_caption.bottom { bottom: 54px; }
    #__ve_caption.top { top: 54px; }
    #__ve_caption.visible { opacity: 1; transform: translate3d(-50%,0,0); }
    #__ve_caption .kicker {
      display: block; font-size: 12px; font-weight: 700; letter-spacing: 1.4px;
      text-transform: uppercase; color: #60a5fa; margin-bottom: 7px;
    }
    #__ve_ring {
      position: fixed; z-index: 2147483644; pointer-events: none; border-radius: 12px;
      opacity: 0; border: 2.5px solid rgba(96,165,250,.95);
      box-shadow: 0 0 0 4px rgba(59,130,246,.18), 0 0 34px rgba(59,130,246,.5);
      transition: opacity 260ms \${ease}, transform 420ms \${ease}, left 420ms \${ease}, top 420ms \${ease}, width 420ms \${ease}, height 420ms \${ease};
    }
    #__ve_ring.visible { opacity: 1; }
    #__ve_title {
      position: fixed; inset: 0; z-index: 2147483640; display: flex;
      flex-direction: column; align-items: center; justify-content: center;
      background: radial-gradient(120% 90% at 50% 0%,#14213d 0%,#070b14 62%,#04060c 100%);
      opacity: 0; pointer-events: none; transition: opacity 460ms \${ease};
      font-family: -apple-system, BlinkMacSystemFont, 'Inter', system-ui, sans-serif;
    }
    #__ve_title.visible { opacity: 1; }
    #__ve_title .title {
      color: #f8fafc; font-size: 58px; font-weight: 700; letter-spacing: -1.2px;
      text-align: center; max-width: 78%; transform: translateY(12px); opacity: 0;
      transition: transform 620ms \${ease} 90ms, opacity 620ms \${ease} 90ms;
    }
    #__ve_title .subtitle {
      color: #93b4e8; font-size: 23px; font-weight: 500; margin-top: 18px;
      text-align: center; max-width: 66%; line-height: 1.45;
      transform: translateY(12px); opacity: 0;
      transition: transform 620ms \${ease} 220ms, opacity 620ms \${ease} 220ms;
    }
    #__ve_title .rule {
      width: 62px; height: 3px; border-radius: 2px; margin-top: 30px;
      background: linear-gradient(90deg,#3b82f6,#60a5fa); transform: scaleX(0);
      transform-origin: center; transition: transform 620ms \${ease} 340ms;
    }
    #__ve_title.visible .title, #__ve_title.visible .subtitle { transform: translateY(0); opacity: 1; }
    #__ve_title.visible .rule { transform: scaleX(1); }
    html.__ve_zooming { overflow: hidden !important; }
  \`;
  document.head.appendChild(style);

  const cursor = document.createElement('div');
  cursor.id = '__ve_cursor';
  cursor.innerHTML = '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M5 2.5 L5 19.2 L9.2 15.3 L11.8 21.2 L14.6 20 L12 14.2 L18 14 Z" fill="#fff" stroke="#111827" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  document.documentElement.appendChild(cursor);

  const ripple = document.createElement('div');
  ripple.id = '__ve_ripple';
  document.documentElement.appendChild(ripple);

  const caption = document.createElement('div');
  caption.id = '__ve_caption';
  document.documentElement.appendChild(caption);

  const ring = document.createElement('div');
  ring.id = '__ve_ring';
  document.documentElement.appendChild(ring);

  const titleCard = document.createElement('div');
  titleCard.id = '__ve_title';
  const title = document.createElement('div');
  title.className = 'title';
  const subtitle = document.createElement('div');
  subtitle.className = 'subtitle';
  const rule = document.createElement('div');
  rule.className = 'rule';
  titleCard.append(title, subtitle, rule);
  document.documentElement.appendChild(titleCard);

  let cursorX = -100;
  let cursorY = -100;
  let zoomWrap = null;

  window.__veMoveCursor = (x, y, ms) => {
    const distance = Math.hypot(x - cursorX, y - cursorY);
    const duration = ms == null ? Math.min(900, Math.max(260, distance * 1.15)) : ms;
    cursor.style.transition = 'transform ' + duration + 'ms ' + ease;
    cursor.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    cursorX = x;
    cursorY = y;
    return duration;
  };

  window.__veMoveCursorRect = (rect, ms) => rect ? window.__veMoveCursor(rect.x + rect.width / 2, rect.y + rect.height / 2, ms) : 0;

  window.__veClickRipple = () => {
    const position = 'translate3d(' + cursorX + 'px,' + cursorY + 'px,0)';
    ripple.style.setProperty('--rp', position);
    ripple.style.animation = 'none';
    void ripple.offsetWidth;
    ripple.style.animation = '__ve_ripple_anim 520ms ' + ease;
    cursor.style.transition = 'transform 110ms ease-out';
    cursor.style.transform = position + ' scale(.86)';
    setTimeout(() => { cursor.style.transform = position + ' scale(1)'; }, 110);
  };

  window.__veShowTitle = (text, subtext) => {
    title.textContent = text || '';
    subtitle.textContent = subtext || '';
    subtitle.style.display = subtext ? '' : 'none';
    void titleCard.offsetWidth;
    titleCard.classList.add('visible');
    cursor.style.opacity = '0';
  };

  window.__veHideTitle = () => {
    titleCard.classList.remove('visible');
    cursor.style.opacity = '1';
  };

  window.__veShowCaption = (text, position, kicker) => {
    caption.className = position === 'top' ? 'top' : 'bottom';
    caption.replaceChildren();
    if (kicker) {
      const label = document.createElement('span');
      label.className = 'kicker';
      label.textContent = kicker;
      caption.appendChild(label);
    }
    caption.appendChild(document.createTextNode(String(text || '')));
    void caption.offsetWidth;
    caption.classList.add('visible');
  };

  window.__veHideCaption = () => caption.classList.remove('visible');

  window.__veHighlightRect = (rect, padding) => {
    const pad = padding == null ? 8 : padding;
    ring.style.left = rect.x - pad + 'px';
    ring.style.top = rect.y - pad + 'px';
    ring.style.width = rect.width + pad * 2 + 'px';
    ring.style.height = rect.height + pad * 2 + 'px';
    ring.classList.add('visible');
  };

  window.__veClearHighlight = () => ring.classList.remove('visible');

  const wrapPage = () => {
    if (zoomWrap) return zoomWrap;
    zoomWrap = document.createElement('div');
    zoomWrap.id = '__ve_zoomwrap';
    zoomWrap.style.cssText = 'position:relative;width:100%;min-height:100vh;will-change:transform;';
    const overlayNodes = [cursor, ripple, caption, ring, titleCard];
    Array.from(document.body.childNodes).filter((node) => !overlayNodes.includes(node)).forEach((node) => zoomWrap.appendChild(node));
    document.body.appendChild(zoomWrap);
    return zoomWrap;
  };

  window.__veZoomTo = (rect, scale, ms) => {
    const wrapper = wrapPage();
    const amount = scale || 1.6;
    const duration = ms || 750;
    const originX = rect ? rect.x + rect.width / 2 : window.innerWidth / 2;
    const originY = rect ? rect.y + rect.height / 2 : window.innerHeight / 2;
    document.documentElement.classList.add('__ve_zooming');
    wrapper.style.transformOrigin = originX + 'px ' + (originY + window.scrollY) + 'px';
    wrapper.style.transition = 'transform ' + duration + 'ms ' + ease;
    wrapper.style.transform = 'scale(' + amount + ')';
    return duration;
  };

  window.__veZoomOut = (ms) => {
    if (!zoomWrap) return 0;
    const duration = ms || 650;
    zoomWrap.style.transition = 'transform ' + duration + 'ms ' + ease;
    zoomWrap.style.transform = 'scale(1)';
    setTimeout(() => document.documentElement.classList.remove('__ve_zooming'), duration);
    return duration;
  };
})();
`;

module.exports = { OVERLAY_BOOTSTRAP };
