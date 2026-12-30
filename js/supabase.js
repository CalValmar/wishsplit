/* Client Supabase (clé publique anon uniquement) + accès aux RPC anti-spoiler */
(function () {
  const SUPABASE_URL = 'https://ornxceagylvdojtjfoje.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_5ixB2DOuKdaGGZWhj0Vx5g_j3ian2t1';

  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });

  window.WishSplitSB = {
    getGroup() {
      return client.from('groups').select('*').limit(1).maybeSingle();
    },
    getMembers(groupId) {
      return client.from('members').select('*').eq('group_id', groupId).order('display_name', { ascending: true });
    },
    // Seule lecture autorisée des cadeaux : la RPC masque les champs anti-spoiler côté base.
    getGroupGifts(groupId, viewerId) {
      return client.rpc('get_group_gifts', { p_group_id: groupId, p_viewer_id: viewerId });
    },
    async uploadGiftImage(file) {
      const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const id = window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2);
      const path = 'gifts/' + id + '.' + ext;
      const { error } = await client.storage.from('gift-images').upload(path, file, { contentType: file.type, upsert: false });
      if (error) return { data: null, error };
      return { data: client.storage.from('gift-images').getPublicUrl(path).data.publicUrl, error: null };
    },
    addGift(payload) {
      return client.from('gifts').insert(payload);
    },
    updateOwnGift(giftId, memberId, patch) {
      return client.rpc('update_own_gift', {
        p_gift_id: giftId, p_member_id: memberId,
        p_title: patch.title, p_price: patch.price,
        p_product_url: patch.product_url || null,
        p_description: patch.description || null,
        p_image_url: patch.image_url || null
      });
    },
    deleteOwnGift(giftId, memberId) {
      return client.rpc('delete_own_gift', { p_gift_id: giftId, p_member_id: memberId });
    },
    reserveGift(giftId, memberId) {
      return client.rpc('reserve_gift', { p_gift_id: giftId, p_member_id: memberId });
    },
    cancelReservation(giftId, memberId) {
      return client.rpc('set_gift_flags', {
        p_gift_id: giftId, p_member_id: memberId,
        p_is_reserved: false, p_is_purchased: false, p_topup_paid: false
      });
    },
    setPurchased(giftId, memberId, isPurchased) {
      return client.rpc('set_gift_flags', {
        p_gift_id: giftId, p_member_id: memberId,
        p_is_reserved: null, p_is_purchased: isPurchased, p_topup_paid: null
      });
    },
    setTopupPaid(giftId, memberId, topupPaid) {
      return client.rpc('set_gift_flags', {
        p_gift_id: giftId, p_member_id: memberId,
        p_is_reserved: null, p_is_purchased: null, p_topup_paid: topupPaid
      });
    },
    // Le payload Realtime n'est jamais lu : il sert uniquement de déclencheur à un re-fetch via RPC.
    subscribeGroup(groupId, onChange) {
      return client.channel('wishsplit-' + groupId)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'gifts', filter: 'group_id=eq.' + groupId }, () => onChange('gifts'))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'members', filter: 'group_id=eq.' + groupId }, () => onChange('members'))
        .subscribe();
    },
    removeChannel(channel) {
      if (channel) return client.removeChannel(channel);
    }
  };
})();
