<# :
@echo off
title Start Bridgemate
set "BWS_SELF=%~f0"
set "PS=%SystemRoot%\SysWOW64\WindowsPowerShell\v1.0\powershell.exe"
if not exist "%PS%" set "PS=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe"
"%PS%" -NoProfile -ExecutionPolicy Bypass -Command "Invoke-Expression (Get-Content -Raw -LiteralPath $env:BWS_SELF)"
echo.
pause
exit /b
#>
# Starts Bridgemate for the xmmbridge scorer (tools.xmmbridge.club/scorer).
# It reads xmmbridge-session.json from its own folder, makes the Bridgemate session file there and opens it
# in Bridgemate Control Software. It installs nothing and changes no other files.
$ErrorActionPreference = 'Stop'

# Field types in Microsoft's DAO database library
$INT = 3; $LONG = 4; $YES = 1; $DATE = 8; $TEXT = 10

# name | type | size | default | may be empty text
function Int($n, $d = $null) { ,@($n, $INT, 0, $d, $false) }
function Yes($n, $d = 'False') { ,@($n, $YES, 0, $d, $false) }
function Txt($n, $s, $z = $true) { ,@($n, $TEXT, $s, '""', $z) }
function Dat($n) { ,@($n, $DATE, 0, $null, $false) }
function Auto($n) { ,@($n, $LONG, 0, 'AUTO', $false) }

function Get-Schema {
  $result = @(Auto 'ID') + @('Section','Table','Round','Board','PairNS','PairEW','Declarer' | ForEach-Object { Int $_ }) +
    @(Txt 'NS/EW' 2) + @(Txt 'Contract' 10) + @(Txt 'Result' 10) + @(Txt 'LeadCard' 10) + @(Txt 'Remarks' 255) + @(Dat 'DateLog') + @(Dat 'TimeLog') +
    @('Processed','Processed1','Processed2','Processed3','Processed4','Erased','ExternalUpdate' | ForEach-Object { Yes $_ }) + @(Int 'SuspiciousContract' '0')
  $log = @(Auto 'ID') + @('Section','Table','Round','Board','Counter' | ForEach-Object { Int $_ }) + @(Txt 'Direction' 2)
  $s = [ordered]@{}
  $s['Clients'] = @(Auto 'ID') + @(Txt 'Computer' 255 $false)
  $s['Session'] = @(Int 'ID') + @(Txt 'Name' 40) + @(Dat 'Date') + @(Dat 'Time') + @(Txt 'GUID' 80) + @(Int 'Status' '0') + @(Yes 'ShowInApp') + @(Yes 'PairsMoveAcrossField') + @(Yes 'EWReturnHome')
  $s['Section'] = @(Int 'ID') + @(Txt 'Letter' 3 $false) + @(Int 'Tables') + @(Int 'MissingPair' '0') + @(Int 'EWMoveBeforePlay' '0') + @(Int 'Session' '0') + @(Int 'ScoringType' '1') + @(Int 'Winners' '0')
  $s['Tables'] = @(Int 'Section') + @(Int 'Table') + @(Int 'ComputerID' '0') + @(Int 'Status' '0') + @(Int 'LogOnOff' '2') + @(Int 'CurrentRound' '0') + @(Int 'CurrentBoard' '0') + @(Int 'UpdateFromRound' '0') + @(Int 'Group' '0')
  $s['RoundData'] = @('Section','Table','Round','NSPair','EWPair','LowBoard','HighBoard' | ForEach-Object { Int $_ }) + @(Txt 'CustomBoards' 255)
  $s['ReceivedData'] = $result
  $s['IntermediateData'] = $result
  $s['PlayerNumbers'] = @(Int 'Section') + @(Int 'Table') + @(Txt 'Direction' 2) + @(Txt 'Number' 16) + @(Txt 'Name' 18) + @(Int 'Round' '0') + @(Yes 'Updated') + @(Dat 'TimeLog') + @(Yes 'Processed') + @(Int 'EntrySource' '0')
  $s['BiddingData'] = $log + @(Txt 'Bid' 10) + @(Dat 'DateLog') + @(Dat 'TimeLog') + @(Yes 'Erased')
  $s['PlayData'] = $log + @(Txt 'Card' 10) + @(Dat 'DateLog') + @(Dat 'TimeLog') + @(Yes 'Erased')
  $s['PlayerNames'] = @(Int 'ID') + @(Txt 'Name' 18) + @(Txt 'strID' 18)
  $s['PlayerNames'][0][1] = $LONG
  $s['Settings'] = @(Int 'Section' '1') + @(Yes 'ShowPercentage' 'True') + @(Yes 'BoardOrderVerification' 'True') + @(Yes 'MemberNumbers') + @(Yes 'MemberNumbersNoBlankEntry') + @(Int 'BM2ShowPlayerNames' '0') + @(Int 'BM2NameSource' '0')   # only what we control; BCS keeps its own settings for the rest
  $s
}

function Add-Table($db, $name, $fields) {
  $td = $db.CreateTableDef($name)
  foreach ($f in $fields) {
    $x = if ($f[1] -eq $TEXT) { $td.CreateField($f[0], $f[1], $f[2]) } else { $td.CreateField($f[0], $f[1]) }
    if ($f[3] -eq 'AUTO') { $x.Attributes = $x.Attributes -bor 16 }   # numbers itself
    elseif ($null -ne $f[3]) { $x.DefaultValue = $f[3] }
    if ($f[1] -eq $TEXT) { $x.AllowZeroLength = $f[4] }
    $td.Fields.Append($x)
  }
  $db.TableDefs.Append($td)
}

# PowerShell remembers the type of the first value it saves and rejects other types after it, so set the value directly.
function Set-Value($field, $value) {
  $field.GetType().InvokeMember('Value', [Reflection.BindingFlags]::SetProperty, $null, $field, [object[]]@($value.PSObject.BaseObject)) | Out-Null
}

function Add-Row($db, $name, $row) {
  $rs = $db.OpenRecordset($name)
  try { $rs.AddNew(); foreach ($k in $row.Keys) { Set-Value $rs.Fields.Item($k) $row[$k] }; $rs.Update() } finally { $rs.Close() }
}

function Add-Members($db, $members) {
  $rs = $db.OpenRecordset('PlayerNames')
  try {
    foreach ($m in $members) {
      $rs.AddNew()
      Set-Value $rs.Fields.Item('ID') ([int]$m.n)
      Set-Value $rs.Fields.Item('strID') ([string]$m.n)
      Set-Value $rs.Fields.Item('Name') $m.name.Substring(0, [Math]::Min(18, $m.name.Length)).Trim()   # Bridgemate allows 18 letters
      $rs.Update()
    }
  } finally { $rs.Close() }
}

function New-Session($dao, $path, $s) {
  $db = $dao.CreateDatabase($path, ';LANGID=0x0409;CP=1252;COUNTRY=0', 64)   # 64 = Access 2000 format
  try {
    $schema = Get-Schema
    foreach ($t in $schema.Keys) { Add-Table $db $t $schema[$t] }
    $now = Get-Date; $n = [int]$s.tables
    Add-Row $db 'Clients' ([ordered]@{ Computer = [Environment]::MachineName })
    $rs = $db.OpenRecordset('Clients'); $client = [int]$rs.Fields.Item('ID').Value; $rs.Close()
    Add-Row $db 'Session' ([ordered]@{ ID = 1; Name = $s.title.Substring(0, [Math]::Min(40, $s.title.Length)); Date = $now.Date; Time = ([datetime]'1899-12-30').Add($now.TimeOfDay); GUID = [guid]::NewGuid().ToString('N') })
    Add-Row $db 'Section' ([ordered]@{ ID = 1; Letter = 'A'; Tables = $n; Session = 1; ScoringType = 1; Winners = 1 })
    foreach ($k in 1..$n) {   # one round: every pair stays at its own table and every table plays all the boards
      Add-Row $db 'Tables' ([ordered]@{ Section = 1; Table = $k; ComputerID = $client })
      Add-Row $db 'RoundData' ([ordered]@{ Section = 1; Table = $k; Round = 1; NSPair = $k; EWPair = $n + $k; LowBoard = [int]$s.low; HighBoard = [int]$s.high })
    }
    # PlayerNumbers starts empty: players type their member numbers on the Bridgemate
    if ($s.members) { Add-Members $db $s.members }
    Add-Row $db 'Settings' ([ordered]@{ Section = 1; ShowPercentage = $false; BoardOrderVerification = $false; MemberNumbers = $true; MemberNumbersNoBlankEntry = $false; BM2ShowPlayerNames = 1; BM2NameSource = 3 })
  } finally { $db.Close() }
}

function Find-BCS {
  $roots = @(${env:ProgramFiles(x86)}, $env:ProgramFiles) | Where-Object { $_ } | Select-Object -Unique
  foreach ($r in $roots) { foreach ($d in Get-ChildItem -LiteralPath $r -Directory -Filter 'Bridgemate*' -ErrorAction SilentlyContinue) {
    $e = Get-ChildItem -LiteralPath $d.FullName -Recurse -Filter 'BMPro.exe' -ErrorAction SilentlyContinue | Select-Object -First 1; if ($e) { return $e.FullName } } }
}

function Read-Session($file) {
  if (-not (Test-Path -LiteralPath $file)) { throw 'No session found. Keep this file in the folder you chose on the scorer page, and press Save session there first.' }
  $s = [IO.File]::ReadAllText($file, [Text.Encoding]::UTF8) | ConvertFrom-Json
  $ok = $s.app -eq 'xmmbridge-scorer' -and $s.version -eq 1 -and $s.id -match '^\d{8}-\d{6}$' -and $s.title -and $s.tables -ge 1 -and $s.tables -le 4 -and $s.low -ge 1 -and $s.high -ge $s.low -and $s.high -le 999
  if (-not $ok) { throw 'The session file is not one this helper understands. Save the session again on the scorer page.' }
  $s
}

function Open-BCS($exe, $path, $switches) {
  Start-Process -FilePath $exe -ArgumentList "/f:[$path] $switches"
  if ((Read-Host "`nPress Enter once it shows section A with your tables, or type N if it doesn't") -notmatch '^[Nn]') { return }
  Read-Host 'Close Bridgemate Control Software, then press Enter to open it another way' | Out-Null
  Start-Process -FilePath $exe -ArgumentList "/f:`"$path`" $switches"
  Write-Host "If this fails too, open this file from inside Bridgemate Control Software:`n  $path"
}

function Start-Session {
  Write-Host "`nSTART BRIDGEMATE`n" -ForegroundColor Cyan
  $dir = Split-Path -Parent $env:BWS_SELF
  $s = Read-Session (Join-Path $dir 'xmmbridge-session.json')
  $path = Join-Path $dir "scores-$($s.id).bws"
  Write-Host "$($s.title): boards $($s.low) to $($s.high), $(if ($s.tables -eq 1) { 'one table (A1)' } else { "$($s.tables) tables (A1 to A$($s.tables))" })"
  if (Get-Process -Name 'BMPro' -ErrorAction SilentlyContinue) { Write-Host "`nBridgemate Control Software is already open. If this session is running, leave it. Otherwise close it and run this again." -ForegroundColor Yellow; return }
  $exe = Find-BCS

  if (Test-Path -LiteralPath $path) {
    Write-Host "`nThis session was started before, so its scores are kept." -ForegroundColor Green
    if ($exe) { Open-BCS $exe $path '/r' } else { Write-Host "Open this file from inside Bridgemate Control Software:`n  $path" }
    return
  }

  Write-Host "`nThis clears the session now on the Bridgemate server." -ForegroundColor Yellow
  if ((Read-Host 'Type Y to start') -notmatch '^[Yy]') { Write-Host 'Stopped. Nothing was changed.'; return }
  $dao = New-Object -ComObject DAO.DBEngine.36
  if ($s.members) { Write-Host "Adding $(@($s.members).Count) member names..." }
  try { New-Session $dao $path $s } catch { Remove-Item -LiteralPath $path -ErrorAction SilentlyContinue; throw }   # a half-made file must not count as a session
  Write-Host 'Session file made.' -ForegroundColor Green
  if ($exe) { Open-BCS $exe $path '/s /r' } else { Write-Host "Bridgemate Control Software was not found. Open this file from inside it:`n  $path" -ForegroundColor Yellow }
  Write-Host "`nScores will now appear on the scorer page. Keep Bridgemate Control Software open until you finish."
}

if (-not $env:BWS_NO_RUN) { try { Start-Session } catch { Write-Host "`n$($_.Exception.Message)`n`n(Details: line $($_.InvocationInfo.ScriptLineNumber))" -ForegroundColor Red } }
