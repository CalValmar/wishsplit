-- ============================================================
-- WishSplit — Schéma Supabase / PostgreSQL (V1)
-- Groupe unique : Le TroubaNoël 2K26 (24/01/2027)
-- Règle absolue : AUCUN SELECT direct sur public.gifts pour anon.
-- ============================================================

-- 1. Groupes / Événement & coordonnées Wero de Charles
CREATE TABLE IF NOT EXISTS public.groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  invite_code text UNIQUE NOT NULL,
  event_date date,
  surprise_organizer_name text NOT NULL DEFAULT 'Charles',
  surprise_qr_url text,
  surprise_revolut text,
  surprise_wero text,
  surprise_phone text,
  surprise_iban text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Participants du groupe
CREATE TABLE IF NOT EXISTS public.members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  display_name text NOT NULL,
  avatar_color text NOT NULL DEFAULT '#880E2D',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3. Cadeaux, réservation exclusive & complément automatique
CREATE TABLE IF NOT EXISTS public.gifts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id uuid NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  beneficiary_id uuid NOT NULL REFERENCES public.members(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  product_url text,
  image_url text,
  price numeric(10,2) NOT NULL CHECK (price > 0 AND price <= 10.00),
  is_reserved boolean NOT NULL DEFAULT false,
  reserved_by_id uuid REFERENCES public.members(id) ON DELETE SET NULL,
  is_purchased boolean NOT NULL DEFAULT false,
  topup_amount numeric(10,2) GENERATED ALWAYS AS (10.00 - price) STORED,
  topup_paid boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reserved_consistency CHECK (
    (is_reserved = false AND reserved_by_id IS NULL AND is_purchased = false)
    OR
    (is_reserved = true AND reserved_by_id IS NOT NULL)
  )
);

-- Retire l'ancienne limitation « 1 envie par personne » (ajouts désormais illimités)
ALTER TABLE public.gifts DROP CONSTRAINT IF EXISTS gifts_one_per_beneficiary;
DROP INDEX IF EXISTS public.gifts_one_per_beneficiary;

-- Index utiles
CREATE INDEX IF NOT EXISTS idx_members_group_id ON public.members(group_id);
CREATE INDEX IF NOT EXISTS idx_gifts_group_id ON public.gifts(group_id);
CREATE INDEX IF NOT EXISTS idx_gifts_beneficiary_id ON public.gifts(beneficiary_id);
CREATE INDEX IF NOT EXISTS idx_gifts_reserved_by_id ON public.gifts(reserved_by_id);

-- ============================================================
-- RLS : aucun SELECT direct sur gifts (anti-spoiler)
-- ============================================================
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gifts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "gifts_select_all" ON public.gifts;
DROP POLICY IF EXISTS "gifts_update_all" ON public.gifts;
DROP POLICY IF EXISTS "gifts_delete_all" ON public.gifts;

DROP POLICY IF EXISTS "groups_read_all" ON public.groups;
CREATE POLICY "groups_read_all" ON public.groups FOR SELECT USING (true);

DROP POLICY IF EXISTS "members_read_all" ON public.members;
CREATE POLICY "members_read_all" ON public.members FOR SELECT USING (true);

DROP POLICY IF EXISTS "members_insert_all" ON public.members;
CREATE POLICY "members_insert_all" ON public.members FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "gifts_insert_all" ON public.gifts;
CREATE POLICY "gifts_insert_all" ON public.gifts FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "gifts_update_own_wish" ON public.gifts;
CREATE POLICY "gifts_update_own_wish" ON public.gifts
  FOR UPDATE USING (true) WITH CHECK (price > 0 AND price <= 10.00);

DROP POLICY IF EXISTS "gifts_delete_own_wish" ON public.gifts;
CREATE POLICY "gifts_delete_own_wish" ON public.gifts FOR DELETE USING (true);

-- ============================================================
-- RPC Anti-Spoiler : lecture des cadeaux d'un groupe
-- Masque is_reserved, reserved_by_id, is_purchased, topup_paid
-- si le cadeau appartient au viewer (beneficiary_id = p_viewer_id)
-- ============================================================
CREATE OR REPLACE FUNCTION public.get_group_gifts(
  p_group_id uuid,
  p_viewer_id uuid
)
RETURNS TABLE (
  id uuid,
  group_id uuid,
  beneficiary_id uuid,
  beneficiary_name text,
  title text,
  description text,
  product_url text,
  image_url text,
  price numeric(10,2),
  topup_amount numeric(10,2),
  is_spoiler_hidden boolean,
  is_reserved boolean,
  reserved_by_id uuid,
  reserved_by_name text,
  is_purchased boolean,
  topup_paid boolean,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    g.id,
    g.group_id,
    g.beneficiary_id,
    b.display_name AS beneficiary_name,
    g.title,
    g.description,
    g.product_url,
    g.image_url,
    g.price,
    g.topup_amount,
    (g.beneficiary_id = p_viewer_id) AS is_spoiler_hidden,
    CASE WHEN g.beneficiary_id = p_viewer_id THEN NULL ELSE g.is_reserved END AS is_reserved,
    CASE WHEN g.beneficiary_id = p_viewer_id THEN NULL ELSE g.reserved_by_id END AS reserved_by_id,
    CASE WHEN g.beneficiary_id = p_viewer_id THEN NULL ELSE r.display_name END AS reserved_by_name,
    CASE WHEN g.beneficiary_id = p_viewer_id THEN NULL ELSE g.is_purchased END AS is_purchased,
    CASE WHEN g.beneficiary_id = p_viewer_id THEN NULL ELSE g.topup_paid END AS topup_paid,
    g.created_at
  FROM public.gifts g
  JOIN public.members b ON b.id = g.beneficiary_id
  LEFT JOIN public.members r ON r.id = g.reserved_by_id
  WHERE g.group_id = p_group_id
  ORDER BY g.created_at DESC;
$$;

-- ============================================================
-- RPC Réservation atomique (anti-concurrence & anti-auto-résa)
-- ============================================================
CREATE OR REPLACE FUNCTION public.reserve_gift(
  p_gift_id uuid,
  p_member_id uuid
)
RETURNS TABLE (
  id uuid,
  price numeric(10,2),
  topup_amount numeric(10,2),
  is_reserved boolean,
  reserved_by_id uuid
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_gift public.gifts%ROWTYPE;
BEGIN
  -- Sérialise les réservations d'un même membre, même sur deux cadeaux différents.
  -- Alias obligatoires : les colonnes de sortie (id…) sont aussi des variables PL/pgSQL.
  PERFORM 1 FROM public.members m WHERE m.id = p_member_id FOR UPDATE;

  SELECT g.* INTO v_gift
  FROM public.gifts g
  WHERE g.id = p_gift_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'GIFT_NOT_FOUND';
  END IF;

  IF v_gift.beneficiary_id = p_member_id THEN
    RAISE EXCEPTION 'CANNOT_RESERVE_OWN_GIFT';
  END IF;

  IF v_gift.is_reserved THEN
    RAISE EXCEPTION 'ALREADY_RESERVED';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.gifts g2
    WHERE g2.group_id = v_gift.group_id
      AND g2.reserved_by_id = p_member_id
      AND g2.is_reserved = true
  ) THEN
    RAISE EXCEPTION 'MEMBER_ALREADY_HAS_RESERVATION';
  END IF;

  UPDATE public.gifts g
  SET
    is_reserved = true,
    reserved_by_id = p_member_id
  WHERE g.id = p_gift_id
  RETURNING
    g.id,
    g.price,
    g.topup_amount,
    g.is_reserved,
    g.reserved_by_id
  INTO id, price, topup_amount, is_reserved, reserved_by_id;

  RETURN NEXT;
END;
$$;

-- ============================================================
-- RPC Mutations via SECURITY DEFINER
-- PostgREST exige SELECT sur une table pour UPDATE/DELETE ; sans
-- SELECT direct sur gifts (anti-spoiler), les mutations passent par ici.
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_own_gift(
  p_gift_id uuid,
  p_member_id uuid,
  p_title text,
  p_price numeric,
  p_product_url text,
  p_description text,
  p_image_url text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.gifts
  SET title = p_title,
      price = p_price,
      product_url = p_product_url,
      description = p_description,
      image_url = p_image_url
  WHERE id = p_gift_id AND beneficiary_id = p_member_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'GIFT_NOT_FOUND';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_own_gift(
  p_gift_id uuid,
  p_member_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.gifts
  WHERE id = p_gift_id AND beneficiary_id = p_member_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'GIFT_NOT_FOUND';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_gift_flags(
  p_gift_id uuid,
  p_member_id uuid,
  p_is_reserved boolean DEFAULT NULL,
  p_is_purchased boolean DEFAULT NULL,
  p_topup_paid boolean DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.gifts
  SET is_reserved = COALESCE(p_is_reserved, is_reserved),
      reserved_by_id = CASE WHEN p_is_reserved = false THEN NULL ELSE reserved_by_id END,
      is_purchased = CASE WHEN p_is_reserved = false THEN false ELSE COALESCE(p_is_purchased, is_purchased) END,
      topup_paid = COALESCE(p_topup_paid, topup_paid)
  WHERE id = p_gift_id AND reserved_by_id = p_member_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'GIFT_NOT_FOUND';
  END IF;
END;
$$;

-- ============================================================
-- Groupe unique & complément Wero de Charles
-- ============================================================
INSERT INTO public.groups (name, invite_code, event_date, surprise_organizer_name, surprise_wero)
VALUES ('Le TroubaNoël 2K26', 'NOEL2026', '2027-01-24', 'Charles', '0664046385')
ON CONFLICT (invite_code) DO NOTHING;

UPDATE public.groups
SET name = 'Le TroubaNoël 2K26',
    event_date = '2027-01-24',
    surprise_revolut = NULL,
    surprise_wero = '0664046385',
    surprise_phone = NULL,
    surprise_iban = NULL,
    surprise_qr_url = NULL
WHERE invite_code = 'NOEL2026';

-- ============================================================
-- Privilèges : jamais de SELECT direct sur gifts pour anon
-- (la lecture passe uniquement par get_group_gifts)
-- ============================================================
REVOKE ALL ON TABLE public.groups, public.members, public.gifts FROM anon, authenticated;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;

GRANT USAGE ON SCHEMA public TO anon, service_role;
GRANT SELECT ON public.groups TO anon, service_role;
GRANT UPDATE ON public.groups TO service_role;
GRANT SELECT, INSERT ON public.members TO anon, service_role;
GRANT DELETE ON public.members TO service_role;
GRANT INSERT, UPDATE, DELETE ON public.gifts TO anon, service_role;
GRANT EXECUTE ON FUNCTION public.get_group_gifts(uuid, uuid) TO anon, service_role;
GRANT EXECUTE ON FUNCTION public.reserve_gift(uuid, uuid) TO anon, service_role;
GRANT EXECUTE ON FUNCTION public.update_own_gift(uuid, uuid, text, numeric, text, text, text) TO anon, service_role;
GRANT EXECUTE ON FUNCTION public.delete_own_gift(uuid, uuid) TO anon, service_role;
GRANT EXECUTE ON FUNCTION public.set_gift_flags(uuid, uuid, boolean, boolean, boolean) TO anon, service_role;

-- ============================================================
-- Storage public pour les photos de cadeaux
-- ============================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('gift-images', 'gift-images', true, 5242880, ARRAY['image/jpeg','image/png','image/webp','image/gif'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 5242880,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "gift_images_public_read" ON storage.objects;
CREATE POLICY "gift_images_public_read" ON storage.objects FOR SELECT TO anon
  USING (bucket_id = 'gift-images');

DROP POLICY IF EXISTS "gift_images_anon_insert" ON storage.objects;
CREATE POLICY "gift_images_anon_insert" ON storage.objects FOR INSERT TO anon
  WITH CHECK (bucket_id = 'gift-images');
