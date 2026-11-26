param([int]$Port = 8080)

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Город Шифров: http://localhost:$Port/"

while ($listener.IsListening) {
  $context = $listener.GetContext()
  $request = $context.Request
  $response = $context.Response

  try {
    $path = $request.Url.LocalPath
    if ($path -eq '/') { $path = '/index.html' }
    $relative = $path.TrimStart('/') -replace '/', '\'
    $file = Join-Path $root $relative

    if (Test-Path $file -PathType Leaf) {
      $extension = [System.IO.Path]::GetExtension($file).ToLower()
      $mime = switch ($extension) {
        '.html' { 'text/html; charset=utf-8' }
        '.css'  { 'text/css; charset=utf-8' }
        '.js'   { 'application/javascript; charset=utf-8' }
        '.json' { 'application/json; charset=utf-8' }
        '.svg'  { 'image/svg+xml' }
        '.png'  { 'image/png' }
        '.jpg'  { 'image/jpeg' }
        '.jpeg' { 'image/jpeg' }
        '.webp' { 'image/webp' }
        default { 'application/octet-stream' }
      }
      $bytes = [System.IO.File]::ReadAllBytes($file)
      $response.ContentType = $mime
      $response.ContentLength64 = $bytes.Length
      $response.OutputStream.Write($bytes, 0, $bytes.Length)
    } else {
      $response.StatusCode = 404
      $message = [System.Text.Encoding]::UTF8.GetBytes('404 — файл не найден')
      $response.ContentType = 'text/plain; charset=utf-8'
      $response.OutputStream.Write($message, 0, $message.Length)
    }
  } catch {
    $response.StatusCode = 500
  } finally {
    $response.Close()
  }
}
