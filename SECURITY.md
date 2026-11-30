# Politique de sécurité

Psalm gère des données personnelles de bénévoles d'église. La sécurité est une priorité.

## Signaler une vulnérabilité

**N'ouvre pas d'issue publique.** Utilise le signalement privé de GitHub :
onglet **Security** du dépôt → **Report a vulnerability**.

Indique si possible :
- la nature de la faille et son impact ;
- les étapes pour la reproduire ;
- la version ou le commit concerné.

Tu recevras une première réponse sous 7 jours. Une fois la faille corrigée, nous
publierons un avis de sécurité et, si tu le souhaites, nous te créditerons.

## Versions prises en charge

Seule la dernière version de la branche `main` reçoit des correctifs de sécurité.

## Principes appliqués

- Session dans des cookies `httpOnly` : aucun jeton lisible en JavaScript, rien dans
  `localStorage`.
- Validation des entrées côté serveur.
- En-têtes de sécurité stricts (CSP, `X-Frame-Options`, `nosniff`…), voir
  `nginx/security-headers.conf`.
- Aucune clé d'API dans le bundle public : la CI le vérifie à chaque build.
