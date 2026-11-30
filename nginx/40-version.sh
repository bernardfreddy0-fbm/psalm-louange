#!/bin/sh
# Écrit /version.json au démarrage du conteneur, à partir du commit que Coolify
# injecte dans l'environnement.
#
# Pourquoi : sans marqueur, rien ne distingue de l'extérieur un nouveau build
# d'un ancien resté en place. C'est ce qui a laissé le front tourner sur le
# build du 2026-08-11 jusqu'au 19, la PR #61 n'étant jamais partie sans que rien
# ne le signale. Le workflow de vérification s'appuie sur ce fichier.
#
# `nginx:alpine` exécute automatiquement les scripts de /docker-entrypoint.d/
# avant de lancer nginx : aucun point d'entrée à surcharger.
set -e
RACINE=/usr/share/nginx/html
printf '{"commit":"%s","ts":"%s"}\n' \
  "${SOURCE_COMMIT:-inconnu}" \
  "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$RACINE/version.json"
echo "[version] /version.json → ${SOURCE_COMMIT:-inconnu}"

# Configuration lue au DÉMARRAGE, pas au build.
#
# Pourquoi : Vite remplace `import.meta.env.VITE_*` à la construction. Un DSN
# posé dans les variables d'exécution de Coolify n'aurait donc AUCUN effet — et
# pire, la condition `if (!dsn) return` devenant statiquement vraie, Rollup
# éliminait purement et simplement le SDK du bundle. Vérifié : zéro occurrence
# de « sentry » dans les fichiers produits.
#
# Ici, le DSN se change sans reconstruire, et le SDK reste toujours embarqué.
printf '{"sentryDsn":"%s","commit":"%s"}\n' \
  "${SENTRY_DSN:-}" "${SOURCE_COMMIT:-}" > "$RACINE/config.json"
echo "[config] /config.json → suivi des erreurs ${SENTRY_DSN:+actif}${SENTRY_DSN:-inactif}"
