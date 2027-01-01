# Installs the latest Xora release for the current user. No administrator rights are used,
# and no Windows security setting is changed.
#   irm https://raw.githubusercontent.com/spac3d3v/Xora/main/install.ps1 | iex
& {
    $ErrorActionPreference = 'Stop'
    $ProgressPreference = 'SilentlyContinue'
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

    Write-Host 'Looking for the latest Xora release...'
    $release = Invoke-RestMethod 'https://api.github.com/repos/spac3d3v/Xora/releases/latest'
    $asset = $release.assets | Where-Object { $_.name -like '*_x64-setup.exe' } | Select-Object -First 1
    if (-not $asset) { throw 'The latest release has no Windows installer.' }
    if ($asset.digest -notlike 'sha256:*') { throw 'GitHub gave no fingerprint for the installer, so nothing was installed.' }

    $folder = Join-Path ([IO.Path]::GetTempPath()) ('xora-' + [guid]::NewGuid())
    New-Item -ItemType Directory $folder | Out-Null
    try {
        $setup = Join-Path $folder $asset.name
        Write-Host "Downloading $($asset.name)..."
        Invoke-WebRequest $asset.browser_download_url -OutFile $setup -UseBasicParsing
        $hash = (Get-FileHash $setup -Algorithm SHA256).Hash
        if ("sha256:$hash" -ne $asset.digest) { throw 'The download does not match the release fingerprint, so nothing was installed.' }

        Write-Host 'Installing...'
        $installer = Start-Process $setup -ArgumentList '/S' -PassThru -Wait
        if ($installer.ExitCode -ne 0) { throw "The installer stopped with code $($installer.ExitCode)." }
    }
    finally {
        Remove-Item $folder -Recurse -Force -ErrorAction SilentlyContinue
    }

    $app = Join-Path $env:LOCALAPPDATA 'Xora\xora.exe'
    if (-not (Test-Path $app)) { throw 'The installer finished but Xora was not found.' }
    Write-Host "Xora $($release.tag_name) is installed. Starting it..."
    Start-Process $app
}
