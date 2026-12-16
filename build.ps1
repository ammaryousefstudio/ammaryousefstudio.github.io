# Builds the static pages from src/ into the site root.
# Each file in src/ starts with:  <!--meta {"title": "...", "desc": "...", "layout": "main|case|viewer", "active": "work", "image": "cover-evolve.webp"} -->
# Usage:  powershell -ExecutionPolicy Bypass -File build.ps1
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$cfg = Get-Content (Join-Path $here 'site.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$utf8 = New-Object System.Text.UTF8Encoding $false
function Read-Text($p) { [System.IO.File]::ReadAllText($p, [System.Text.Encoding]::UTF8) }
$partials = @{}
Get-ChildItem (Join-Path $here 'src\_partials') -Filter *.html | ForEach-Object { $partials[$_.BaseName] = Read-Text $_.FullName }

$urls = @()
Get-ChildItem (Join-Path $here 'src') -Recurse -Filter *.html | Where-Object { $_.FullName -notmatch '\\_partials\\' } | ForEach-Object {
  $rel = $_.FullName.Substring((Join-Path $here 'src').Length + 1).Replace('\', '/')
  $raw = Read-Text $_.FullName
  if ($raw -notmatch '^\s*<!--meta\s+(\{.*?\})\s*-->') { throw "missing meta in $rel" }
  $meta = $Matches[1] | ConvertFrom-Json
  $body = $raw.Substring($Matches[0].Length)
  $depth = ($rel.Split('/').Count - 1)
  $root = if ($rel -eq '404.html') { '/' } elseif ($depth -gt 0) { '../' * $depth } else { '' }
  $path = if ($rel -eq 'index.html') { '' } elseif ($rel.EndsWith('index.html')) { $rel.Substring(0, $rel.Length - 10) } else { $rel -replace '\.html$', '' }
  $layout = if ($meta.layout) { $meta.layout } else { 'main' }
  $header = switch ($layout) { 'main' { $partials['header'] } 'case' { $partials['case-header'] } default { '' } }
  $footer = switch ($layout) { 'main' { $partials['footer'] } default { $partials['case-footer'] } }
  $img = if ($meta.image) { $meta.image } else { 'og-image.jpg' }
  $html = $partials['head'] + $header + '<main id="main">' + $body + '</main>' + $footer + $partials['end']
  $title = if ($rel -eq 'index.html') { $meta.title } else { "$($meta.title) $([char]0x2014) $($cfg.name)" }
  foreach ($k in 'home', 'about', 'services', 'contact', 'work') { $html = $html.Replace("{{CUR_$k}}", $(if ($meta.active -eq $k) { ' aria-current="page"' } else { '' })) }
  $html = $html.Replace('{{TITLE}}', [System.Net.WebUtility]::HtmlEncode($title)).Replace('{{DESC}}', [System.Net.WebUtility]::HtmlEncode($meta.desc))
  $html = $html.Replace('{{CANONICAL}}', "$($cfg.url)/$path").Replace('{{OG_IMAGE}}', "$($cfg.url)/assets/img/$img").Replace('{{OG_TYPE}}', $(if ($layout -eq 'main') { 'website' } else { 'article' }))
  $html = $html.Replace('{{EMAIL}}', $cfg.email).Replace('{{NAME}}', $cfg.name).Replace('{{SITE_URL}}', $cfg.url).Replace('{{ROOT}}', $root)
  $out = Join-Path $here ($rel.Replace('/', '\'))
  New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null
  [System.IO.File]::WriteAllText($out, $html, $utf8)
  if ($meta.noindex -ne $true) { $urls += "$($cfg.url)/$path" }
  Write-Output "built $rel"
}
$today = Get-Date -Format 'yyyy-MM-dd'
$sm = '<?xml version="1.0" encoding="UTF-8"?>' + "`n" + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "`n"
foreach ($u in ($urls | Sort-Object)) { $sm += "  <url><loc>$u</loc><lastmod>$today</lastmod></url>`n" }
$sm += '</urlset>' + "`n"
[System.IO.File]::WriteAllText((Join-Path $here 'sitemap.xml'), $sm, $utf8)
[System.IO.File]::WriteAllText((Join-Path $here 'robots.txt'), "User-agent: *`nAllow: /`n`nSitemap: $($cfg.url)/sitemap.xml`n", $utf8)
Write-Output "sitemap: $($urls.Count) urls"
