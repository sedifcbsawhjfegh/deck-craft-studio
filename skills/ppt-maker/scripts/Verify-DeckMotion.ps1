param([Parameter(Mandatory=$true)][string]$PptxPath)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$full=[System.IO.Path]::GetFullPath($PptxPath)
if(-not [System.IO.File]::Exists($full)){throw "PPTX 不存在：$full"}
$zip=[System.IO.Compression.ZipFile]::OpenRead($full)
$rows=@()
try {
  $slides=@($zip.Entries | Where-Object { $_.FullName -match '^ppt/slides/slide\d+\.xml$' } | Sort-Object { [int]([regex]::Match($_.Name,'\d+').Value) })
  $pageNames=@{}
  foreach($entry in $slides){
    $n=[int]([regex]::Match($entry.Name,'\d+').Value)
    $r=[System.IO.StreamReader]::new($entry.Open());$t=$r.ReadToEnd();$r.Dispose()
    $names=@([regex]::Matches($t,'<p:cNvPr[^>]*name="([^"]+)"') | ForEach-Object { $_.Groups[1].Value })
    $pageNames[$n]=$names
    $rows += [pscustomobject]@{
      Page=$n
      Timing=([regex]::Matches($t,'<p:timing>').Count)
      AnimationItems=([regex]::Matches($t,'<p:animEffect').Count + [regex]::Matches($t,'<p:anim ').Count)
      MorphByObject=([regex]::Matches($t,'<p159:morph[^>]*option="byObject"').Count)
      NamedObjects=$names.Count
      SharedWithNext=0
    }
  }
  for($i=0;$i -lt $rows.Count-1;$i++){
    $a=$pageNames[$rows[$i].Page];$b=$pageNames[$rows[$i+1].Page]
    $shared=@($a | Where-Object { $b -contains $_ } | Sort-Object -Unique)
    $rows[$i].SharedWithNext=$shared.Count
  }
  [pscustomobject]@{File=$full;PageCount=$rows.Count;Pages=$rows}
} finally { $zip.Dispose() }
