#!/bin/bash
# Installe ou met a jour Djoloff Expo sur le VPS (Ubuntu ou Debian).
# Lance par envoyer.ps1 : bash deploy/installer.sh expo.exemple.com
set -euo pipefail
cd "$(dirname "$0")"

DOMAIN="${1:-}"
if ! [[ "$DOMAIN" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]]; then
  echo "Adresse web invalide : '$DOMAIN'"
  exit 1
fi

# Le certificat HTTPS ne peut etre obtenu que si l'adresse mene a ce serveur.
cible="$(getent ahostsv4 "$DOMAIN" | awk 'NR==1{print $1}' || true)"
if [ -z "$cible" ] || ! hostname -I | tr ' ' '\n' | grep -qxF "$cible"; then
  echo "L'adresse $DOMAIN mene a '${cible:-rien}', pas a ce serveur ($(hostname -I))."
  echo "Corrigez l'enregistrement DNS de type A, attendez un peu, puis relancez."
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "== Installation de Docker (depot officiel)"
  . /etc/os-release
  sudo apt-get update
  sudo apt-get install -y ca-certificates curl
  sudo install -m 0755 -d /etc/apt/keyrings
  sudo curl -fsSL "https://download.docker.com/linux/$ID/gpg" -o /etc/apt/keyrings/docker.asc
  sudo chmod a+r /etc/apt/keyrings/docker.asc
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/$ID $VERSION_CODENAME stable" |
    sudo tee /etc/apt/sources.list.d/docker.list >/dev/null
  sudo apt-get update
  sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
fi

# Les reglages secrets restent sur le serveur, dans deploy/.env.
umask 077
touch .env
if grep -q '^DOMAIN=' .env; then
  sed -i "s/^DOMAIN=.*/DOMAIN=$DOMAIN/" .env
else
  echo "DOMAIN=$DOMAIN" >>.env
fi

echo "== Construction (plusieurs minutes la premiere fois)"
sudo docker compose build
sudo docker compose run --rm --no-deps caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo docker compose up -d
# Le Caddyfile est monte : un simple "up" ne relit pas ses modifications.
sudo docker compose restart caddy

echo "== Verification de https://$DOMAIN"
for _ in $(seq 1 30); do
  if curl -fsS -o /dev/null --max-time 10 "https://$DOMAIN/" 2>/dev/null; then
    echo "OK : https://$DOMAIN est en ligne."
    exit 0
  fi
  sleep 4
done
echo "Le site ne repond pas encore. Derniers messages :"
sudo docker compose ps
sudo docker compose logs --tail 40
exit 1
