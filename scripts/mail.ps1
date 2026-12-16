param([switch]$StartServer,[switch]$SendMail,[switch]$VerifyOnly)
$ErrorActionPreference = 'Stop'
$directory = if ($env:EXPO_DATA_DIR) { $env:EXPO_DATA_DIR } else { Join-Path $env:LOCALAPPDATA 'DjoloffExpo' }
$vault = Join-Path $directory 'gmail-windows.xml'
$sender = Join-Path $directory 'gmail-sender.txt'
if (($SendMail -or $VerifyOnly) -and !(Test-Path -LiteralPath $vault)) { throw "Configuration Gmail absente." }
$newConfig = !($StartServer -or $SendMail -or $VerifyOnly) -or !(Test-Path -LiteralPath $vault)
if ($newConfig) {
    $address = if (Test-Path -LiteralPath $sender) { (Get-Content -Raw -LiteralPath $sender).Trim() } else { (Read-Host 'Adresse Gmail').Trim() }
    if ($address -notmatch '^[^@\s<>]+@gmail\.com$') { throw 'Adresse Gmail invalide.' }
    Write-Host "Expediteur Djoloff Relax : $address"
    $secret = Read-Host "Mot de passe d'application Google (16 caracteres, saisie masquee)" -AsSecureString
    $credential = [pscredential]::new($address,$secret)
} else {
    $credential = Import-Clixml -LiteralPath $vault
}
try {
    $env:EXPO_MAIL_FROM = $credential.UserName
    $env:GMAIL_APP_PASSWORD = $credential.GetNetworkCredential().Password -replace '\s',''
    if ($env:GMAIL_APP_PASSWORD.Length -ne 16) { throw "Utilisez un mot de passe d'application de 16 caracteres." }
    if ($SendMail) {
        & node "$PSScriptRoot/verify-mail.mjs" --send
        if ($LASTEXITCODE -ne 0) { throw "Echec envoi Gmail." }
        return
    }
    & node "$PSScriptRoot/verify-mail.mjs"
    if ($LASTEXITCODE -ne 0) { throw 'Connexion Gmail impossible. Verifiez le reseau et le mot de passe avec npm run mail.' }
    if ($newConfig) {
        New-Item -ItemType Directory -Force -Path $directory | Out-Null
        $credential | Export-Clixml -LiteralPath $vault
        Write-Host 'Configuration chiffree sous Windows.'
    }
    if ($StartServer) {
        if (!$env:HOST) { $env:HOST='127.0.0.1' }
        & node .output/server/index.mjs
    }
} finally {
    Remove-Item Env:GMAIL_APP_PASSWORD,Env:EXPO_MAIL_FROM -ErrorAction SilentlyContinue
}

