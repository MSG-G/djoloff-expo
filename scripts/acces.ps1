$ErrorActionPreference = 'Stop'
$directory = if ($env:EXPO_DATA_DIR) { $env:EXPO_DATA_DIR } else { Join-Path $env:LOCALAPPDATA 'DjoloffExpo' }
$vault = Join-Path $directory 'acces-windows.xml'
if ($args[0] -eq 'init') {
    if ((Test-Path $vault) -or (Test-Path (Join-Path $directory 'team.json'))) { throw 'Compte existant.' }
    $login = 'equipe@djoloff.local'
    $result = & node "$PSScriptRoot/equipe.mjs" $login
    if ($LASTEXITCODE -ne 0) { throw 'Creation impossible.' }
    $secret = ConvertTo-SecureString -String $result[-1] -AsPlainText -Force
    [pscredential]::new($login,$secret) | Export-Clixml -LiteralPath $vault -NoClobber
    exit
}
$account = Import-Clixml -LiteralPath $vault
Write-Host $account.UserName
Write-Host $account.GetNetworkCredential().Password
