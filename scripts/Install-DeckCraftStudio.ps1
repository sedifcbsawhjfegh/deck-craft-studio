param(
  [string]$Profile = '',
  [switch]$Build
)

$ErrorActionPreference = 'Stop'
$PackageDir = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))

# DSH Desktop profiles are managed exclusively by the Electron app. The
# supported installation path there is Plugins -> Add plugin. The CLI route is
# kept only for profiles the external dsh CLI is allowed to manage.
if ([string]::IsNullOrWhiteSpace($Profile)) {
  $Profile = [string]$env:DSH_PROFILE
}
if ([string]::IsNullOrWhiteSpace($Profile) -or $Profile -eq 'desktop') {
  Write-Host 'DeckCraft Studio 本地包：' $PackageDir
  Write-Host 'DSH Desktop 的 desktop profile 由 Electron 应用独占，外部 dsh CLI 不能安装。'
  Write-Host '请打开 DSH -> Plugins -> Add plugin，选择上面的目录。'
  Write-Host '该插件已在本次会话通过宿主 plugin_manager 安装；重开页面后在 Plugins 中确认 deck-craft-studio。'
  exit 2
}
if (-not (Test-Path -LiteralPath (Join-Path $PackageDir 'package.json'))) {
  throw "不是有效的 DeckCraft Studio 包目录：$PackageDir"
}

if ($Build) {
  Push-Location $PackageDir
  try {
    npm ci --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw "npm ci 失败（$LASTEXITCODE）" }
    npm run build
    if ($LASTEXITCODE -ne 0) { throw "npm run build 失败（$LASTEXITCODE）" }
  } finally {
    Pop-Location
  }
}

foreach ($artifact in @('lib\index.js', 'lib\client.js', 'plugin\index.mjs', 'cordis.patch.yml')) {
  if (-not (Test-Path -LiteralPath (Join-Path $PackageDir $artifact))) {
    throw "缺少已构建产物 $artifact；请先运行 npm run build，或使用 -Build"
  }
}

$dsh = Get-Command dsh -ErrorAction Stop
& $dsh.Source plugin --profile $Profile add $PackageDir
if ($LASTEXITCODE -ne 0) { throw "DSH 插件安装失败（$LASTEXITCODE）" }
Write-Host "DeckCraft Studio 已提交安装到 profile '$Profile'。请重开页面，在新会话 invoke deck-craft-studio 技能后确认 18 个工具进场与「DeckCraft 工作台」页签。"
Write-Host "若 profile 里还装着同名的独立 deck-craft 技能，两者的触发描述重叠，建议停用旧的那个，避免模型加载到旧指引。"
