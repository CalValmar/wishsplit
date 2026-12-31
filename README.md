# 🎁 Le TroubaNoël 2K26 — WishSplit (PWA)

**WishSplit** est une **Progressive Web App (PWA)** mobile-first pour un cercle d'amis : une **liste commune unique** où chacun ajoute autant de cadeaux qu'il veut, dans la limite de **10,00 € par cadeau**, avec **une seule réservation active par personne**, protection anti-spoiler et complément vers **Charles** dès qu'un cadeau réservé coûte moins de 10,00 €. Événement : **25 janvier 2027**.

---

## ✨ Concept & Règles Métier

* **Accès sans friction (sans code, mot de passe ni PIN) :** Une seule liste pour le groupe, sélection du prénom parmi les 13 membres existants mémorisée en `localStorage`, et confirmation légère lors d'un changement de profil pour éviter les clics accidentels.
* **Liste commune unique & plafond de 10,00 € par cadeau :** Chaque membre publie autant de cadeaux qu'il souhaite dans un flux commun, chacun avec `0 < price <= 10.00` (aucune limite sur la somme de ses cadeaux).
* **Anti-spoiler garanti côté base :** Un bénéficiaire ne voit jamais si ses propres cadeaux sont réservés, par qui, ni si le complément a été payé (protection assurée côté SQL/RLS/RPC et dans l'UI ; les réponses `/rest/v1/` ne sont pas mises en cache par le Service Worker).
* **Une seule réservation active & Pop-up Charles :** Réservation bloquée aux doublons et à toute seconde réservation active du même membre (libérable dans « Mes Réservations ») ; après confirmation, si `price < 10.00 €`, modale allégée avec `10,00 € - price`, numéro Wero de Charles (`0664046385`) à copier et consigne d'envoi.

---

## 🛠️ Stack Technique (100 % Gratuite)

* **Frontend :** HTML5, CSS3, JavaScript statique (mobile-first).
* **PWA :** `manifest.json` (`standalone`) + `sw.js` avec chemins relatifs (`./`), cache versionné (`wishsplit-v20`) et icônes `icons/`.
* **Backend :** **Supabase** (PostgreSQL + Storage public `gift-images` + Realtime + RLS/RPC anti-spoiler, uniquement `SUPABASE_ANON_KEY` côté client).
* **Hébergement :** **GitHub Pages** (HTTPS natif).

---

## 📱 Écrans & Parcours

* **Écran 0 — Accès :** Titre « Le TroubaNoël 2K26 », compte à rebours (`J-XX`), grille des prénoms existants à toucher (`localStorage`).
* **Onglet 1 — La Liste Commune :** Filtres horizontaux, bouton « + Ajouter un cadeau (10 € max) » toujours actif, *Bottom Sheet* d'ajout/édition validant `0,01 €` à `10,00 €` par cadeau (photo par lien `https://` ou dépôt ≤ 5 Mo), grille compacte à 2 colonnes (image avec repli si absente, prix et badge texte « Réservé » / « Disponible » alignés à droite, bénéficiaire ; aucun statut sur ses propres cadeaux) ouvrant au clic une Bottom Sheet de détail avec description, « Réserver ce cadeau » / « Annuler ma réservation », « Voir le site marchand » ou « Modifier » pour ses propres cadeaux, mises à jour Realtime.
* **Modale — Cadeau réservé :** Confirmation sobre avec « Aller sur le site marchand » (si lien valide), « Retour à la liste » et « Voir le complément Charles » si `price < 10.00 €`.
* **Modale — Surprise commune avec Charles :** Complément exact, bouton « Copier le numéro de Charles » (numéro Wero copié + toast), « C'est envoyé » / « Pas encore / Fermer » ; si `topup_paid = true`, indicateur « Complément déjà envoyé à Charles », plus de « C'est envoyé », et actions « Marquer comme non envoyé » / « Fermer ».
* **Onglet 2 — Mes Réservations :** Cartes épurées (bénéficiaire, prix + menu `⋯` à droite, titre, rappel « Complément Charles » et « Voir le complément » ou badge sapin « Complément envoyé » cliquable si `topup_paid = true`) ; le `⋯` ouvre la confirmation « Libérer la réservation » (`set_gift_flags` avec `p_is_reserved = false`).
* **Hors-ligne :** bannière « Mode hors-ligne — consultation seule » et blocage des mutations tant que la connexion n'est pas revenue.

---

## 🗄️ Modèle de Données (Supabase / PostgreSQL)

* **Tables principales :** `groups` (infos événement + coordonnées de Charles), `members` (participants), `gifts` (`CHECK (price > 0 AND price <= 10.00)` par cadeau, colonne générée `topup_amount = 10.00 - price`).
* **Sécurité & atomicité :** RPC `get_group_gifts` (masquage bénéficiaire), `reserve_gift` (réservation atomique sans doublon ni seconde réservation active du même membre), `update_own_gift`, `delete_own_gift` et `set_gift_flags` (mutations `SECURITY DEFINER`, car PostgREST exige `SELECT` pour `UPDATE`/`DELETE`) ; aucun `SELECT` direct sur `gifts` pour `anon`.

---

## 🎨 Design System Mobile

* **Fond principal :** Blanc cassé `#F8FAFC`
* **Couleur primaire (Actions & CTA) :** Rouge crimson profond `#880E2D`
* **Couleur de validation / réservation :** Vert sapin profond `#0B3D2E`
* **Couleur d'accentuation (Détails festifs) :** Or doux `#D4AF37`
* **Ergonomie :** Zones tactiles minimum 44px de hauteur, navigation basse fixe à 2 onglets, tiroirs *Bottom Sheet* pour les formulaires et modales.

---

## 🚀 Installation & Déploiement

### 1. Configuration Supabase
1. Créer un projet gratuit sur [supabase.com](https://supabase.com).
2. Exécuter `supabase/schema.sql` dans le **SQL Editor** : tables, RLS/RPC anti-spoiler, GRANTs exacts, groupe `Le TroubaNoël 2K26`, bucket public `gift-images` (5 Mo) et ses 2 policies `storage.objects`. Activer ensuite le Realtime sur `gifts` et `members` dans *Database > Replication*.
3. Récupérer `SUPABASE_URL` et `SUPABASE_ANON_KEY` dans *Project Settings > API*.

### 2. Lancement en local
```bash
# Servir le dossier racine avec n'importe quel serveur statique HTTP
npx serve .
# ou avec Python :
python3 -m http.server 8080
```

### 3. Déploiement sur GitHub Pages
1. Pousser le code sur la branche `main` du dépôt.
2. Aller dans **Settings > Pages** et sélectionner la source `Deploy from a branch` (`main` / `/root`).
3. Vérifier que tous les chemins dans `index.html`, `manifest.json` et `sw.js` sont **relatifs** (`./manifest.json`, `./sw.js`, `./icons/...`) pour fonctionner sous `https://<user>.github.io/<repo>/`.
