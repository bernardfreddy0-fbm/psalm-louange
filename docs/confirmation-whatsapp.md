# Confirmation de présence : notification, WhatsApp, lien personnel

> Statut : **approche validée le 2026-12-01**. Rien n'est codé.
> Contraintes : **aucun coût**, uniquement des moyens officiels, équipe
> intergénérationnelle.

## Besoin

Chaque membre affecté à un service reçoit, individuellement, une demande avec
deux choix : « Je serai là » / « Je ne peux pas ». Sa réponse met à jour sa
confirmation dans Psalm (`SundayPerson.confirmed` : `'1'` confirmé, `'0'`
refusé, vide = sans réponse), si possible sans saisie du responsable. Ces
valeurs alimentent les indicateurs « refus » et « sans réponse » du tableau de
bord (`docs/tableau-de-bord.md`).

## Décision

Plusieurs canaux pour **demander**, un seul endroit pour **suivre** : le
tableau de bord. Tous les canaux mènent au même **lien personnel**.

| Profil du membre | Canal | Réponse |
|---|---|---|
| Appli (PWA) installée, notifications acceptées | Notification push automatique à J‑N | Bouton dans la notification (Android, ordinateur) ou page du lien (iPhone). Automatique. |
| Pas d'appli, utilise WhatsApp | Bouton « Demander sur WhatsApp » : message prérempli, le responsable appuie sur Envoyer | Clic sur le lien (automatique) ou « OUI » / « NON » en réponse, reporté d'un appui par le responsable |
| Aucun des deux | Appel ou de vive voix | Saisie par le responsable, comme aujourd'hui |

Dans le profil membre : « Être prévenu par » **Notification** / **WhatsApp**.
Le planning propose le bouton WhatsApp à ceux qui ont choisi WhatsApp ou qui
n'ont pas d'abonnement push.

### Options écartées

- **API WhatsApp officielle** (Meta, Twilio…) : chaque message envoyé à
  l'initiative de l'organisation est payant (~2 à 3 centimes, grille à
  revérifier).
- **Envoi WhatsApp non officiel** (Baileys, whatsapp-web.js, WAHA…) : contraire
  aux conditions de WhatsApp, risque de bannissement du numéro.
- **Telegram** : gratuit et automatique, mais impose une appli de plus.
- **E-mail** : à ajouter seulement si un besoin apparaît.

## Ordre de développement

1. **Lien personnel + page de confirmation** (socle de tous les canaux).
2. **Notification push automatique** à J‑N, avec boutons d'action.
3. **Bouton WhatsApp** (`wa.me`) et préférence de canal dans le profil.

## Partage des rôles

### API (dépôt séparé)

1. **Jeton** par `SundayPerson` : aléatoire (≥ 128 bits), stocké haché,
   expire après la date du service. `POST /planning/sunday/{id}/confirm-link`
   (responsable) renvoie l'URL.
2. **Public** : `GET /confirm/{jeton}` renvoie seulement prénom, date et
   service ; `POST /confirm/{jeton}` avec `confirmed` `'1'`/`'0'` applique la
   même logique que `PUT /planning/sunday/{id}/confirm` (fonction interne
   partagée). Idempotent, limité en débit. Jamais de changement d'état sur
   `GET` (les aperçus de lien WhatsApp ouvrent l'URL).
3. **Envoi push** à J‑N aux affectations sans réponse ayant un abonnement,
   via `psalm-push` (vérifier qu'il est déployé en production). Charge utile :
   titre, texte, URL du lien, jeton. Enregistrer la date d'envoi (donnée
   absente aujourd'hui, utile aux relances).
4. **Préférence de canal** du membre (`notification` / `whatsapp`).

### Front (`src/`)

1. **Page publique** `/confirmer/:jeton` (hors authentification, skill
   `nouvel-ecran`) : un écran, deux très gros boutons, texte en grand, aucun
   compte.
2. **`public/sw.js`** : actions « Je serai là » / « Je ne peux pas » sur la
   notification ; un clic sur une action appelle `POST /confirm/{jeton}`, un
   clic sur la notification ouvre la page (comportement actuel de
   `notificationclick`).
3. **Planning** : par membre, « Demander sur WhatsApp » (lien
   `https://wa.me/<numéro>?text=…`, construit dans le navigateur) et
   « Copier le lien ».
4. **Profil membre** : préférence de canal ; le numéro `phone` existe déjà.
5. **Réglages** (`ConfigNotifications.tsx`) : envoi automatique activé, délai
   J‑N.
6. Logique pure (texte du message, lien `wa.me`, format du numéro) dans
   `src/lib/`, testée avec Vitest. Aucune nouvelle variable `VITE_*`.

Texte du message WhatsApp :

```
Bonjour {prénom}, tu es prévu·e au service du {date} ({rôle}).
Touche ce lien pour répondre : {lien}
ou réponds simplement OUI ou NON à ce message.
```

## RGPD

- Aucun nouveau sous-traitant : Psalm n'envoie rien à Meta. Le message
  WhatsApp part du téléphone du responsable.
- Le numéro sert seulement à construire le lien `wa.me` dans le navigateur du
  responsable.
- Le lien ne révèle que prénom, date et service, et expire après le service.
- Données de test fictives uniquement.

## Limites connues

- iPhone : notifications seulement si l'appli est installée sur l'écran
  d'accueil (iOS 16.4+), sans boutons d'action.
- Une réponse « OUI » écrite dans WhatsApp ne met pas Psalm à jour seule :
  le responsable la reporte.
- Une notification ignorée disparaît : prévoir une relance (v2).
