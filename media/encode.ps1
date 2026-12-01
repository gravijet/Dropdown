# Rendered PNG frames -> WebP with alpha for the website, in two sizes.
$here = $PSScriptRoot
$site = Join-Path $here '..\site\media'
foreach ($w in 1200, 640) { New-Item -ItemType Directory -Force (Join-Path $site $w) | Out-Null }
Get-ChildItem (Join-Path $here 'out\f*.png') | ForEach-Object -Parallel {
  $site = $using:site
  $n = $_.BaseName
  ffmpeg -y -loglevel error -i $_.FullName -c:v libwebp -quality 80 -compression_level 6 (Join-Path $site "1200\$n.webp")
  ffmpeg -y -loglevel error -i $_.FullName -vf scale=640:-1 -c:v libwebp -quality 76 -compression_level 6 (Join-Path $site "640\$n.webp")
} -ThrottleLimit 4
foreach ($w in 1200, 640) {
  $s = Get-ChildItem (Join-Path $site $w) | Measure-Object Length -Sum
  "{0}: {1} frames, {2:N1} MB" -f $w, $s.Count, ($s.Sum / 1MB)
}
