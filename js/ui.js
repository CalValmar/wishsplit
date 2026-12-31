/* Helpers purs + composants réutilisables (Bottom Sheet, modale, toasts) */
(function (root) {
  const MAX_PRICE = 10;

  function parsePrice(raw) {
    if (raw == null) return null;
    const s = String(raw).trim().replace(/\s/g, '').replace(',', '.');
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(s)) return null;
    const value = Number(s);
    if (!(value > 0 && value <= MAX_PRICE)) return null;
    return Math.round(value * 100) / 100;
  }

  function formatEuro(amount) {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(Number(amount) || 0);
  }

  function safeUrl(value) {
    if (typeof value !== 'string') return null;
    const s = value.trim();
    return /^https?:\/\/\S+$/i.test(s) ? s : null;
  }

  function daysUntil(dateStr, nowMs) {
    if (!dateStr) return null;
    const target = Date.parse(String(dateStr).slice(0, 10) + 'T00:00:00Z');
    if (Number.isNaN(target)) return null;
    const now = new Date(nowMs == null ? Date.now() : nowMs);
    const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    return Math.round((target - today) / 86400000);
  }

  function canShowReservation(gift, viewerId) {
    return Boolean(gift) && !gift.is_spoiler_hidden && gift.beneficiary_id !== viewerId;
  }

  function computeTotal(gifts) {
    return gifts.reduce(function (sum, g) {
      const topup = Number(g.topup_amount);
      return sum + Number(g.price) + (topup > 0 ? topup : 0);
    }, 0);
  }

  function hasActiveReservation(gifts, memberId) {
    return Boolean(memberId) && Array.isArray(gifts) &&
      gifts.some(function (g) {
        return canShowReservation(g, memberId) && g.is_reserved === true && g.reserved_by_id === memberId;
      });
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (key) {
      const val = attrs[key];
      if (val == null || val === false) return;
      if (key === 'class') node.className = val;
      else if (key === 'text') node.textContent = val;
      else if (key === 'onClick') node.addEventListener('click', val);
      else if (key === 'onChange') node.addEventListener('change', val);
      else node.setAttribute(key, val === true ? '' : String(val));
    });
    (Array.isArray(children) ? children : children == null ? [] : [children]).forEach(function (child) {
      if (child == null) return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function clear(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function button(label, className, onClick) {
    return el('button', { type: 'button', class: 'tap min-h-[44px] ' + className, onClick: onClick }, label);
  }

  function avatar(name, color, sizeClass) {
    const initials = String(name || '?').trim().charAt(0).toUpperCase();
    return el('span', {
      class: 'inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ' + (sizeClass || 'h-9 w-9 text-sm'),
      style: 'background-color:' + (safeColor(color) || '#880E2D')
    }, initials);
  }

  function safeColor(color) {
    return typeof color === 'string' && /^#[0-9a-fA-F]{6}$/.test(color.trim()) ? color.trim() : null;
  }

  function toast(message, isError) {
    const host = document.getElementById('toast-root');
    if (!host) return;
    const item = el('div', { class: 'ws-toast' + (isError ? ' is-error' : ''), role: 'status', text: message });
    host.appendChild(item);
    setTimeout(function () { item.remove(); }, 3200);
  }

  let activeOverlay = null;
  let activeKeyHandler = null;

  function closeOverlay() {
    if (activeOverlay) activeOverlay.remove();
    activeOverlay = null;
    if (activeKeyHandler) document.removeEventListener('keydown', activeKeyHandler);
    activeKeyHandler = null;
  }

  function openOverlay(content) {
    closeOverlay();
    const overlay = el('div', { class: 'ws-overlay' });
    overlay.appendChild(content);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeOverlay(); });
    activeKeyHandler = function (e) { if (e.key === 'Escape') closeOverlay(); };
    document.addEventListener('keydown', activeKeyHandler);
    document.getElementById('overlay-root').appendChild(overlay);
    activeOverlay = overlay;
    return { close: closeOverlay, root: content };
  }

  function openSheet(options) {
    const panel = el('div', { class: variantIsModal(options.variant) ? 'ws-modal' : 'ws-sheet', role: 'dialog', 'aria-modal': 'true' });
    const header = el('div', { class: 'mb-3 flex items-center justify-between gap-2' }, [
      el('h2', { class: 'text-lg font-extrabold text-slate-900', text: options.title }),
      button('✕', 'rounded-full px-3 text-lg text-slate-500', closeOverlay)
    ]);
    panel.appendChild(header);
    (Array.isArray(options.body) ? options.body : [options.body]).forEach(function (node) {
      if (node) panel.appendChild(node);
    });
    return openOverlay(panel);
  }

  function variantIsModal(variant) { return variant === 'modal'; }


  function confirmSheet(options) {
    return new Promise(function (resolve) {
      let settled = false;
      closeOverlay();
      const overlay = el('div', { class: 'ws-overlay' });
      const panel = el('div', { class: 'ws-modal', role: 'dialog', 'aria-modal': 'true' }, [
        el('h2', { class: 'text-lg font-extrabold text-slate-900', text: options.title }),
        el('p', { class: 'mt-2 text-sm text-slate-600', text: options.message }),
        el('div', { class: 'mt-5 flex gap-2' }, [
          button('Annuler', 'flex-1 rounded-xl border border-slate-300 bg-white text-slate-700', function () { finish(false); }),
          button(options.confirmLabel || 'Confirmer',
            'flex-1 rounded-xl ' + (options.danger ? 'bg-crimson' : 'bg-sapin') + ' font-bold text-white',
            function () { finish(true); })
        ])
      ]);
      overlay.appendChild(panel);
      overlay.addEventListener('click', function (e) { if (e.target === overlay) finish(false); });
      function finish(value) {
        if (settled) return;
        settled = true;
        closeOverlay();
        resolve(value);
      }
      activeKeyHandler = function (e) { if (e.key === 'Escape') finish(false); };
      document.addEventListener('keydown', activeKeyHandler);
      document.getElementById('overlay-root').appendChild(overlay);
      activeOverlay = overlay;
    });
  }

  async function copyText(value) {
    const text = String(value == null ? '' : value);
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (_) { /* repli ci-dessous */ }
    const input = el('textarea', { style: 'position:fixed;left:-9999px' });
    input.value = text;
    document.body.appendChild(input);
    input.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
    input.remove();
    return ok;
  }

  root.WishSplitUI = {
    MAX_PRICE, parsePrice, formatEuro, safeUrl, daysUntil,
    canShowReservation, computeTotal, hasActiveReservation, el, clear, button, avatar, safeColor,
    toast, openSheet, closeOverlay, confirmSheet, copyText
  };
})(typeof window !== 'undefined' ? window : globalThis);
