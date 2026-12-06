param(
  [Parameter(Mandatory=$true)][string]$PptxPath,
  [string]$OutPath,
  [int]$DefaultSlideDuration=5,
  [int]$VertResolution=720,
  [int]$FramesPerSecond=30,
  [int]$Quality=85,
  [int]$TimeoutSeconds=300,
  [switch]$Force
)
$ErrorActionPreference='Stop'
$pptx=[System.IO.Path]::GetFullPath($PptxPath)
if(-not [System.IO.File]::Exists($pptx)){throw "PPTX 不存在：$pptx"}
if(-not $OutPath){$OutPath=[System.IO.Path]::ChangeExtension($pptx,$null)+'-放映.mp4'}
$out=[System.IO.Path]::GetFullPath($OutPath)
if((Test-Path -LiteralPath $out) -and -not $Force){throw "输出已存在；如需覆盖请显式使用 -Force：$out"}
if($Force -and (Test-Path -LiteralPath $out)){
  $resolved=(Get-Item -LiteralPath $out).FullName
  if($resolved -ne $out){throw "输出路径校验失败：$resolved"}
  Remove-Item -LiteralPath $resolved -Force
}
$parent=[System.IO.Path]::GetDirectoryName($out)
if(-not (Test-Path -LiteralPath $parent)){New-Item -ItemType Directory -Path $parent -Force | Out-Null}
$app=$null;$deck=$null
try {
  $app=New-Object -ComObject PowerPoint.Application
  $deck=$app.Presentations.Open($pptx,$true,$false,$false)
  $deck.CreateVideo($out,$true,$DefaultSlideDuration,$VertResolution,$FramesPerSecond,$Quality)
  $deadline=(Get-Date).AddSeconds($TimeoutSeconds)
  $last=-1;$stable=0
  while((Get-Date) -lt $deadline){
    Start-Sleep -Seconds 2
    $status=$null
    try{$status=$deck.CreateVideoStatus}catch{}
    if($status -eq 4){throw "PowerPoint 视频导出失败（CreateVideoStatus=4 / Failed）"}
    if(Test-Path -LiteralPath $out){
      $len=(Get-Item -LiteralPath $out).Length
      if($len -gt 0 -and $len -eq $last){$stable++}else{$stable=0}
      $last=$len
      if(($status -eq 3 -and $len -gt 0) -or $stable -ge 3){break}
    }
  }
  if(-not (Test-Path -LiteralPath $out) -or (Get-Item -LiteralPath $out).Length -le 0){throw "视频未生成或为空：$out"}
  Get-Item -LiteralPath $out | Select-Object FullName,Length,LastWriteTime
} finally {
  if($deck){$deck.Close()}
  if($app){$app.Quit()}
  if($deck){[System.Runtime.InteropServices.Marshal]::ReleaseComObject($deck) | Out-Null}
  if($app){[System.Runtime.InteropServices.Marshal]::ReleaseComObject($app) | Out-Null}
}
