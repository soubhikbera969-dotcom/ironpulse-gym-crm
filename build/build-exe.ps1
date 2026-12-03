# Builds the single-file Windows launcher: dist\IronPulse Gym CRM.exe
$ErrorActionPreference = 'Stop'
$build = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $build
$dist = Join-Path $root 'dist'
$icon = Join-Path $build 'ironpulse.ico'
$bundle = Join-Path $build 'IronPulseAssets.bin'
$exe = Join-Path $dist 'IronPulse Gym CRM.exe'

New-Item -ItemType Directory -Force -Path $dist | Out-Null

Write-Host 'Packing web assets...'
node (Join-Path $build 'make-bundle.js')

Write-Host 'Building application icon...'
Add-Type -AssemblyName System.Drawing
$png = [System.IO.File]::ReadAllBytes((Join-Path $root 'assets\img\gym-logo.png'))
$msSource = New-Object System.IO.MemoryStream(,$png)
$source = [System.Drawing.Image]::FromStream($msSource)
$sizes = @(16, 24, 32, 48, 64, 128, 256)
$images = @()
foreach ($size in $sizes) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.DrawImage($source, 0, 0, $size, $size)
    $g.Dispose()
    $out = New-Object System.IO.MemoryStream
    $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
    $bmp.Dispose()
    $images += ,($out.ToArray())
    $out.Dispose()
}
$source.Dispose()
$msSource.Dispose()

$fs = [System.IO.File]::Create($icon)
$bw = New-Object System.IO.BinaryWriter($fs)
$bw.Write([uint16]0)
$bw.Write([uint16]1)
$bw.Write([uint16]$sizes.Count)
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
    $size = $sizes[$i]
    $dimension = if ($size -ge 256) { 0 } else { $size }
    $data = $images[$i]
    $bw.Write([byte]$dimension)
    $bw.Write([byte]$dimension)
    $bw.Write([byte]0)
    $bw.Write([byte]0)
    $bw.Write([uint16]1)
    $bw.Write([uint16]32)
    $bw.Write([uint32]$data.Length)
    $bw.Write([uint32]$offset)
    $offset += $data.Length
}
foreach ($data in $images) { $bw.Write($data) }
$bw.Close()
$fs.Dispose()

Write-Host 'Compiling launcher...'
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $csc /nologo /target:winexe /platform:anycpu /optimize+ "/win32icon:$icon" `
    "/resource:$bundle,IronPulseAssets.bin" "/out:$exe" `
    /r:System.dll /r:System.Drawing.dll /r:System.Windows.Forms.dll `
    (Join-Path $build 'Launcher.cs')
if ($LASTEXITCODE -ne 0) { throw "csc failed with exit code $LASTEXITCODE" }

$sizeKB = [math]::Round((Get-Item $exe).Length / 1KB)
Write-Host "Built $exe ($sizeKB KB)"
