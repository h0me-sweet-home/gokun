param([string] $OutputPath = (Join-Path $PSScriptRoot 'facebook-feed-tampermonkey.zip'))

$ErrorActionPreference = 'Stop'
$scripts = @(
    'facebook-minimal-lite.user.js'
    'facebook-side-bar.user.js'
    'facebook-compact-media.user.js'
    'facebook-author-lane.user.js'
)
foreach ($script in $scripts) {
    $path = Join-Path $PSScriptRoot $script
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) { throw "Missing userscript: $path" }
    $source = Get-Content -LiteralPath $path -Raw
    if (-not $source.Contains('// ==UserScript==') -or -not $source.Contains('// ==/UserScript==')) {
        throw "Invalid userscript metadata: $path"
    }
}
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$destination = [System.IO.Path]::GetFullPath($OutputPath)
$temporary = Join-Path ([System.IO.Path]::GetDirectoryName($destination)) ('.facebook-feed-' + [guid]::NewGuid().ToString('N') + '.zip')
try {
    $archive = [System.IO.Compression.ZipFile]::Open($temporary, [System.IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($script in $scripts) {
            [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                $archive, (Join-Path $PSScriptRoot $script), $script,
                [System.IO.Compression.CompressionLevel]::Optimal)
        }
    } finally { $archive.Dispose() }
    Move-Item -LiteralPath $temporary -Destination $destination -Force
} finally {
    if (Test-Path -LiteralPath $temporary) { Remove-Item -LiteralPath $temporary }
}
Write-Host "Created $destination with $($scripts.Count) userscripts."
