# 🎁 Le TroubaNoël 2K26 — WishSplit (PWA)

**WishSplit** est une **Progressive Web App (PWA)** mobile-first pour un cercle d'amis : une **liste commune unique** où chacun ajoute **une seule envie** (plafonnée à **10,00 €**), avec réservation exclusive anti-spoiler et complément automatique vers **Charles** dès que le cadeau coûte moins de 10,00 €. Événement : **25 janvier 2027**.

---

## ✨ Concept & Règles Métier

* **Accès sans friction (sans code, mot de passe ni PIN) :**Une seule liste pour le groupe, sélection du prénom parmi les 13 membres existants mémorisée en `localStorage`, et confirmation légère lors d'un changement de profil pour éviter les clics accidentels.
* **Liste commune unique, 1 envie par personne & plafond strict :** Chaque membre publie **un seul** cadeau (modifiable ou supprimable) dans un flux commun, avec `0 < price <= 10.00` ; l'unicité est garantie par `UNIQUE (group_id, beneficiary_id)`.
* **Anti-spoiler garanti côté base :** Un bénéficiaire ne voit jamais si ses propres cadeaux sont réservés, par qui, ni si le complément a été payé (protection assurée côté SQL/RLS/RPC et dans l'UI ; les réponses `/rest/v1/` ne sont pas mises en cache par le Service Worker).
* **Réservation exclusive & Pop-up Charles :** Réservation bloquée aux doublons ; si `price < 10.00 €`, calcul automatique de `10,00 € - price` et ouverture de la modale de paiement vers Charles (`0664046385` via Wero + QR code généré).

---

## 🛠️ Stack Technique (100 % Gratuite)

* **Frontend :** HTML5, CSS3, JavaScript statique (mobile-first).
* **PWA :** `manifest.json` (`standalone`) + `sw.js` avec chemins relatifs (`./`), cache versionné (`wishsplit-v4`) et icônes `icons/`.
* **Backend :** **Supabase** (PostgreSQL + Storage public `gift-images` + Realtime + RLS/RPC anti-spoiler, uniquement `SUPABASE_ANON_KEY` côté client).
* **Hébergement :** **GitHub Pages** (HTTPS natif).

---

## 📱 Écrans & Parcours

* **Écran 0 — Accès :** Titre « Le TroubaNoël 2K26 », compte à rebours (`J-XX`), grille des prénoms existants à toucher (`localStorage`).
* **Onglet 1 — La Liste Commune :** Filtres horizontaux, *Bottom Sheet* d'ajout/édition (`<= 10 €`, photo par lien `https://` ou dépôt de fichier ≤ 5 Mo), bouton d'ajout désactivé dès qu'on a son cadeau, cartes *Pour moi* (statut masqué) ou *Disponible / Réservé*, mises à jour Realtime.
* **Modale — Surprise Commune avec Charles :** Affichée si `price < 10.00 €` avec le complément dû, QR code, boutons de copie et confirmation `C'est envoyé !`.
* **Onglet 2 — Mes Réservations :** Cadeaux réservés, lien boutique, case `Acheté`, suivi des compléments Charles et **Total engagé**.
* **Hors-ligne :** bannière « Mode hors-ligne — consultation seule » et blocage des mutations tant que la connexion n'est pas revenue.

---

## 🗄️ Modèle de Données (Supabase / PostgreSQL)

* **Tables principales :** `groups` (infos événement + coordonnées de Charles), `members` (participants), `gifts` (`CHECK (price > 0 AND price <= 10.00)`, `UNIQUE (group_id, beneficiary_id)` + colonne générée `topup_amount = 10.00 - price`).
* **Sécurité & atomicité :** RPC `get_group_gifts` (masquage bénéficiaire), `reserve_gift` (réservation atomique sans doublon), `update_own_gift`, `delete_own_gift` et `set_gift_flags` (mutations `SECURITY DEFINER`, car PostgREST exige `SELECT` pour `UPDATE`/`DELETE`) ; aucun `SELECT` direct sur `gifts` pour `anon`.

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
