$ErrorActionPreference='Stop'
$repo=Split-Path -Parent $PSScriptRoot
. (Join-Path $PSScriptRoot 'python_environment.ps1')
$python=Get-TutorPython $repo
$logs=Join-Path $repo 'data\logs'
New-Item -ItemType Directory -Force -Path $logs | Out-Null
$children=@()
try {
 foreach($entry in @(@('A',8000),@('B',8001),@('C',8002))){
  $label=$entry[0];$port=$entry[1]
  $listener=Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach($serverId in ($listener.OwningProcess | Select-Object -Unique)){
   if(-not $serverId){continue}
   $process=Get-CimInstance Win32_Process -Filter "ProcessId=$serverId"
   if($process.CommandLine -notmatch 'uvicorn\s+backend\.app\.main:app|scripts[\\/]serve_group\.py'){throw "Port $port belongs to another app; it was left running."}
   Stop-Process -Id $serverId
   Wait-Process -Id $serverId -Timeout 10 -ErrorAction SilentlyContinue
  }
  $children+=Start-Process -FilePath $python -ArgumentList 'scripts/serve_group.py','--group',$label,'--port',$port -WorkingDirectory $repo -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logs "group-$label.out.log") -RedirectStandardError (Join-Path $logs "group-$label.err.log") -PassThru
  Write-Host "Group $label started on port $port"
 }
 Get-NetIPConfiguration | Where-Object {$_.IPv4DefaultGateway -and $_.IPv4Address} | ForEach-Object {
  $ip=$_.IPv4Address.IPAddress
  Write-Host "4 phones: http://${ip}:8000   |   3 phones: http://${ip}:8001   |   3 phones: http://${ip}:8002"
 }
 Write-Host 'Keep this window open. Each group retains its own account quota; no cross-account retry.'
 while($true){foreach($child in $children){if($child.HasExited){throw 'A pilot server stopped. Read data/logs/group-*.err.log.'}};Start-Sleep -Seconds 2}
} finally {foreach($child in $children){if(-not $child.HasExited){Stop-Process -Id $child.Id -ErrorAction SilentlyContinue}}}
