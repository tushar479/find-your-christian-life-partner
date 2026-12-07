[CmdletBinding()]
param(
  [switch]$RunDatabaseTests,
  [string]$DatabaseUrl,
  [switch]$DatabaseIsolated,
  [switch]$ConfirmDatabaseTests,
  [string]$ReportPath = "reports\stripe-sandbox-validation-report.md"
)

$ErrorActionPreference = "Stop"
$repositoryRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$script:Results = New-Object System.Collections.Generic.List[object]
$script:DatabaseUrlForRedaction = $DatabaseUrl

function Protect-Output {
  param([string]$Text)

  if ([string]::IsNullOrEmpty($Text)) {
    return ""
  }

  $safeText = $Text
  if (-not [string]::IsNullOrEmpty($script:DatabaseUrlForRedaction)) {
    $safeText = $safeText.Replace(
      $script:DatabaseUrlForRedaction,
      "[redacted database URL]"
    )
  }
  $safeText = $safeText -replace "(?i)(postgres(?:ql)?://[^:/@\s]+:)[^@\s/]+@", '$1[redacted]@'
  return ($safeText -replace "(?i)(password\s*=\s*)[^;\s]+", '$1[redacted]')
}

function Add-Result {
  param(
    [string]$Name,
    [ValidateSet("PASS", "FAIL", "NOT RUN")]
    [string]$Status,
    [string]$Details
  )

  $script:Results.Add([pscustomobject]@{
    Name = $Name
    Status = $Status
    Details = Protect-Output $Details
  })
}

function Invoke-CommandCheck {
  param(
    [string]$Name,
    [string]$Executable,
    [string[]]$Arguments
  )

  $command = Get-Command $Executable -ErrorAction SilentlyContinue
  if (-not $command) {
    Add-Result $Name "FAIL" "Command not found: $Executable"
    return
  }

  try {
    $output = & $command.Source @Arguments 2>&1
    $exitCode = $LASTEXITCODE
    $detail = ($output | ForEach-Object { "$_" }) -join "`n"
    if ($exitCode -eq 0) {
      Add-Result $Name "PASS" "Command exited with code 0."
    } else {
      Add-Result $Name "FAIL" "Exit code: $exitCode`n$detail"
    }
  } catch {
    Add-Result $Name "FAIL" $_.Exception.Message
  }
}

function Invoke-LocalToolCheck {
  param(
    [string]$Name,
    [string]$ToolPath,
    [string[]]$Arguments
  )

  if (-not (Test-Path -LiteralPath $ToolPath -PathType Leaf)) {
    Add-Result $Name "FAIL" "Local tool not found: $ToolPath"
    return
  }

  try {
    $output = & $ToolPath @Arguments 2>&1
    $exitCode = $LASTEXITCODE
    $detail = ($output | ForEach-Object { "$_" }) -join "`n"
    if ($exitCode -eq 0) {
      Add-Result $Name "PASS" "Command exited with code 0."
    } else {
      Add-Result $Name "FAIL" "Exit code: $exitCode`n$detail"
    }
  } catch {
    Add-Result $Name "FAIL" $_.Exception.Message
  }
}

function Test-MigrationOrder {
  $migrationDirectory = Join-Path $repositoryRoot "supabase\migrations"
  $expectedOrder = @(
    "20261206185500_batch_a1_consent_submission.sql",
    "20261206202500_batch_c1_membership_pricing.sql",
    "20261206212300_batch_s1b_membership_lifecycle.sql",
    "20261206224300_phase_4b_2a_phone_verification_provider_unavailable_fix.sql",
    "20261206230000_batch_s2_membership_quote_read.sql",
    "20261207090000_batch_s3_payment_processing.sql"
  )
  $availableNames = @(
    Get-ChildItem -LiteralPath $migrationDirectory -Filter "*.sql" -File |
      Sort-Object Name |
      ForEach-Object { $_.Name }
  )
  $missing = @($expectedOrder | Where-Object { $_ -notin $availableNames })
  if ($missing.Count -gt 0) {
    Add-Result "Pending migration ordering" "FAIL" (
      "Required migration file(s) missing: " + ($missing -join ", ")
    )
    return
  }

  $indices = @(
    foreach ($name in $expectedOrder) {
      [array]::IndexOf($availableNames, $name)
    }
  )
  $isOrdered = $true
  for ($index = 1; $index -lt $indices.Count; $index++) {
    if ($indices[$index] -le $indices[$index - 1]) {
      $isOrdered = $false
      break
    }
  }

  if ($isOrdered) {
    Add-Result "Pending migration ordering" "PASS" (
      "C1, S1B, phone correction, S2, and S3 are present in timestamp order."
    )
  } else {
    Add-Result "Pending migration ordering" "FAIL" (
      "Dependency migrations are not in the expected timestamp order."
    )
  }
}

function Add-DatabaseNotRunResults {
  param([string]$Reason)

  foreach ($testPath in $script:DatabaseTestPaths) {
    Add-Result ([IO.Path]::GetFileName($testPath)) "NOT RUN" $Reason
  }
}

function Invoke-DatabaseStage {
  if (-not $RunDatabaseTests) {
    Add-DatabaseNotRunResults "Optional stage not requested; no database commands were run."
    return
  }

  if (
    [string]::IsNullOrWhiteSpace($DatabaseUrl) -or
    -not $DatabaseIsolated -or
    -not $ConfirmDatabaseTests
  ) {
    Add-Result "Database safety gate" "FAIL" (
      "Database tests require -DatabaseUrl, -DatabaseIsolated, and -ConfirmDatabaseTests."
    )
    Add-DatabaseNotRunResults "Safety gate failed; SQL tests were not run."
    return
  }

  try {
    $databaseUri = [System.Uri]::new($DatabaseUrl)
  } catch {
    Add-Result "Database safety gate" "FAIL" "DatabaseUrl is not a valid PostgreSQL URI."
    Add-DatabaseNotRunResults "Invalid database URL; SQL tests were not run."
    return
  }

  $databaseHost = $databaseUri.Host.Trim("[", "]").ToLowerInvariant()
  $localHosts = @("localhost", "127.0.0.1", "::1")
  if (
    $databaseUri.Scheme -notin @("postgres", "postgresql") -or
    $databaseHost -notin $localHosts -or
    $databaseHost.EndsWith(".supabase.co")
  ) {
    Add-Result "Database safety gate" "FAIL" (
      "Only an explicitly supplied local PostgreSQL test database is allowed. Hosted Supabase and linked projects are rejected."
    )
    Add-DatabaseNotRunResults "Database host rejected; SQL tests were not run."
    return
  }

  $psql = Get-Command "psql.exe" -ErrorAction SilentlyContinue
  if (-not $psql) {
    $psql = Get-Command "psql" -ErrorAction SilentlyContinue
  }
  if (-not $psql) {
    Add-Result "Database safety gate" "FAIL" "psql was not found on PATH."
    Add-DatabaseNotRunResults "psql unavailable; SQL tests were not run."
    return
  }

  try {
    $confirmation = Read-Host (
      "Local isolated database only. Type RUN DATABASE TESTS to continue"
    )
  } catch {
    Add-Result "Database safety gate" "FAIL" "Interactive confirmation was unavailable."
    Add-DatabaseNotRunResults "Confirmation unavailable; SQL tests were not run."
    return
  }
  if ($confirmation -cne "RUN DATABASE TESTS") {
    Add-Result "Database safety gate" "NOT RUN" "Database test confirmation was not provided."
    Add-DatabaseNotRunResults "Database test confirmation was declined."
    return
  }

  Add-Result "Database safety gate" "PASS" (
    "Explicit local database URL, isolation acknowledgment, and confirmation accepted."
  )

  foreach ($testPath in $script:DatabaseTestPaths) {
    $testName = [IO.Path]::GetFileName($testPath)
    if (-not (Test-Path -LiteralPath $testPath -PathType Leaf)) {
      Add-Result $testName "FAIL" "SQL test file not found."
      continue
    }

    $sqlText = Get-Content -LiteralPath $testPath -Raw
    if (
      $sqlText -notmatch "(?im)^\s*BEGIN\s*;" -or
      $sqlText -notmatch "(?im)^\s*ROLLBACK\s*;\s*$" -or
      $sqlText -match "(?im)^\s*(COMMIT|DROP\s+(DATABASE|SCHEMA)|TRUNCATE)\b"
    ) {
      Add-Result $testName "FAIL" (
        "Safety guard rejected SQL file: it must begin a transaction, end with ROLLBACK, and contain no COMMIT, DROP DATABASE/SCHEMA, or TRUNCATE statement."
      )
      continue
    }

    try {
      $output = & $psql.Source `
        "--no-psqlrc" `
        "--set" "ON_ERROR_STOP=1" `
        "--dbname" $DatabaseUrl `
        "--file" $testPath 2>&1
      $exitCode = $LASTEXITCODE
      $detail = ($output | ForEach-Object { "$_" }) -join "`n"
      if ($exitCode -eq 0) {
        Add-Result $testName "PASS" "SQL test exited with code 0 and rolled back its fixture transaction."
      } else {
        Add-Result $testName "FAIL" "Exit code: $exitCode`n$detail"
      }
    } catch {
      Add-Result $testName "FAIL" $_.Exception.Message
    }
  }
}

$checkoutTest = "app\api\stripe\checkout\route.security.test.ts"
$webhookTest = "app\api\stripe\webhook\route.security.test.ts"
$node = Get-Command "node.exe" -ErrorAction SilentlyContinue
if (-not $node) {
  $node = Get-Command "node" -ErrorAction SilentlyContinue
}
if ($node) {
  $nodeArguments = @(
    "--conditions=react-server",
    "--experimental-test-module-mocks",
    "--import",
    "tsx",
    "--test"
  )
  Invoke-CommandCheck "Checkout unit tests" $node.Source (
    $nodeArguments + $checkoutTest
  )
  Invoke-CommandCheck "Webhook unit tests" $node.Source (
    $nodeArguments + $webhookTest
  )
} else {
  Add-Result "Checkout unit tests" "FAIL" "Node.js was not found on PATH."
  Add-Result "Webhook unit tests" "FAIL" "Node.js was not found on PATH."
}

$eslintPath = Join-Path $repositoryRoot "node_modules\.bin\eslint.cmd"
$eslintArguments = @(
  "app\api\stripe\checkout\route.ts",
  "app\api\stripe\checkout\route.security.test.ts",
  "app\api\stripe\webhook\route.ts",
  "app\api\stripe\webhook\route.security.test.ts"
)
Invoke-LocalToolCheck "ESLint" $eslintPath $eslintArguments

$typescriptPath = Join-Path $repositoryRoot "node_modules\.bin\tsc.cmd"
Invoke-LocalToolCheck "TypeScript validation" $typescriptPath @(
  "--noEmit",
  "--pretty",
  "false"
)

$git = Get-Command "git.exe" -ErrorAction SilentlyContinue
if (-not $git) {
  $git = Get-Command "git" -ErrorAction SilentlyContinue
}
if ($git) {
  Push-Location $repositoryRoot
  try {
    Invoke-CommandCheck "git diff --check" $git.Source @("diff", "--check")
  } finally {
    Pop-Location
  }
} else {
  Add-Result "git diff --check" "FAIL" "Git was not found on PATH."
}

Test-MigrationOrder

$script:DatabaseTestPaths = @(
  (Join-Path $repositoryRoot "supabase\tests\batch_c1_membership_pricing_security_test.sql")
  (Join-Path $repositoryRoot "supabase\tests\batch_s1b_membership_lifecycle_security_test.sql")
  (Join-Path $repositoryRoot "supabase\tests\batch_s3_payment_processing_security_test.sql")
)
Invoke-DatabaseStage
Add-Result "Stripe Sandbox manual checklist" "NOT RUN" (
  "Manual scenarios are documented in docs\stripe-sandbox-validation-checklist.md."
)

$failures = @($script:Results | Where-Object { $_.Status -eq "FAIL" })
$notRun = @($script:Results | Where-Object { $_.Status -eq "NOT RUN" })
$blockers = New-Object System.Collections.Generic.List[string]
foreach ($failure in $failures) {
  $blockers.Add("$($failure.Name): $($failure.Details)")
}
if ($notRun.Count -gt 0) {
  $blockers.Add(
    "Not run: " + (($notRun | ForEach-Object { $_.Name }) -join ", ")
  )
}
if ($blockers.Count -eq 0) {
  $blockers.Add("None reported by this validation run.")
}

$reportLines = New-Object System.Collections.Generic.List[string]
$reportLines.Add("# Stripe Sandbox Validation Report")
$reportLines.Add("")
$reportLines.Add("Generated: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')")
$reportLines.Add("")
$reportLines.Add("| Test name | Status | Error details |")
$reportLines.Add("|---|---|---|")
foreach ($result in $script:Results) {
  $details = ($result.Details -replace "\r?\n", "<br>") -replace "\|", "\|"
  if ([string]::IsNullOrWhiteSpace($details)) {
    $details = "None."
  }
  $reportLines.Add("| $($result.Name) | $($result.Status) | $details |")
}
$reportLines.Add("")
$reportLines.Add("## Remaining blockers")
$reportLines.Add("")
foreach ($blocker in $blockers) {
  $reportLines.Add("- $blocker")
}
$reportLines.Add("")
$reportLines.Add("Database tests are opt-in, require a local isolated database, and are never run through Supabase CLI migration or reset commands.")
$reportLines.Add("")

$resolvedReportPath = if ([IO.Path]::IsPathRooted($ReportPath)) {
  $ReportPath
} else {
  Join-Path $repositoryRoot $ReportPath
}
$reportDirectory = [IO.Path]::GetDirectoryName($resolvedReportPath)
if (-not (Test-Path -LiteralPath $reportDirectory -PathType Container)) {
  New-Item -ItemType Directory -Path $reportDirectory -Force | Out-Null
}
[IO.File]::WriteAllText(
  $resolvedReportPath,
  ($reportLines -join [Environment]::NewLine),
  (New-Object System.Text.UTF8Encoding($false))
)

Write-Host ""
Write-Host "Stripe Sandbox validation summary"
foreach ($result in $script:Results) {
  Write-Host ("{0,-8} {1}" -f $result.Status, $result.Name)
}
$overallStatus = if ($failures.Count -gt 0) {
  "FAIL"
} elseif ($notRun.Count -gt 0) {
  "PASS (NOT RUN stages remain)"
} else {
  "PASS"
}
Write-Host ("Overall: {0}" -f $overallStatus)
Write-Host ("Report:  {0}" -f $resolvedReportPath)

if ($failures.Count -gt 0) {
  exit 1
}
exit 0
