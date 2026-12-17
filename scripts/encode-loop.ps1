<#
.SYNOPSIS
  Encode one hero loop into the files the site expects (Windows / PowerShell version of encode-loop.sh).

.EXAMPLE
  .\scripts\encode-loop.ps1 -Source "D:\Footage\monsoon.mov" -Name monsoon-notes
  .\scripts\encode-loop.ps1 -Source "D:\Footage\monsoon.mov" -Name monsoon-notes -Start 00:01:12 -Seconds 10

.DESCRIPTION
  Writes <OutDir>\<Name>\ with:
    loop-1080.webm / loop-720.webm   AV1 in WebM, no audio
    loop-1080.mp4  / loop-720.mp4    H.264 with faststart, no audio
    poster.jpg / poster.webp         first frame of the loop
  Upload that folder to the R2 bucket, then put <Name> as the scene's media in src/config/site.ts.

  Needs ffmpeg with libsvtav1 and libx264:  winget install Gyan.FFmpeg
#>
param(
  [Parameter(Mandatory = $true)][string]$Source,
  [Parameter(Mandatory = $true)][string]$Name,
  [string]$OutDir = "media-out",
  [string]$Start = "0",      # where the loop starts in the source, e.g. 00:01:12
  [int]$Seconds = 12          # loop length, 8 to 15 is best
)
$ErrorActionPreference = "Stop"

if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
  throw "ffmpeg not found. Install it with:  winget install Gyan.FFmpeg   then open a new PowerShell window."
}

$out = Join-Path $OutDir $Name
New-Item -ItemType Directory -Force -Path $out | Out-Null

function Run-Ffmpeg([string[]]$ArgList) {
  & ffmpeg -hide_banner -loglevel error -y @ArgList
  if ($LASTEXITCODE -ne 0) { throw "ffmpeg failed: $($ArgList -join ' ')" }
}

$common = @("-ss", $Start, "-i", $Source, "-t", "$Seconds", "-an", "-r", "25")

foreach ($h in 1080, 720) {
  $scale = "scale=-2:${h}:flags=lanczos,format=yuv420p"
  Write-Host "Encoding ${h}p AV1 (WebM)..."
  Run-Ffmpeg ($common + @("-vf", $scale, "-c:v", "libsvtav1", "-preset", "6", "-crf", "38", "-g", "50", (Join-Path $out "loop-$h.webm")))
  Write-Host "Encoding ${h}p H.264 (MP4)..."
  Run-Ffmpeg ($common + @("-vf", $scale, "-c:v", "libx264", "-preset", "slow", "-crf", "26",
      "-profile:v", "high", "-pix_fmt", "yuv420p", "-movflags", "+faststart", (Join-Path $out "loop-$h.mp4")))
}

Write-Host "Making posters..."
Run-Ffmpeg @("-ss", $Start, "-i", $Source, "-frames:v", "1", "-vf", "scale=1920:-2:flags=lanczos", "-q:v", "3",
    (Join-Path $out "poster.jpg"))
Run-Ffmpeg @("-i", (Join-Path $out "poster.jpg"), "-c:v", "libwebp", "-quality", "78", (Join-Path $out "poster.webp"))

Get-ChildItem $out | Format-Table Name, @{ n = "Size (MB)"; e = { [math]::Round($_.Length / 1MB, 2) } } -AutoSize
Write-Host "Done. Upload the folder '$out' to your R2 bucket."
