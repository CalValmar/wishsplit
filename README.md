# Le TroubaNoël 2K26 — WishSplit (PWA)

Liste commune de souhaits pour un cercle d'amis, **vibe-codée** et hébergée gratuitement. Chacun ajoute autant de cadeaux qu'il veut (**0,01 € à 10,00 € par cadeau**), **une seule réservation active par personne**, anti-spoiler absolu, et complément vers **Charles** (Wero `0664046385`) dès qu'un cadeau réservé coûte moins de 10,00 €. Événement : **25 janvier 2027**.

## Règles & écrans

- **Accès :** clic sur son prénom parmi les 13 membres (aucun code ni mot de passe), mémorisé en `localStorage` ; changement de profil confirmé.
- **La Liste Commune :** grille compacte à 2 colonnes, filtres, ajout/édition/suppression en *Bottom Sheet* (photo par lien `https://` ou dépôt JPEG/PNG/WebP/GIF ≤ 5 Mo), détail au clic avec « Voir le site marchand » / « Réserver » ou « Modifier » pour ses propres cadeaux.
- **Réservation :** atomique via RPC, une seule active par membre ; après confirmation, modale Charles avec `10,00 € - price` et copie du numéro Wero.
- **Mes Réservations :** rappel du complément et libération de la réservation via `⋯`.
- **Hors-ligne :** consultation seule, mutations bloquées.

## Technique

HTML/CSS/JS statique, Tailwind CDN, **Supabase** (PostgreSQL + RLS/RPC + Storage public `gift-images` + Realtime, seule `SUPABASE_ANON_KEY` côté client), **GitHub Pages**, PWA (`manifest.json`, `sw.js` cache `wishsplit-v20`, chemins relatifs `./`).

Anti-spoiler garanti côté base : aucun `SELECT` direct sur `gifts` pour `anon`, `get_group_gifts` masque les 4 champs de réservation du bénéficiaire, et `/rest/v1/` n'est jamais mis en cache par le Service Worker.

Design : `#F8FAFC` fond, `#880E2D` primaire, `#0B3D2E` validation, `#D4AF37` accent ; cibles tactiles ≥ 44px.

## Démarrer

1. Exécuter `supabase/schema.sql` dans le SQL Editor (tables, RLS/RPC, GRANTs, groupe, bucket et policies), puis activer le Realtime sur `gifts` et `members`.
2. Renseigner `SUPABASE_URL` et `SUPABASE_ANON_KEY` dans `js/supabase.js`.
3. Servir en local : `npx serve .` ou `python3 -m http.server 8080`.
4. Déployer : pousser `main`, puis **Settings > Pages > Deploy from a branch** (`main` / `/root`).

## Contributeurs

Projet **vibe-codé** par **Paul (CalValmar)**. Recette mobile : Paul & Lila. Surprise commune : **Charles**. Participants : Paul, Lila, Juliette, Pacome, Pauline, Maxence, Jenny, Tony, Charles, Mila, Léa, Alma, Zoé.
