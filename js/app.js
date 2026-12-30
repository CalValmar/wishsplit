/* WishSplit — Écran 0, Onglet 1 (Liste commune), Pop-up Charles, Onglet 2 (Réservations) */
(function () {
  const UI = window.WishSplitUI;
  const api = window.WishSplitSB;
  const el = UI.el;
  const $ = function (id) { return document.getElementById(id); };
  const STORAGE_MEMBER = 'wishsplit_member_id';

  const state = {
    group: null,
    members: [],
    member: null,
    gifts: [],
    filter: 'all',
    tab: 'list',
    channel: null,
    refreshTimer: null
  };

  function guard(fn) {
    return function () {
      if (navigator.onLine === false) {
        UI.toast('Hors-ligne : réessaye dès que la connexion revient.', true);
        return;
      }
      Promise.resolve().then(fn).catch(function (err) {
        console.error('WishSplit:', err && err.code, err && err.message, err && err.details, err && err.hint, err);
        const code = err && err.code ? String(err.code) : '';
        const msg = err && err.message ? String(err.message) : String(err);
        UI.toast((code + ' ' + msg).trim() || 'Une erreur est survenue.', true);
      });
    };
  }

  function check(res) {
    if (res.error) throw res.error;
    return res.data;
  }

  function hasOwnGift() {
    return UI.hasOwnGift(state.gifts, state.member && state.member.id);
  }

  function countdownText(group) {
    const days = UI.daysUntil(group && group.event_date);
    if (days == null) return '';
    if (days > 0) return 'J-' + days;
    if (days === 0) return "C'est le grand jour !";
    return 'Événement passé';
  }

  function accessError(message) {
    const box = $('access-error');
    UI.clear(box);
    if (!message) { box.classList.add('hidden'); return; }
    box.textContent = message;
    box.classList.remove('hidden');
  }

  async function loadMembers() {
    state.members = check(await api.getMembers(state.group.id)) || [];
    renderAccess();
    if (state.member) {
      const updated = state.members.find(function (m) { return m.id === state.member.id; });
      if (updated) state.member = updated;
      renderHeader();
      renderFilters();
    }
  }

  async function loadGroup() {
    accessError(null);
    const group = check(await api.getGroup());
    if (!group) { accessError('Aucun groupe trouvé en base.'); return; }

    state.group = group;
    $('access-group-name').textContent = group.name;
    const cd = countdownText(group);
    $('access-countdown').textContent = cd;
    $('access-countdown').classList.toggle('hidden', !cd);
    $('main-group-name').textContent = group.name;
    $('main-countdown').textContent = cd;

    await loadMembers();
    const savedId = localStorage.getItem(STORAGE_MEMBER);
    const savedMember = state.members.find(function (m) { return m.id === savedId; });
    if (savedMember) enterGroup(savedMember);
  }

  function renderAccess() {
    const block = $('access-members-block');
    if (!state.group) { block.classList.add('hidden'); return; }
    block.classList.remove('hidden');

    const grid = $('access-members');
    UI.clear(grid);
    state.members.forEach(function (m) {
      const btn = UI.button('', 'flex flex-col items-center gap-1 rounded-2xl border border-slate-200 bg-white px-2 py-3 text-xs font-semibold text-slate-800',
        guard(function () { enterGroup(m); }));
      btn.appendChild(UI.avatar(m.display_name, m.avatar_color, 'h-11 w-11 text-base'));
      btn.appendChild(el('span', { class: 'truncate w-full text-center', text: m.display_name }));
      grid.appendChild(btn);
    });
  }

  function renderHeader() {
    UI.clear($('header-avatar'));
    $('header-avatar').appendChild(UI.avatar(state.member.display_name, state.member.avatar_color, 'h-7 w-7 text-xs'));
  }

  function enterGroup(member) {
    state.member = member;
    state.gifts = [];
    state.filter = 'all';
    localStorage.setItem(STORAGE_MEMBER, member.id);
    $('screen-access').classList.add('hidden');
    $('screen-main').classList.remove('hidden');
    renderHeader();
    renderFilters();
    subscribe();
    refreshData();
  }

  async function leaveGroup() {
    api.removeChannel(state.channel);
    state.channel = null;
    state.gifts = [];
    state.member = null;
    localStorage.removeItem(STORAGE_MEMBER);
    $('screen-main').classList.add('hidden');
    $('screen-access').classList.remove('hidden');
    await loadMembers();
    renderAccess();
  }

  function subscribe() {
    api.removeChannel(state.channel);
    state.channel = api.subscribeGroup(state.group.id, function (table) {
      clearTimeout(state.refreshTimer);
      state.refreshTimer = setTimeout(function () {
        if (table === 'members' && !state.member) loadMembers();
        if (state.member) {
          if (table === 'members') loadMembers();
          refreshData();
        }
      }, 250);
    });
  }

  const refreshData = guard(async function () {
    if (!state.group || !state.member) return;
    state.gifts = check(await api.getGroupGifts(state.group.id, state.member.id)) || [];
    render();
  });

  function switchTab(tab) {
    state.tab = tab;
    $('tab-list').classList.toggle('hidden', tab !== 'list');
    $('tab-reservations').classList.toggle('hidden', tab !== 'reservations');
    document.querySelectorAll('.tab-nav').forEach(function (btn) {
      const active = btn.dataset.tab === tab;
      btn.classList.toggle('text-crimson', active);
      btn.classList.toggle('text-slate-400', !active);
    });
    render();
  }

  function render() {
    if (state.tab === 'list') renderGifts();
    else renderReservations();
  }

  function renderFilters() {
    const host = $('gift-filters');
    UI.clear(host);
    const choices = [{ id: 'all', label: 'Tous', color: null }, { id: 'mine', label: 'Mes envies', color: null }]
      .concat(state.members.map(function (m) { return { id: m.id, label: m.display_name, color: m.avatar_color }; }));
    choices.forEach(function (c) {
      const active = state.filter === c.id;
      const btn = UI.button('', 'flex shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-bold ' +
        (active ? 'border-crimson bg-crimson text-white' : 'border-slate-200 bg-white text-slate-700'), function () {
        state.filter = c.id;
        renderFilters();
        renderGifts();
      });
      if (c.color) btn.appendChild(UI.avatar(c.label, c.color, 'h-5 w-5 text-[10px]'));
      btn.appendChild(el('span', { text: c.label }));
      host.appendChild(btn);
    });
  }

  function priceBadge(gift) {
    return el('span', { class: 'rounded-lg bg-amber-50 px-2.5 py-1 text-sm font-extrabold text-crimson', text: UI.formatEuro(gift.price) });
  }

  function giftMedia(gift) {
    const imgUrl = UI.safeUrl(gift.image_url);
    if (!imgUrl) return null;
    return el('img', { src: imgUrl, alt: '', class: 'mt-3 h-36 w-full rounded-xl object-cover', loading: 'lazy' });
  }

  function productLink(gift) {
    const url = UI.safeUrl(gift.product_url);
    if (!url) return null;
    return el('a', {
      href: url, target: '_blank', rel: 'noopener noreferrer',
      class: 'tap inline-flex items-center text-sm font-semibold text-crimson underline'
    }, '🔗 Voir le lien');
  }

  function giftCard(gift) {
    const isOwn = gift.beneficiary_id === state.member.id || gift.is_spoiler_hidden;
    const card = el('article', { class: 'ws-card' });
    const member = state.members.find(function (m) { return m.id === gift.beneficiary_id; });

    card.appendChild(el('div', { class: 'flex items-start justify-between gap-2' }, [
      el('div', { class: 'flex items-center gap-2' }, [
        UI.avatar(isOwn ? 'Moi' : (gift.beneficiary_name || '?'), isOwn ? '#880E2D' : (member && member.avatar_color), 'h-9 w-9 text-sm'),
        el('div', {}, [
          el('p', { class: 'text-xs font-bold text-slate-800', text: isOwn ? 'Pour moi' : 'Pour ' + (gift.beneficiary_name || '?') }),
          isOwn ? el('p', { class: 'text-[11px] text-slate-400', text: '(Statut masqué)' }) : null
        ])
      ]),
      priceBadge(gift)
    ]));

    card.appendChild(el('h3', { class: 'mt-3 text-base font-bold text-slate-900', text: gift.title }));
    if (gift.description) card.appendChild(el('p', { class: 'mt-1 text-sm text-slate-600', text: gift.description }));
    const media = giftMedia(gift);
    if (media) card.appendChild(media);
    const link = productLink(gift);
    if (link) card.appendChild(el('div', { class: 'mt-2' }, link));

    if (isOwn) {
      // Aucune lecture ni rendu des champs de réservation pour ses propres cadeaux.
      card.appendChild(el('div', { class: 'mt-3 flex justify-end' },
        UI.button('✏️ Modifier', 'rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-700',
          function () { openGiftSheet(gift); })));
      return card;
    }

    const footer = el('div', { class: 'mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3' });
    if (gift.is_reserved) {
      footer.appendChild(el('span', { class: 'text-xs font-bold text-sapin',
        text: '🔒 Réservé par ' + (gift.reserved_by_name || 'quelqu\'un') + (gift.is_purchased ? ' · ✅ Acheté' : '') }));
      if (gift.reserved_by_id === state.member.id) {
        footer.appendChild(UI.button('Annuler ma réservation', 'rounded-xl border border-slate-300 px-3 text-xs font-bold text-slate-700',
          guard(function () { cancelReservation(gift); })));
      }
    } else {
      footer.appendChild(el('span', { class: 'text-xs font-bold text-sapin', text: '🟢 Disponible' }));
      footer.appendChild(UI.button('🛒 Réserver ce cadeau', 'rounded-xl bg-sapin px-3 text-xs font-bold text-white',
        guard(function () { reserveGift(gift); })));
    }
    card.appendChild(footer);
    return card;
  }

  function renderGifts() {
    const host = $('gift-list');
    UI.clear(host);
    const hasOwn = Boolean(hasOwnGift());
    const btnAdd = $('btn-add-gift');
    btnAdd.disabled = hasOwn;
    btnAdd.classList.toggle('opacity-60', hasOwn);
    btnAdd.textContent = hasOwn ? '✅ Ton cadeau est déjà sur la liste (1 max)' : '+ Ajouter mon cadeau (10 € max)';
    const gifts = state.gifts.filter(function (g) {
      if (state.filter === 'mine') return g.beneficiary_id === state.member.id;
      if (state.filter !== 'all') return g.beneficiary_id === state.filter;
      return true;
    });
    if (!gifts.length) {
      host.appendChild(el('p', { class: 'py-8 text-center text-sm text-slate-500', text: 'Aucun cadeau dans cette sélection.' }));
      return;
    }
    gifts.forEach(function (g) { host.appendChild(giftCard(g)); });
  }

  function field(labelText, id, type, placeholder, value, extraAttrs) {
    const input = el('input', Object.assign({
      id: id, type: type, placeholder: placeholder || '', value: value == null ? '' : String(value),
      class: 'tap mt-1 min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base'
    }, extraAttrs || {}));
    return el('div', { class: 'mt-3' }, [
      el('label', { for: id, class: 'block text-xs font-semibold text-slate-600', text: labelText }),
      input
    ]);
  }

  function openGiftSheet(gift) {
    const isEdit = Boolean(gift);
    if (!isEdit && hasOwnGift()) {
      UI.toast('Une seule envie par personne : modifie ton cadeau.', true);
      return;
    }
    const form = el('form', { class: 'space-y-1' });
    const error = el('p', { class: 'hidden rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-800', role: 'alert' });
    const showFormError = function (msg) { error.textContent = msg; error.classList.remove('hidden'); };

    form.appendChild(field('Titre *', 'gift-title', 'text', 'Ex. Livre de cuisine', gift && gift.title));
    form.appendChild(field('Prix en € (0,01 à 10,00) *', 'gift-price', 'text', 'Ex. 6,50',
      gift ? String(gift.price).replace('.', ',') : '', { inputmode: 'decimal', autocomplete: 'off' }));
    form.appendChild(field('Lien marchand (optionnel)', 'gift-url', 'text', 'https://...', gift && gift.product_url, { inputmode: 'url' }));
    form.appendChild(field('Description / taille / couleur', 'gift-desc', 'text', 'Optionnel', gift && gift.description));
    const imageUrlField = field('Photo : lien https:// (ou dépôt ci-dessous)', 'gift-image', 'text', 'https://...', gift && gift.image_url, { inputmode: 'url' });
    const imageInput = imageUrlField.querySelector('input');
    const fileInput = el('input', {
      id: 'gift-image-file', type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', class: 'sr-only'
    });
    const preview = el('img', { alt: 'Aperçu de la photo', class: 'mt-2 hidden h-32 w-full rounded-xl object-cover' });
    let selectedFile = null;
    let objectUrl = null;
    function setPreview(url) {
      if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
      if (url && url.indexOf('blob:') === 0) objectUrl = url;
      if (url) { preview.src = url; preview.classList.remove('hidden'); }
      else { preview.removeAttribute('src'); preview.classList.add('hidden'); }
    }
    fileInput.addEventListener('change', function () {
      const file = fileInput.files && fileInput.files[0];
      imageInput.value = '';
      selectedFile = null;
      setPreview(null);
      if (!file) return;
      if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type) || file.size > 5 * 1024 * 1024) {
        showFormError('Image invalide : JPEG/PNG/WebP/GIF, 5 Mo maximum.');
        return;
      }
      error.classList.add('hidden');
      selectedFile = file;
      setPreview(URL.createObjectURL(file));
    });
    imageInput.addEventListener('input', function () {
      selectedFile = null;
      fileInput.value = '';
      setPreview(UI.safeUrl(imageInput.value.trim()));
    });
    form.appendChild(imageUrlField);
    form.appendChild(el('label', {
      for: 'gift-image-file',
      class: 'tap mt-2 flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-bg px-3 text-xs font-bold text-slate-700'
    }, '📷 Déposer une image (max 5 Mo)'));
    form.appendChild(fileInput);
    form.appendChild(preview);
    if (gift && UI.safeUrl(gift.image_url)) setPreview(UI.safeUrl(gift.image_url));
    form.appendChild(error);

    form.appendChild(el('div', { class: 'mt-4 flex gap-2' }, [
      isEdit ? UI.button('🗑 Supprimer', 'rounded-xl border border-red-300 px-3 text-xs font-bold text-red-700',
        guard(async function () {
          const ok = await UI.confirmSheet({
            title: 'Supprimer ce cadeau ?', message: 'Cette action est définitive.', confirmLabel: 'Supprimer', danger: true
          });
          if (!ok) return;
          check(await api.deleteOwnGift(gift.id, state.member.id));
          UI.closeOverlay();
          UI.toast('Cadeau supprimé.');
          refreshData();
        })) : null,
      el('button', { type: 'submit', class: 'tap min-h-[44px] flex-1 rounded-xl bg-crimson text-sm font-bold text-white' },
        isEdit ? 'Enregistrer' : 'Ajouter le cadeau')
    ]));

    form.addEventListener('submit', function (e) {
      e.preventDefault(); // synchrone : sinon le navigateur recharge avant l'INSERT
      guard(async function () {
        error.classList.add('hidden');
        const title = $('gift-title').value.trim();
        const price = UI.parsePrice($('gift-price').value);
        const urlRaw = $('gift-url').value.trim();
        const imageRaw = imageInput.value.trim();
        if (!title) { showFormError('Le titre est requis.'); return; }
        if (price == null) { showFormError('Le prix doit être compris entre 0,01 € et 10,00 €.'); return; }
        if (urlRaw && !UI.safeUrl(urlRaw)) { showFormError('Le lien marchand doit commencer par http:// ou https://.'); return; }
        if (!selectedFile && imageRaw && !UI.safeUrl(imageRaw)) {
          showFormError('L\'URL de la photo doit commencer par http:// ou https://.');
          return;
        }

        const imageUrl = selectedFile ? check(await api.uploadGiftImage(selectedFile)) : (UI.safeUrl(imageRaw) || null);
        const payload = {
          title: title,
          price: price,
          product_url: UI.safeUrl(urlRaw) || null,
          description: $('gift-desc').value.trim() || null,
          image_url: imageUrl
        };
        if (isEdit) check(await api.updateOwnGift(gift.id, state.member.id, payload));
        else check(await api.addGift(Object.assign({ group_id: state.group.id, beneficiary_id: state.member.id }, payload)));
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        UI.closeOverlay();
        UI.toast(isEdit ? 'Cadeau mis à jour.' : 'Cadeau ajouté !');
        refreshData();
      })();
    });

    UI.openSheet({ title: isEdit ? 'Modifier mon cadeau' : 'Ajouter mon cadeau (10 € max)', body: form });
  }

  function reserveGift(gift) {
    return guard(async function () {
      const rows = check(await api.reserveGift(gift.id, state.member.id));
      const reserved = Array.isArray(rows) && rows.length ? rows[0] : { price: gift.price, topup_amount: gift.topup_amount };
      UI.toast('Cadeau réservé !');
      refreshData();
      const price = Number(reserved.price);
      const topup = Number(reserved.topup_amount);
      if (price < UI.MAX_PRICE && topup > 0) {
        openCharlesModal({
          id: gift.id,
          title: gift.title,
          price: price,
          topup_amount: topup
        });
      }
    })();
  }

  function cancelReservation(gift) {
    return guard(async function () {
      const ok = await UI.confirmSheet({
        title: 'Annuler la réservation ?',
        message: 'Le cadeau redeviendra disponible pour les autres membres.',
        confirmLabel: 'Annuler la réservation',
        danger: true
      });
      if (!ok) return;
      check(await api.cancelReservation(gift.id, state.member.id));
      UI.toast('Réservation annulée.');
      refreshData();
    })();
  }

  function openCharlesModal(gift) {
    const group = state.group;
    const topup = Number(gift.topup_amount);
    if (!(topup > 0)) return;
    const organizer = group.surprise_organizer_name || 'Charles';

    const body = [];
    body.push(el('p', { class: 'text-sm text-slate-600', text: 'Pour ' + gift.title }));
    body.push(el('div', { class: 'mt-3 rounded-2xl border-2 border-gold bg-amber-50/60 p-4 text-center' }, [
      el('p', { class: 'text-xs font-semibold uppercase tracking-wide text-slate-600', text: 'Complément à envoyer à ' + organizer }),
      el('p', { class: 'mt-1 text-3xl font-extrabold text-crimson', text: UI.formatEuro(topup) }),
      el('p', { class: 'mt-1 text-xs text-slate-600', text: UI.formatEuro(gift.price) + ' + ' + UI.formatEuro(topup) + ' = ' + UI.formatEuro(Number(gift.price) + topup) })
    ]));

    const qrBox = el('div', { class: 'mt-4 flex justify-center' });
    const qrUrl = UI.safeUrl(group.surprise_qr_url);
    if (qrUrl && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(qrUrl)) {
      qrBox.appendChild(el('img', { src: qrUrl, alt: 'QR Code ' + organizer, class: 'h-44 w-44 rounded-xl border border-slate-200' }));
    } else if (window.QRCode && window.QRCode.toCanvas) {
      const canvas = el('canvas', { class: 'h-44 w-44 rounded-xl border border-slate-200' });
      qrBox.appendChild(canvas);
      const payload = group.surprise_qr_url || group.surprise_revolut || group.surprise_wero || group.surprise_phone || organizer;
      window.QRCode.toCanvas(canvas, String(payload), { width: 176, margin: 1 }, function (err) {
        if (err) UI.clear(qrBox);
      });
    } else {
      qrBox.appendChild(el('p', { class: 'text-xs text-slate-500', text: 'QR code indisponible : utilise les boutons ci-dessous.' }));
    }
    body.push(qrBox);

    const actions = el('div', { class: 'mt-4 space-y-2' });
    const revolut = UI.safeUrl(group.surprise_revolut);
    if (revolut) {
      actions.appendChild(el('a', {
        href: revolut, target: '_blank', rel: 'noopener noreferrer',
        class: 'tap flex min-h-[44px] w-full items-center justify-center rounded-xl bg-crimson text-sm font-bold text-white no-underline'
      }, '💸 Ouvrir Revolut (' + organizer + ')'));
    } else if (group.surprise_revolut) {
      actions.appendChild(copyButton('💸 Copier Revolut', group.surprise_revolut, 'bg-crimson text-white'));
    }
    if (group.surprise_wero) {
      const weroUrl = UI.safeUrl(group.surprise_wero);
      if (weroUrl) {
        actions.appendChild(el('a', {
          href: weroUrl, target: '_blank', rel: 'noopener noreferrer',
          class: 'tap flex min-h-[44px] w-full items-center justify-center rounded-xl bg-sapin text-sm font-bold text-white no-underline'
        }, '📲 Payer via Wero'));
      } else {
        actions.appendChild(copyButton('📲 Payer via Wero (copier)', group.surprise_wero, 'bg-sapin text-white'));
      }
    }
    if (group.surprise_phone) actions.appendChild(copyButton('📋 Copier le N° de téléphone', group.surprise_phone, 'border border-slate-300 bg-white text-slate-800'));
    if (group.surprise_iban) actions.appendChild(copyButton('💳 Copier l\'IBAN', group.surprise_iban, 'border border-slate-300 bg-white text-slate-800'));
    body.push(actions);

    const coordinates = [
      ['Revolut', group.surprise_revolut],
      ['Wero', group.surprise_wero],
      ['Téléphone', group.surprise_phone],
      ['IBAN', group.surprise_iban]
    ].filter(function (row) { return row[1]; });
    if (coordinates.length) {
      body.push(el('div', { class: 'mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-700' },
        coordinates.map(function (row) {
          return el('p', { class: 'break-all', text: row[0] + ' : ' + row[1] });
        })));
    }

    body.push(el('div', { class: 'mt-5 flex gap-2' }, [
      UI.button('Passer / Fermer', 'flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700', UI.closeOverlay),
      UI.button('✅ C\'est envoyé !', 'flex-1 rounded-xl bg-sapin text-sm font-bold text-white', guard(async function () {
        check(await api.setTopupPaid(gift.id, state.member.id, true));
        UI.closeOverlay();
        UI.toast('Complément marqué comme envoyé !');
        refreshData();
      }))
    ]));

    UI.openSheet({ title: 'Surprise Commune avec ' + organizer, body: body, variant: 'modal' });
  }

  function copyButton(label, value, className) {
    return UI.button(label, 'w-full ' + className, guard(async function () {
      const ok = await UI.copyText(value);
      UI.toast(ok ? 'Copié !' : 'Copie impossible : sélectionne la valeur affichée.', !ok);
    }));
  }

  function renderReservations() {
    const host = $('reservation-list');
    const totalBox = $('reservation-total');
    UI.clear(host);
    UI.clear(totalBox);

    const reservations = state.gifts.filter(function (g) {
      return UI.canShowReservation(g, state.member.id) && g.reserved_by_id === state.member.id;
    });
    if (!reservations.length) {
      host.appendChild(el('p', { class: 'py-8 text-center text-sm text-slate-500', text: 'Tu n\'as pas encore réservé de cadeau.' }));
      totalBox.classList.add('hidden');
      return;
    }

    reservations.forEach(function (gift) {
      const card = el('article', { class: 'ws-card' });
      card.appendChild(el('div', { class: 'flex items-center justify-between gap-2' }, [
        el('span', { class: 'text-xs font-bold text-slate-600', text: 'Pour ' + (gift.beneficiary_name || '?') }),
        priceBadge(gift)
      ]));
      card.appendChild(el('h3', { class: 'mt-2 text-base font-bold text-slate-900', text: gift.title }));
      const link = productLink(gift);
      if (link) card.appendChild(el('div', { class: 'mt-1' }, link));

      const checkbox = el('input', {
        type: 'checkbox', class: 'h-5 w-5 accent-[#0B3D2E]',
        onChange: guard(async function () {
          check(await api.setPurchased(gift.id, state.member.id, checkbox.checked));
          UI.toast(checkbox.checked ? 'Marqué comme acheté !' : 'Remis à réserver.');
          refreshData();
        })
      });
      checkbox.checked = Boolean(gift.is_purchased);
      card.appendChild(el('label', { class: 'tap mt-3 flex items-center gap-2 rounded-xl border border-slate-200 px-3 text-sm font-bold text-sapin' }, [
        checkbox, 'Acheté'
      ]));

      const topup = Number(gift.topup_amount);
      if (topup > 0) {
        const organizer = state.group.surprise_organizer_name || 'Charles';
        const status = gift.topup_paid ? 'Payé ✅' : 'À régler';
        card.appendChild(el('div', { class: 'mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2' }, [
          el('div', {}, [
            el('p', { class: 'text-xs font-bold text-slate-800', text: 'Complément ' + organizer + ' : ' + UI.formatEuro(topup) }),
            el('p', { class: 'text-[11px] font-semibold ' + (gift.topup_paid ? 'text-sapin' : 'text-crimson'), text: status })
          ]),
          gift.topup_paid ? null : UI.button('Payer le complément', 'rounded-xl bg-crimson px-3 text-xs font-bold text-white', function () {
            openCharlesModal(gift);
          })
        ]));
      }
      host.appendChild(card);
    });

    const total = UI.computeTotal(reservations);
    totalBox.classList.remove('hidden');
    totalBox.appendChild(el('p', { class: 'text-xs font-bold uppercase tracking-wide text-slate-500', text: 'Total engagé' }));
    totalBox.appendChild(el('p', { class: 'mt-1 text-2xl font-extrabold text-sapin', text: UI.formatEuro(total) }));
    totalBox.appendChild(el('p', { class: 'mt-1 text-xs text-slate-500', text: reservations.length + ' × ' + UI.formatEuro(UI.MAX_PRICE) }));
  }

  // Initialisation
  $('btn-add-gift').addEventListener('click', function () {
    if (hasOwnGift()) { UI.toast('Une seule envie par personne : modifie ton cadeau.', true); return; }
    openGiftSheet(null);
  });
  $('btn-switch-profile').addEventListener('click', guard(async function () {
    const ok = await UI.confirmSheet({
      title: 'Changer de profil ?',
      message: 'Pour protéger les surprises, tes réservations et les statuts associés à ton profil ne seront plus affichés après le changement.',
      confirmLabel: 'Changer de profil',
      danger: true
    });
    if (ok) await leaveGroup();
  }));
  document.querySelectorAll('.tab-nav').forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.dataset.tab); });
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && state.member) refreshData();
  });

  function updateOffline() {
    const online = navigator.onLine !== false;
    $('offline-banner').classList.toggle('hidden', online);
    if (online && state.member) refreshData();
  }
  window.addEventListener('online', updateOffline);
  window.addEventListener('offline', updateOffline);
  updateOffline();
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(console.error);
    });
  }

  guard(function () { return loadGroup(); })();
})();
