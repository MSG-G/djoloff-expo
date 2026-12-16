#!/bin/bash
# Cree le compte administrateur : bash ~/djoloff/deploy/compte.sh votre@adresse.com
# Mot de passe perdu : ajouter --reset a la fin.
set -euo pipefail
cd "$(dirname "$0")"
sudo docker compose run --rm --no-deps \
  -v "$PWD/../scripts/equipe.mjs:/tmp/equipe.mjs:ro" \
  app node /tmp/equipe.mjs "$@"
