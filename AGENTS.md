# 🤖 AGENTS.md — Règles & Conventions pour Agents IA (OpenCode)

Ce fichier définit le contexte technique, les invariants métier et les conventions de code que tout agent de développement doit respecter sur le dépôt **WishSplit**.

---

## 1. Contexte Projet & Architecture
* **Nom :** WishSplit
* **Nature :** Progressive Web App (PWA) mobile-first statique hébergée sur **GitHub Pages**, connectée à **Supabase** (PostgreSQL + Realtime).
* **Objectif :** Gestion d'une liste commune unique de souhaits plafonnés à **10,00 €** par cadeau, avec réservation exclusive et reversement automatique de la différence (`10,00 € - price`) à l'organisateur de la surprise commune (**Charles**).
* **Contrainte d'hébergement :** Aucun backend Node/Python personnalisé. Tout passe par des fichiers statiques (`HTML/CSS/JS`) et le client officiel `@supabase/supabase-js` (v2).

---

## 2. Invariants Métier Critiques (NE JAMAIS VIOLER)
1. **Règle Anti-Spoiler Absolue :**
   * Un utilisateur connecté (`currentUser.id`) ne doit **jamais** voir les champs `is_reserved`, `reserved_by_id`, `is_purchased` ou `topup_paid` pour les lignes `gifts` où `beneficiary_id === currentUser.id`.
   * Cette protection doit exister **à la fois** dans les requêtes/vues/RPC Supabase (pour empêcher toute fuite dans l'onglet Network du navigateur) **et** dans le rendu UI (`UI.canShowReservation` comme source unique, aucun « Disponible » ni bouton « Réserver » sur ses propres cadeaux, blocage JS dans `reserveGift` en plus de `CANNOT_RESERVE_OWN_GIFT`).
2. **Plafond Strict à 10,00 € par Cadeau (ajouts illimités) :**
   * Aucun cadeau ne peut avoir `price <= 0` ou `price > 10.00` (`CHECK (price > 0 AND price <= 10.00)` + validation formulaire). Aucune limite sur la somme des cadeaux d'un même bénéficiaire.
3. **Complément Surprise Charles :**
   * Tout cadeau réservé dont `price < 10.00` génère un complément `10.00 - price`. Après la modale de confirmation de réservation, une modale allégée propose le montant exact, le numéro Wero de Charles (`surprise_wero`, bouton copier) et la consigne d'envoi ; « C'est envoyé » met `topup_paid = true`, « Pas encore / Fermer » le laisse à `false`.
4. **Accès Sans Code, Mot de Passe ni PIN :**
   * Une seule liste pour le cercle d'amis (« Le TroubaNoël 2K26 ») : ni code d'invitation, ni création de membre côté client. L'identification se fait uniquement par clic sur un prénom existant + persistance dans `localStorage` (`wishsplit_member_id`).
5. **Une Seule Réservation Active par Personne :**
   * Dans le groupe, un membre ne peut détenir qu'une seule ligne `gifts` avec `is_reserved = true AND reserved_by_id = p_member_id`. Bloquer côté UI et dans la RPC `reserve_gift` (verrouillage de la ligne `members` + `MEMBER_ALREADY_HAS_RESERVATION`, alias de tables obligatoires pour éviter `42702`), en invitant à libérer la réservation actuelle dans « Mes Réservations ».

---

## 3. Conventions Techniques & PWA (GitHub Pages)
* **Photos :** lien `http(s)` ou dépôt d'image (JPEG/PNG/WebP/GIF ≤ 5 Mo) vers le bucket public `gift-images` (Supabase Storage) ; seule l'URL publique est enregistrée dans `gifts.image_url`.
* **Chemins Relatifs Obligatoires :**
  * L'application étant déployée sur GitHub Pages (`https://<user>.github.io/<repo>/`), **ne jamais utiliser de chemins absolus commençant par `/`** (ex. `/manifest.json` ou `/sw.js` casseront en production). Toujours écrire `./manifest.json`, `./sw.js`, `./icons/icon-192.png`.
* **Service Worker (`sw.js`) :**
  * À chaque modification des fichiers statiques ou de la structure de cache, incrémenter impérativement la constante `CACHE_NAME` (ex. `wishsplit-v1` → `wishsplit-v2`).
  * Ne jamais mettre en cache les requêtes `POST`, `PATCH`, `DELETE` ou `RPC` vers Supabase, ni aucune réponse `/rest/v1/` (dépend du profil → risque anti-spoiler).
* **UX Mobile-First :**
  * Toute cible interactive (`<button>`, `<a>`, `<input>`, filtres) doit avoir une zone tactile minimale de `44px × 44px` (`min-h-[44px]`).
  * Privilégier les **Bottom Sheets** pour les créations/éditions et les **Toasts** pour les retours d'action (copie du numéro Wero, confirmation de réservation). UI sobre, sans émojis décoratifs.
  * Respecter la palette : fond `#F8FAFC`, primaire `#880E2D`, validation `#0B3D2E`, accent `#D4AF37`.

---

## 4. Bonnes Pratiques de Code & Sécurité
* **Clés API :** Seule la clé publique `SUPABASE_ANON_KEY` est autorisée côté client. Ne jamais exposer la `SERVICE_ROLE_KEY`.
* **Protection XSS :** Échapper systématiquement les saisies utilisateurs (`display_name`, `title`, `description`) avant toute injection dans le DOM (`textContent` plutôt que `innerHTML` sur les données non fiables).
* **Validation des URLs :** Vérifier que `product_url` commence bien par `http://` ou `https://` avant de rendre un lien cliquable (`rel="noopener noreferrer" target="_blank"`).
* **Atomicité des Réservations :** Ne pas faire un simple `UPDATE` non protégé côté client ; conditionner la mise à jour à `.eq('is_reserved', false)` (ou passer par une fonction RPC `reserve_gift`) et gérer proprement le cas où un autre participant vient de réserver le cadeau 1 seconde plus tôt.