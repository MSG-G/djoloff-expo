# Envoie le projet sur le VPS puis lance l'installation ou la mise a jour.
# ssh demande le mot de passe du serveur ; il n'est enregistre nulle part.
param(
  [Parameter(Mandatory)][ValidatePattern('^[a-z][a-z0-9_-]*@[A-Za-z0-9.-]+$')][string]$Serveur,
  [Parameter(Mandatory)][ValidatePattern('^[a-z0-9-]+(\.[a-z0-9-]+)+$')][string]$Domaine
)
$ErrorActionPreference = 'Stop'
$projet = Split-Path $PSScriptRoot -Parent
# Archive sur D: quand il existe, car C: manque de place.
$dossier = if (Test-Path 'D:\') { 'D:\' } else { $env:TEMP }
$archive = Join-Path $dossier 'djoloff-expo-envoi.tgz'

tar.exe -czf $archive --exclude '.env*' --exclude '*.sqlite*' -C $projet Dockerfile .dockerignore package.json bun.lock bunfig.toml tsconfig.json vite.config.ts public src scripts/equipe.mjs deploy
if ($LASTEXITCODE) { throw "L'archive n'a pas pu etre creee." }

try {
  scp.exe $archive "${Serveur}:djoloff-envoi.tgz"
  if ($LASTEXITCODE) { throw "L'envoi a echoue : verifiez l'adresse IP et le mot de passe." }
  # Les donnees (volume Docker) et deploy/.env ne sont pas touches.
  $commande = "mkdir -p djoloff && cd djoloff && rm -rf src public && tar -xzf ../djoloff-envoi.tgz && rm ../djoloff-envoi.tgz && bash deploy/installer.sh $Domaine"
  ssh.exe -t $Serveur $commande
  if ($LASTEXITCODE) { throw "L'installation n'est pas terminee : lisez le message ci-dessus." }
} finally {
  Remove-Item -LiteralPath $archive -Force -Confirm:$false
}
