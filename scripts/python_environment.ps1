# Prefer the original environment; use the repaired local environment if its
# base interpreter was removed. Do not accept a python.exe that cannot start.
function Get-TutorPython([string]$Repo) {
    foreach ($relative in @('.venv\Scripts\python.exe', '.venv-retrieval\Scripts\python.exe')) {
        $candidate = Join-Path $Repo $relative
        if (-not (Test-Path -LiteralPath $candidate)) { continue }
        try {
            $version = & $candidate -c 'import sys; print(sys.version_info.major)' 2>$null
            if ($LASTEXITCODE -eq 0 -and $version -eq '3') { return $candidate }
        } catch { }
    }
    return (Join-Path $Repo '.venv\Scripts\python.exe')
}
