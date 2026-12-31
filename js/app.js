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
        const msg = err && err.message ? String(err.message) : String(err);
        if (msg.includes('MEMBER_ALREADY_HAS_RESERVATION') || msg.includes('ALREADY_HAS_ACTIVE_RESERVATION')) {
          UI.toast('Tu as déjà une réservation active. Libère-la dans « Mes Réservations » avant d\'en prendre une autre.', true);
          return;
        }
        const code = err && err.code ? String(err.code) : '';
        UI.toast((code + ' ' + msg).trim() || 'Une erreur est survenue.', true);
      });
    };
  }

  function check(res) {
    if (res.error) throw res.error;
    return res.data;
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
    window.scrollTo(0, 0);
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
    window.scrollTo(0, 0);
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
    window.scrollTo(0, 0);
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
    return el('span', { class: 'shrink-0 rounded-lg bg-amber-50 px-2.5 py-1 text-sm font-extrabold text-crimson', text: UI.formatEuro(gift.price) });
  }

  function giftMedia(gift) {
    const imgUrl = UI.safeUrl(gift.image_url);
    if (!imgUrl) return null;
    return el('img', { src: imgUrl, alt: '', class: 'h-36 w-full rounded-xl object-cover', loading: 'lazy' });
  }

  function giftTileMedia(gift) {
    const imgUrl = UI.safeUrl(gift.image_url);
    if (imgUrl) return el('img', { src: imgUrl, alt: '', class: 'h-28 w-full object-cover', loading: 'lazy' });
    return el('div', { class: 'flex h-28 w-full items-center justify-center bg-slate-100 text-2xl font-extrabold text-slate-300',
      text: String(gift.title || '?').trim().charAt(0).toUpperCase() });
  }

  function productButton(gift) {
    const url = UI.safeUrl(gift.product_url);
    if (!url) return null;
    return el('a', {
      href: url, target: '_blank', rel: 'noopener noreferrer',
      class: 'tap inline-flex min-h-[44px] items-center justify-center rounded-xl border border-crimson px-3 text-xs font-bold text-crimson no-underline'
    }, 'Voir le site marchand');
  }

  function giftCard(gift) {
    const isOwn = !UI.canShowReservation(gift, state.member.id);
    const card = el('button', {
      type: 'button',
      class: 'tap ws-card ws-tile flex min-h-[44px] flex-col text-left',
      onClick: function () { openGiftDetail(gift); }
    });
    card.appendChild(giftTileMedia(gift));
    // Aucune lecture ni rendu des champs de réservation pour ses propres cadeaux.
    card.appendChild(el('div', { class: 'p-2.5' }, [
      el('div', { class: 'flex items-center justify-between gap-1.5' }, [
        priceBadge(gift),
        isOwn ? null : el('span', {
          class: 'min-w-0 truncate rounded-md px-1.5 py-0.5 text-[11px] font-bold ' +
            (gift.is_reserved ? 'bg-amber-50 text-crimson' : 'bg-emerald-50 text-sapin'),
          text: gift.is_reserved ? 'Réservé' : 'Disponible'
        })
      ]),
      el('p', { class: 'mt-1.5 truncate text-xs font-semibold text-slate-700',
        text: isOwn ? 'Pour moi' : 'Pour ' + (gift.beneficiary_name || '?') })
    ]));
    return card;
  }

  function openGiftDetail(gift) {
    const current = state.gifts.find(function (g) { return g.id === gift.id; }) || gift;
    const isOwn = !UI.canShowReservation(current, state.member.id);
    const body = [];
    body.push(giftMedia(current) || giftTileMedia(current));
    body.push(el('div', { class: 'mt-3 flex items-center justify-between gap-2' }, [
      el('div', { class: 'min-w-0' }, [
        el('p', { class: 'text-xs font-semibold text-slate-500', text: isOwn ? 'Pour moi' : 'Pour ' + (current.beneficiary_name || '?') }),
        el('h3', { class: 'mt-0.5 text-lg font-extrabold text-slate-900', text: current.title })
      ]),
      priceBadge(current)
    ]));
    if (current.description) body.push(el('p', { class: 'mt-2 text-sm text-slate-600', text: current.description }));
    if (!isOwn) {
      body.push(el('p', { class: 'mt-2 text-xs font-bold ' + (current.is_reserved ? 'text-sapin' : 'text-slate-500'),
        text: current.is_reserved ? 'Réservé par ' + (current.reserved_by_name || 'quelqu\'un') + (current.is_purchased ? ' · Acheté' : '') : 'Disponible' }));
    }
    const actions = el('div', { class: 'mt-4 space-y-2' });
    if (isOwn) {
      actions.appendChild(UI.button('Modifier', 'w-full rounded-xl bg-crimson text-sm font-bold text-white',
        function () { openGiftSheet(current); }));
    } else {
      if (current.is_reserved) {
        if (current.reserved_by_id === state.member.id) {
          actions.appendChild(UI.button('Annuler ma réservation', 'w-full rounded-xl bg-crimson text-sm font-bold text-white',
            guard(function () { cancelReservation(current); })));
        }
      } else {
        actions.appendChild(UI.button('Réserver ce cadeau', 'w-full rounded-xl bg-sapin text-sm font-bold text-white',
          guard(function () { reserveGift(current); })));
      }
      const link = productButton(current);
      if (link) {
        link.className = 'tap flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700 no-underline';
        actions.appendChild(link);
      }
    }
    body.push(actions);
    UI.openSheet({ title: isOwn ? 'Mon cadeau' : 'Détail du cadeau', body: body });
  }

  function renderGifts() {
    const host = $('gift-list');
    UI.clear(host);
    const gifts = state.gifts.filter(function (g) {
      if (state.filter === 'mine') return g.beneficiary_id === state.member.id;
      if (state.filter !== 'all') return g.beneficiary_id === state.filter;
      return true;
    });
    if (!gifts.length) {
      host.appendChild(el('p', { class: 'col-span-2 py-8 text-center text-sm text-slate-500', text: 'Aucun cadeau dans cette sélection.' }));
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
    let submitting = false;
    const formValue = function (id) {
      const input = form.querySelector('#' + id);
      return input ? input.value.trim() : '';
    };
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
    }, 'Déposer une image (max 5 Mo)'));
    form.appendChild(fileInput);
    form.appendChild(preview);
    if (gift && UI.safeUrl(gift.image_url)) setPreview(UI.safeUrl(gift.image_url));
    form.appendChild(error);

    form.appendChild(el('div', { class: 'mt-4 flex gap-2' }, [
      isEdit ? UI.button('Supprimer', 'rounded-xl border border-red-300 px-3 text-xs font-bold text-red-700',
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
      if (submitting) return;
      submitting = true;
      guard(async function () {
        try {
          error.classList.add('hidden');
          const title = formValue('gift-title');
          const price = UI.parsePrice(formValue('gift-price'));
          const urlRaw = formValue('gift-url');
          const description = formValue('gift-desc') || null;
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
            description: description,
            image_url: imageUrl
          };
          if (isEdit) check(await api.updateOwnGift(gift.id, state.member.id, payload));
          else check(await api.addGift(Object.assign({ group_id: state.group.id, beneficiary_id: state.member.id }, payload)));
          if (objectUrl) URL.revokeObjectURL(objectUrl);
          UI.closeOverlay();
          UI.toast(isEdit ? 'Cadeau mis à jour.' : 'Cadeau ajouté !');
          refreshData();
        } finally { submitting = false; }
      })();
    });

    UI.openSheet({ title: isEdit ? 'Modifier mon cadeau' : 'Ajouter mon cadeau (10 € max)', body: form });
  }

  function reserveGift(gift) {
    return guard(async function () {
      if (!UI.canShowReservation(gift, state.member.id)) {
        UI.toast('Tu ne peux pas réserver ton propre cadeau.', true);
        return;
      }
      if (UI.hasActiveReservation(state.gifts, state.member.id)) {
        UI.toast('Tu as déjà une réservation active. Libère-la dans « Mes Réservations » avant d\'en prendre une autre.', true);
        return;
      }
      const rows = check(await api.reserveGift(gift.id, state.member.id));
      const reserved = Array.isArray(rows) && rows.length ? rows[0] : { price: gift.price, topup_amount: gift.topup_amount };
      refreshData();
      openReservationSuccessModal(gift, reserved);
    })();
  }

  function openReservationSuccessModal(gift, reserved) {
    const price = Number(reserved.price);
    const topup = Number(reserved.topup_amount);
    const body = [
      el('p', { class: 'text-sm text-slate-600', text: 'Tu as réservé « ' + gift.title + ' » pour ' + (gift.beneficiary_name || 'un membre du groupe') + '.' }),
      el('p', { class: 'mt-1 text-xs text-slate-500', text: 'Prix : ' + UI.formatEuro(price) + (topup > 0 ? ' · Complément Charles : ' + UI.formatEuro(topup) : '') })
    ];
    const actions = el('div', { class: 'mt-5 space-y-2' });
    const link = productButton(gift);
    if (link) {
      link.className = 'tap flex min-h-[44px] w-full items-center justify-center rounded-xl bg-crimson text-sm font-bold text-white no-underline';
      link.textContent = 'Aller sur le site marchand';
      actions.appendChild(link);
    }
    if (price < UI.MAX_PRICE && topup > 0) {
      actions.appendChild(UI.button('Voir le complément Charles', 'w-full rounded-xl bg-sapin text-sm font-bold text-white', function () {
        openCharlesModal({ id: gift.id, title: gift.title, price: price, topup_amount: topup });
      }));
    }
    actions.appendChild(UI.button('Retour à la liste', 'w-full rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700', UI.closeOverlay));
    body.push(actions);
    UI.openSheet({ title: 'Cadeau réservé', body: body, variant: 'modal' });
  }

  function cancelReservation(gift) {
    return guard(async function () {
      const ok = await UI.confirmSheet({
        title: 'Libérer la réservation ?',
        message: 'Le cadeau redeviendra disponible pour les autres membres.',
        confirmLabel: 'Libérer la réservation',
        danger: true
      });
      if (!ok) return;
      check(await api.cancelReservation(gift.id, state.member.id));
      UI.toast('Réservation libérée.');
      refreshData();
    })();
  }

  function openCharlesModal(gift) {
    const group = state.group;
    const topup = Number(gift.topup_amount);
    if (!(topup > 0)) return;
    const organizer = group.surprise_organizer_name || 'Charles';
    const wero = group.surprise_wero;
    const paid = gift.topup_paid === true;

    const body = [
      el('p', { class: 'text-sm text-slate-600' }, [
        el('strong', { class: 'font-bold text-slate-800', text: organizer }),
        ' prépare une surprise commune pour tout le monde. Envoie-lui le complément via ',
        el('strong', { class: 'font-bold text-slate-800', text: 'Wero' }),
        ' pour compléter ton cadeau.'
      ])
    ];
    if (paid) {
      body.push(el('p', { class: 'mt-3 rounded-xl bg-sapin px-3 py-2 text-center text-xs font-semibold text-white', text: 'Complément déjà envoyé à ' + organizer }));
    }
    body.push(el('div', { class: 'mt-4 rounded-2xl border-2 border-gold bg-amber-50/60 p-4 text-center' }, [
      el('p', { class: 'text-xs font-semibold uppercase tracking-wide text-slate-600', text: (paid ? 'Complément pour ' : 'Complément à envoyer à ') + organizer }),
      el('p', { class: 'mt-1 text-3xl font-extrabold text-crimson', text: UI.formatEuro(topup) }),
      el('p', { class: 'mt-1 text-xs text-slate-600', text: UI.formatEuro(gift.price) + ' + ' + UI.formatEuro(topup) + ' = ' + UI.formatEuro(Number(gift.price) + topup) })
    ]));
    if (wero) {
      body.push(el('div', { class: 'mt-4' }, [
        copyButton('Copier le numéro de Charles', wero, 'w-full rounded-xl bg-sapin text-sm font-bold text-white')
      ]));
    }

    if (paid) {
      body.push(el('div', { class: 'mt-5 flex gap-2' }, [
        UI.button('Marquer comme non envoyé', 'flex-1 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700', guard(async function () {
          check(await api.setTopupPaid(gift.id, state.member.id, false));
          UI.closeOverlay();
          UI.toast('Complément marqué comme non envoyé.');
          refreshData();
        })),
        UI.button('Fermer', 'flex-1 rounded-xl bg-crimson text-sm font-bold text-white', UI.closeOverlay)
      ]));
    } else {
      body.push(el('div', { class: 'mt-5 flex gap-2' }, [
        UI.button('Pas encore / Fermer', 'flex-1 rounded-xl border border-slate-300 bg-white text-sm font-bold text-slate-700', UI.closeOverlay),
        UI.button('C\'est envoyé', 'flex-1 rounded-xl bg-sapin text-sm font-bold text-white', guard(async function () {
          check(await api.setTopupPaid(gift.id, state.member.id, true));
          UI.closeOverlay();
          UI.toast('Complément marqué comme envoyé.');
          refreshData();
        }))
      ]));
    }

    UI.openSheet({ title: 'Surprise commune avec ' + organizer, body: body, variant: 'modal' });
  }

  function copyButton(label, value, className) {
    return UI.button(label, 'w-full ' + className, guard(async function () {
      const ok = await UI.copyText(value);
      UI.toast(ok ? 'Copié !' : 'Copie impossible.', !ok);
    }));
  }

  function renderReservations() {
    const host = $('reservation-list');
    UI.clear(host);

    const reservations = state.gifts.filter(function (g) {
      return UI.canShowReservation(g, state.member.id) && g.reserved_by_id === state.member.id;
    });
    if (!reservations.length) {
      host.appendChild(el('p', { class: 'py-8 text-center text-sm text-slate-500', text: 'Tu n\'as pas encore réservé de cadeau.' }));
      return;
    }

    reservations.forEach(function (gift) {
      const card = el('article', { class: 'ws-card' });
      card.appendChild(el('div', { class: 'flex items-center justify-between gap-2' }, [
        el('span', { class: 'text-xs font-bold text-slate-600', text: 'Pour ' + (gift.beneficiary_name || '?') }),
        el('div', { class: 'flex items-center gap-0.5' }, [
          priceBadge(gift),
          el('button', {
            type: 'button',
            class: 'tap h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 rounded-lg text-lg leading-none text-slate-400 hover:bg-slate-50',
            'aria-label': 'Options de la réservation',
            onClick: guard(function () { cancelReservation(gift); })
          }, '⋯')
        ])
      ]));
      card.appendChild(el('h3', { class: 'mt-1 text-base font-bold text-slate-900', text: gift.title }));

      const topup = Number(gift.topup_amount);
      if (topup > 0 && Number(gift.price) < UI.MAX_PRICE) {
        const organizer = state.group.surprise_organizer_name || 'Charles';
        card.appendChild(el('div', { class: 'mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2' }, [
          el('p', { class: 'text-xs font-bold text-slate-800', text: 'Complément ' + organizer + ' : ' + UI.formatEuro(topup) }),
          UI.button(gift.topup_paid === true ? 'Complément envoyé' : 'Voir le complément',
            gift.topup_paid === true ? 'rounded-xl bg-sapin px-3 text-xs font-semibold text-white' : 'rounded-xl bg-crimson px-3 text-xs font-bold text-white',
            function () { openCharlesModal(gift); })
        ]));
      }
      host.appendChild(card);
    });
  }

  // Initialisation
  $('btn-add-gift').addEventListener('click', function () { openGiftSheet(null); });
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
