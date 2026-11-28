# W9K Classes & W9K Worlds lokal starten (Windows, PowerShell 5.1 oder neuer) – wird von starten.bat aufgerufen.
# Kleiner Webserver nur für diesen Rechner (http://localhost:<Port>/), liefert die Dateien dieses Ordners aus.
# Beenden: Fenster schließen oder Strg+C.
param([int]$Port = 8000)
$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath($PSScriptRoot)
$mime = @{
  '.html' = 'text/html; charset=utf-8'; '.htm' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
  '.mjs' = 'text/javascript; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.md' = 'text/plain; charset=utf-8'; '.txt' = 'text/plain; charset=utf-8'; '.svg' = 'image/svg+xml'; '.png' = 'image/png'
  '.jpg' = 'image/jpeg'; '.jpeg' = 'image/jpeg'; '.gif' = 'image/gif'; '.webp' = 'image/webp'; '.ico' = 'image/x-icon'
  '.wav' = 'audio/wav'; '.mp3' = 'audio/mpeg'; '.ogg' = 'audio/ogg'; '.pdf' = 'application/pdf'; '.zip' = 'application/zip'
  '.woff2' = 'font/woff2'; '.woff' = 'font/woff'; '.ttf' = 'font/ttf'; '.wasm' = 'application/wasm'
}
$listener = New-Object System.Net.HttpListener
for ($i = 0; $i -lt 20; $i++) {
  try { $listener.Prefixes.Clear(); $listener.Prefixes.Add("http://localhost:$Port/"); $listener.Start(); break }
  catch { $listener = New-Object System.Net.HttpListener; $Port++ }
}
if (-not $listener.IsListening) { Write-Host 'Kein freier Port gefunden.'; exit 1 }
$url = "http://localhost:$Port/start.html"
Write-Host "W9K Classes & W9K Worlds: $url  (Fenster offen lassen, Strg+C beendet)"
Start-Process $url
while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $rel = [Uri]::UnescapeDataString($ctx.Request.Url.AbsolutePath).TrimStart('/')
    $file = [IO.Path]::GetFullPath([IO.Path]::Combine($root, $rel))
    if (Test-Path -LiteralPath $file -PathType Container) { $file = [IO.Path]::Combine($file, 'index.html') }
    if ($file.StartsWith($root, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $file -PathType Leaf)) {
      $bytes = [IO.File]::ReadAllBytes($file)
      $ext = [IO.Path]::GetExtension($file).ToLower()
      $ctx.Response.ContentType = $(if ($mime.ContainsKey($ext)) { $mime[$ext] } else { 'application/octet-stream' })
      $ctx.Response.Headers.Add('Cache-Control', 'no-cache')
      $ctx.Response.ContentLength64 = $bytes.Length
      $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else { $ctx.Response.StatusCode = 404 }
  } catch { $ctx.Response.StatusCode = 500 }
  finally { $ctx.Response.Close() }
}
