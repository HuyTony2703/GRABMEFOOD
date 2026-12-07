# Local PostgreSQL only; no Supabase URL, credentials or Cloud operations.
param([string[]]$Checks=@(),[ValidateSet("","catalog","account")][string]$Race="")
# Windows PowerShell treats native stderr warnings as errors under Stop.
# Native exit codes below are the gate; SQL still uses ON_ERROR_STOP.
$ErrorActionPreference = "Continue"
$name = "gmf-grab9-lifecycle-replay-$PID"
$root = (Resolve-Path "$PSScriptRoot\..").Path
if ((docker ps -a --format '{{.Names}}') -contains $name) { throw "Test container already exists" }
docker run --rm -d --name $name -e POSTGRES_PASSWORD=localonly -e POSTGRES_DB=gmfcheck -v "${root}:/db:ro" postgres:17-alpine | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Could not create local test container" }
try {
  $ready = $false
  for ($i=0; $i -lt 30; $i++) {
    # The entrypoint's temporary initialization server is socket-only.
    docker exec $name pg_isready -h 127.0.0.1 -U postgres -d gmfcheck *> $null
    if ($LASTEXITCODE -eq 0) { $ready = $true; break }
    Start-Sleep -Milliseconds 200
  }
  if (!$ready) { throw "PostgreSQL did not become ready" }
  $files = @("replay/00_local_stub.sql", "replay/01_storage_stub.sql")
  $files += Get-ChildItem "$root\migrations\*.sql" | Sort-Object Name | ForEach-Object { "migrations/$($_.Name)" }
  $selected=Get-ChildItem "$root\replay\*.sql" | Where-Object { $_.Name -notmatch '^0[01]_' -and (!$Checks.Count -or $Checks -contains $_.Name) } | Sort-Object Name
  if (!$selected) { throw "No replay checks selected" }
  if (!$Race) { $files += $selected | ForEach-Object { "replay/$($_.Name)" } }
  foreach ($file in $files) {
    docker exec $name psql -U postgres -d gmfcheck -v ON_ERROR_STOP=1 -q -f "/db/$file"
    if ($LASTEXITCODE -ne 0) { throw "Failed: $file" }
  }
  if ($Race) {
    $previous=$env:GMF_LOCAL_SQL_CONTAINER
    try {
      $env:GMF_LOCAL_SQL_CONTAINER=$name
      $script=if ($Race -eq "catalog") { "grab9-catalog-race.mjs" } else { "grab9-admin-race.mjs" }
      node "$PSScriptRoot\$script"
      if ($LASTEXITCODE -ne 0) { throw "Local race failed: $Race" }
    } finally { $env:GMF_LOCAL_SQL_CONTAINER=$previous }
  }
} finally { docker rm -f $name | Out-Null }
