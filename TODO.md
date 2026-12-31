# 📋 TODO — Plan de Développement Le TroubaNoël 2K26 (WishSplit V1)

## Phase 1 : Base de Données & Sécurité Anti-Spoiler (Supabase)
- [x] **1.1 Initialisation SQL (`supabase/schema.sql`)**
  - [x] Créer la table `groups` avec les colonnes de paiement de Charles (`surprise_organizer_name`, `surprise_qr_url`, `surprise_revolut`, `surprise_wero`, `surprise_phone`, `surprise_iban`).
  - [x] Créer la table `members` liée à `groups(id)` (`ON DELETE CASCADE`).
  - [x] Créer la table `gifts` avec la contrainte stricte `CHECK (price > 0 AND price <= 10.00)` par cadeau et la colonne générée `topup_amount GENERATED ALWAYS AS (10.00 - price) STORED` (ajouts illimités, aucune limite sur la somme par bénéficiaire).
  - [x] Ajouter les colonnes de suivi `is_purchased` (boolean, défaut `false`) et `image_url` (text, optionnel).
- [x] **1.2 Sécurité Anti-Spoiler & RLS (avec GRANTs anon)**
  - [x] Activer Row Level Security (RLS) sur `groups`, `members` et `gifts`.
  - [x] Créer la fonction RPC `get_group_gifts(p_group_id uuid, p_viewer_id uuid)` qui retourne `NULL` / `false` pour `is_reserved`, `reserved_by_id`, `is_purchased` et `topup_paid` lorsque `beneficiary_id = p_viewer_id`.
  - [x] Créer la fonction atomique RPC `reserve_gift(p_gift_id uuid, p_member_id uuid)` pour éviter les réservations simultanées (race condition), interdire de réserver son propre cadeau et limiter à **une seule réservation active** par membre dans le groupe (`MEMBER_ALREADY_HAS_RESERVATION`).
  - [x] Créer les RPC `SECURITY DEFINER` `update_own_gift`, `delete_own_gift` et `set_gift_flags` pour permettre les modifications sans jamais accorder `SELECT` direct sur `gifts` à `anon`.
- [x] **1.3 Données de production (en base live)**
  - [x] Groupe unique renommé `Le TroubaNoël 2K26`, `event_date = '2027-01-24'`, complément Charles en **Wero uniquement** (`0664046385` ; Revolut, téléphone séparé, IBAN et QR externe à `null`).
  - [x] 14 membres insérés (Paul, Lila, Juliette, Pacome, Pauline, Maxence, Jenny, Tony, Charles, Mila, Léa, Alma, Zoé, Théo) et ligne `__test_wishsplit` supprimée. Aucun cadeau de démo en production : la liste part vide.
  - [x] GRANTs `UPDATE ON groups` et `DELETE ON members` pour `service_role` ajoutés à `supabase/schema.sql`.
- [x] **1.4 Policies Storage** : bucket public `gift-images` (5 Mo, JPEG/PNG/WebP/GIF) + 2 policies `storage.objects` (`gift_images_public_read` en `SELECT`, `gift_images_anon_insert` en `INSERT` pour `anon`) en production.

---

## Phase 2 : Architecture Frontend & Design System Mobile
- [x] **2.1 Structure des fichiers** (`index.html`, `css/styles.css`, `js/app.js`, `js/supabase.js`, `js/ui.js`, `tests/smoke.mjs`).
- [x] **2.2 Design System & Composants UI**
  - [x] Configurer les variables couleurs (`#F8FAFC` fond, `#880E2D` primaire crimson, `#0B3D2E` validation sapin, `#D4AF37` accent or).
  - [x] Garantir une hauteur minimale de `44px` sur tous les boutons et zones cliquables.
  - [x] Créer le composant réutilisable **Bottom Sheet** (tiroir mobile glissant depuis le bas avec overlay sombre et fermeture tactile).
  - [x] Créer un système de **Toasts** (notifications discrètes pour confirmation d'ajout, réservation ou copie dans le presse-papiers).

---

## Phase 3 : Écrans & Fonctionnalités Core
- [x] **3.1 Écran 0 — Accès & Identification sans friction**
  - [x] Charger automatiquement le groupe unique (aucun code, aucun `?code=`, aucune création de membre côté client).
  - [x] Afficher le titre du groupe (`Le TroubaNoël 2K26`) et le compte à rebours dynamique (`J-XX` calculé depuis `event_date`).
  - [x] Afficher la grille des prénoms existants avec avatar coloré + mémorisation du `member_id` sélectionné dans `localStorage`.
  - [x] Ajouter un bouton discret `[Changer de profil]` en en-tête avec modale de confirmation anti-spoiler avant bascule.
- [x] **3.2 Onglet 1 — La Liste Commune**
  - [x] Barre de filtres horizontale scrollable : `[Tous]`, `[Mes envies]`, puis chaque membre du groupe.
  - [x] Bouton CTA principal « + Ajouter un cadeau (10 € max) » toujours actif, ouvrant une Bottom Sheet validant uniquement `0,01 <= price <= 10.00` par cadeau :
    - [x] Champs : Titre (requis), Prix en € (requis, validation stricte `0.01 <= price <= 10.00`), Lien marchand (optionnel), Description/taille/couleur (optionnel), Photo **soit** par lien `https://` **soit** par dépôt de fichier (JPEG/PNG/WebP/GIF ≤ 5 Mo) vers le bucket public `gift-images`.
  - [x] Grille compacte mobile à 2 colonnes : image (repli initiale du titre si absente), prix et badge texte « Réservé » / « Disponible » alignés à droite sur la même ligne, bénéficiaire (`Pour moi` / `Pour [Prénom]`) ; aucune info de réservation sur ses propres cadeaux, sans description ni bouton d'action sur la carte.
  - [x] Au clic sur une carte, Bottom Sheet de détail : infos complètes, « Voir le site marchand » (si URL `http(s)` valide), « Réserver ce cadeau » / « Annuler ma réservation » (si disponible ou réservé par soi-même), ou « Modifier » ouvrant l'édition/suppression pour « Pour moi » ; blocage d'une 2ᵉ réservation active avec message invitant à libérer dans « Mes Réservations ».
  - [x] Souscription **Supabase Realtime** (`gifts` + `members`) : les événements `gifts` sont filtrés par RLS sans policy `SELECT` directe, donc le re-fetch RPC est déclenché par les mutations locales, les événements `members` et le retour d'onglet (`visibilitychange`).
- [x] **3.3 Écran 1 bis — Confirmation de réservation & Pop-up « Surprise commune avec Charles »**
  - [x] Modale sobre de confirmation après réservation : « Aller sur le site marchand » (si lien `http(s)` valide, `target="_blank" rel="noopener noreferrer"`), « Retour à la liste » et « Voir le complément Charles » si `price < 10.00`.
  - [x] Modale Charles allégée : phrase courte sur la surprise commune (avec **Charles** et **Wero** en gras), montant exact (`10,00 € - price`), bouton « Copier le numéro de Charles » (copie du numéro Wero + toast).
  - [x] Boutons « C'est envoyé » (`topup_paid = true` en base) et « Pas encore / Fermer » (laisse `topup_paid = false`) ; si `topup_paid = true` : indicateur « Complément déjà envoyé à Charles », bouton « C'est envoyé » masqué, actions « Marquer comme non envoyé » (`topup_paid = false`) et « Fermer ».
- [x] **3.4 Onglet 2 — Mes Réservations**
  - [x] Filtrer les cadeaux où `UI.canShowReservation` et `reserved_by_id === currentUser.id`.
  - [x] Carte épurée : bénéficiaire, prix + menu `⋯` (44×44px) à droite sur la première ligne, titre du cadeau.
  - [x] Si `topup_amount > 0` et `price < 10.00` : rappel « Complément Charles : X € » + bouton « Voir le complément » (ou badge sapin cliquable « Complément envoyé » si `topup_paid = true`) réouvrant la pop-up.
  - [x] Le `⋯` ouvre la confirmation « Libérer la réservation » (`set_gift_flags` avec `p_is_reserved = false`) pour pouvoir réserver un autre cadeau.

---

## Phase 4 : Configuration PWA & Mode Hors-Ligne
- [x] **4.1 Manifeste (`manifest.json`)**
  - [x] Configurer `name: "Le TroubaNoël 2K26 — WishSplit"`, `short_name: "TroubaNoël"`, `start_url: "./index.html"`, `scope: "./"`, `display: "standalone"`, `background_color: "#F8FAFC"`, `theme_color: "#880E2D"`.
  - [x] Générer et référencer les icônes `icon-192.png`, `icon-512.png` et `apple-touch-icon.png` (180x180).
  - [x] Ajouter les balises `<meta name="apple-mobile-web-app-capable" content="yes">` et `<meta name="apple-mobile-web-app-status-bar-style" content="default">` dans `index.html`.
- [x] **4.2 Service Worker (`sw.js`)**
  - [x] Mettre en cache l'App Shell (`./`, `./index.html`, `./css/styles.css`, `./js/...`, `./manifest.json`, icônes, CDN) avec un nom de cache versionné (`wishsplit-v23`).
  - [x] Stratégie *Network-First with Cache Fallback* pour les ressources statiques et les images publiques `gift-images`. Les réponses `/rest/v1/` (dont `get_group_gifts`) ne sont **jamais** mises en cache : anticiper un changement de profil sur le même appareil exposerait les réservations (invariant anti-spoiler).
  - [x] Afficher la bannière « Mode hors-ligne — consultation seule » si `navigator.onLine === false` et bloquer les mutations tant que la connexion n'est pas revenue.

---

## Phase 5 : Recette Mobile & Déploiement GitHub Pages
- [ ] **5.1 Tests de recette (Check-list Paul & Lila)**
  - [ ] **Test Anti-Spoiler :** Vérifier via l'interface ET via l'onglet Réseau (DevTools) qu'un bénéficiaire ne reçoit aucune donnée de réservation sur ses propres cadeaux.
  - [ ] **Test Plafond 10 € par cadeau :** Tenter `0 €`, `-5 €`, `10,01 €`, `15 €` (bloqués), puis ajouter `2,00 € + 6,00 € + 5,00 €` sur le même profil (les 3 ajouts doivent réussir, aucun plafond sur la somme).
  - [ ] **Test Confirmation & Pop-up Charles :** Réserver un cadeau à `10,00 €` (confirmation seule, pas de modale Charles), libérer la réservation, puis réserver un cadeau à `6,50 €` (bouton « Voir le complément Charles » affichant exactement `3,50 €` et copie Wero fonctionnelle) ; vérifier qu'un second essai de réservation est bloqué.
  - [ ] **Test Concurrence :** Ouvrir deux navigateurs et réserver le même cadeau simultanément (un seul doit réussir).
  - [ ] **Test Photo :** Ajouter un cadeau avec dépôt d'image après création des policies `storage.objects`.
  - [ ] **Test Installation Mobile :** Tester l'ajout sur écran d'accueil sur Safari iOS et Chrome Android.
- [ ] **5.2 Mise en production**
  - [ ] Déployer sur GitHub Pages, vérifier l'absence d'erreurs 404 liées au sous-chemin du dépôt et partager le lien de l'application au groupe.

---

## Vérifications automatisées
- `node --check js/app.js js/supabase.js js/ui.js` et `node tests/smoke.mjs` : OK.
- Base live (clé anon) : `groups` = `Le TroubaNoël 2K26` / `2027-01-24`, 14 membres (dont Théo), `GET /rest/v1/gifts` refusé, RPC `get_group_gifts` OK, bucket `gift-images` présent.
