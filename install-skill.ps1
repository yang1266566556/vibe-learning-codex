$ErrorActionPreference = 'Stop'
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw 'Node.js must be available on PATH before installing the skill.'
}
$homePath = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $HOME '.codex' }
$skillsPath = Join-Path $homePath 'skills'
$destination = Join-Path $skillsPath 'vibe-learning'
$source = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$destination = [System.IO.Path]::GetFullPath($destination)
if ($destination.StartsWith($source.TrimEnd('\') + '\', [System.StringComparison]::OrdinalIgnoreCase)) {
    throw 'The skill destination must be outside the source checkout.'
}
if (Test-Path -LiteralPath $destination) { throw "A skill already exists at $destination. Nothing overwritten." }
$app = Join-Path $source 'app'
$files = @('answer-spec.md','codex-agent.mjs','home.html','LICENSE','package.json','render.mjs','schema.md','serve.mjs','template.html','topic-spec.md','UPSTREAM-COMMIT.txt')
foreach ($file in $files) {
    if (-not (Test-Path -LiteralPath (Join-Path $app $file) -PathType Leaf)) { throw "Missing app file: $file" }
}
if (-not (Test-Path -LiteralPath (Join-Path $app 'vendor') -PathType Container)) { throw 'Missing app/vendor' }
New-Item -ItemType Directory -Path $destination | Out-Null
$installApp = New-Item -ItemType Directory -Path (Join-Path $destination 'app')
Copy-Item -LiteralPath (Join-Path $source 'SKILL.md') -Destination $destination
foreach ($file in $files) {
    Copy-Item -LiteralPath (Join-Path $app $file) -Destination $installApp.FullName
}
Copy-Item -LiteralPath (Join-Path $app 'vendor') -Destination $installApp.FullName -Recurse
Write-Output "Installed Vibe Learning at $destination"
