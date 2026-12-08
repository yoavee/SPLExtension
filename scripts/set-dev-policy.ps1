<#
.SYNOPSIS
  Sets SPL Extension managed-policy values for the current Windows user, for local testing.

.DESCRIPTION
  Writes values under HKCU\Software\Policies\Google\Chrome\3rdparty\extensions\<id>\policy.
  Only the parameters you pass are written; the rest keep their config.js defaults.
  Afterwards open chrome://policy, click "Reload policies", and reopen the extension popup:
  it should say "Config: managed (N)".

  -ExtensionId is the ID shown for SPL Extension in chrome://extensions. An unpacked
  extension's ID depends on the folder it was loaded from, so check it there.

.EXAMPLE
  .\scripts\set-dev-policy.ps1 -ExtensionId <id> -TargetSelector '#target-textarea'

.EXAMPLE
  .\scripts\set-dev-policy.ps1 -ExtensionId <id> -InjectMode append -RequestTimeoutMs 3000
#>
[CmdletBinding(SupportsShouldProcess)]
param(
  [Parameter(Mandatory)][ValidatePattern('^[a-p]{32}$')][string]$ExtensionId,
  [string]$DestinationUrl,
  [string]$TargetSiteUrlPattern,
  [string]$TargetSelector,
  [string]$ResponseValuePath,
  [ValidateSet('replace', 'append')][string]$InjectMode,
  [ValidateRange(1, [int]::MaxValue)][int]$RequestTimeoutMs,
  [ValidateRange(0, [int]::MaxValue)][int]$FieldWaitTimeoutMs,
  [ValidateSet('none')][string]$AuthType
)

$ErrorActionPreference = 'Stop'

$stringKeys = 'DestinationUrl', 'TargetSiteUrlPattern', 'TargetSelector', 'ResponseValuePath', 'InjectMode', 'AuthType'
$integerKeys = 'RequestTimeoutMs', 'FieldWaitTimeoutMs'

$toSet = $PSBoundParameters.Keys | Where-Object { $_ -in ($stringKeys + $integerKeys) }
if (-not $toSet) {
  Write-Warning 'No values given. Pass at least one, e.g. -TargetSelector "#target-textarea". See Get-Help .\scripts\set-dev-policy.ps1'
  return
}

$path = "HKCU:\Software\Policies\Google\Chrome\3rdparty\extensions\$ExtensionId\policy"
if (-not (Test-Path $path)) {
  New-Item -Path $path -Force | Out-Null
}

foreach ($param in $toSet) {
  # Policy keys are camelCase, matching config.js and schema.json.
  $name = $param.Substring(0, 1).ToLowerInvariant() + $param.Substring(1)
  $value = $PSBoundParameters[$param]
  $type = if ($param -in $integerKeys) { 'DWord' } else { 'String' }
  if ($PSCmdlet.ShouldProcess("$path\$name", "Set to '$value' ($type)")) {
    New-ItemProperty -Path $path -Name $name -Value $value -PropertyType $type -Force | Out-Null
    Write-Host "Set $name = $value"
  }
}

Write-Host ''
Write-Host 'Now open chrome://policy and click "Reload policies".'
