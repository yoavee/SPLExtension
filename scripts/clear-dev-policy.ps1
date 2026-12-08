<#
.SYNOPSIS
  Removes all SPL Extension managed-policy values for the current Windows user,
  so the extension falls back to its config.js defaults.

  -ExtensionId is the ID shown for SPL Extension in chrome://extensions.

.EXAMPLE
  .\scripts\clear-dev-policy.ps1 -ExtensionId <id>
#>
[CmdletBinding(SupportsShouldProcess)]
param(
  [Parameter(Mandatory)][ValidatePattern('^[a-p]{32}$')][string]$ExtensionId
)

$ErrorActionPreference = 'Stop'

$path = "HKCU:\Software\Policies\Google\Chrome\3rdparty\extensions\$ExtensionId"
if (-not (Test-Path $path)) {
  Write-Host "No policy values set for $ExtensionId."
  return
}

if ($PSCmdlet.ShouldProcess($path, 'Remove policy values')) {
  Remove-Item -Path $path -Recurse -Force
  Write-Host "Removed policy values for $ExtensionId."
  Write-Host 'Now open chrome://policy and click "Reload policies".'
}
