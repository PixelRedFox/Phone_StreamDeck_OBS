# Windows media helper for StreamDeck server.
# Reads one JSON request per line on stdin, writes one JSON response per line on stdout.
# Uses System Media Transport Controls (SMTC) so Spotify / YouTube Music / browser tabs
# can be controlled individually; falls back to virtual media keys.

$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class DeckKeys {
    [DllImport("user32.dll")]
    static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
    public static void Press(byte vk) {
        keybd_event(vk, 0, 1, UIntPtr.Zero);       // KEYEVENTF_EXTENDEDKEY
        keybd_event(vk, 0, 1 | 2, UIntPtr.Zero);   // + KEYEVENTF_KEYUP
    }
}
'@

$keys = @{
    playpause = 0xB3; next = 0xB0; prev = 0xB1; stop = 0xB2
    mute = 0xAD; voldown = 0xAE; volup = 0xAF
}

function Await($op, [Type]$type) {
    $task = $script:asTask.MakeGenericMethod($type).Invoke($null, @($op))
    if (-not $task.Wait(5000)) { throw 'timeout' }
    $task.Result
}

$mgr = $null
$mgrError = $null
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $script:asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() |
        Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } |
        Select-Object -First 1
    [void][Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
    $mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
} catch {
    $mgrError = $_.Exception.Message
}

function Press-Key($name) {
    if (-not $keys.ContainsKey($name)) { throw "unknown key: $name" }
    [DeckKeys]::Press([byte]$keys[$name])
}

function Get-Sessions {
    $list = @()
    if (-not $mgr) { return ,$list }
    $current = $mgr.GetCurrentSession()
    $currentApp = if ($current) { $current.SourceAppUserModelId } else { $null }
    foreach ($s in $mgr.GetSessions()) {
        $title = ''; $artist = ''
        try {
            $p = Await ($s.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
            $title = $p.Title; $artist = $p.Artist
        } catch {}
        $list += [pscustomobject]@{
            app     = $s.SourceAppUserModelId
            title   = $title
            artist  = $artist
            status  = [string]$s.GetPlaybackInfo().PlaybackStatus
            current = ($s.SourceAppUserModelId -eq $currentApp)
        }
    }
    return ,$list
}

function Invoke-Control($command, $app, $index) {
    $target = $null
    if ($mgr) {
        if ($app) {
            $found = @($mgr.GetSessions() | Where-Object { $_.SourceAppUserModelId.IndexOf($app, [StringComparison]::OrdinalIgnoreCase) -ge 0 })
            $i = [int]$index
            if ($found.Count -gt $i) { $target = $found[$i] }
        } else {
            $target = $mgr.GetCurrentSession()
        }
    }
    if (-not $target) {
        if ($app) { throw 'not_found' }
        # Окремих клавіш play/pause немає — лише перемикач
        Press-Key $(if ($command -in 'play', 'pause') { 'playpause' } else { $command })
        return $true
    }
    $op = switch ($command) {
        'playpause' { $target.TryTogglePlayPauseAsync() }
        'play'      { $target.TryPlayAsync() }
        'pause'     { $target.TryPauseAsync() }
        'next'      { $target.TrySkipNextAsync() }
        'prev'      { $target.TrySkipPreviousAsync() }
        'stop'      { $target.TryStopAsync() }
        default     { throw "unknown command: $command" }
    }
    return (Await $op ([bool]))
}

while ($null -ne ($line = [Console]::In.ReadLine())) {
    $res = @{}
    try {
        $req = $line | ConvertFrom-Json
        $res.id = $req.id
        switch ($req.op) {
            'list'    { $res.available = [bool]$mgr; $res.smtcError = $mgrError; $res.sessions = Get-Sessions }
            'key'     { Press-Key $req.key; $res.ok = $true }
            'control' { $res.ok = Invoke-Control $req.command $req.app $req.index }
            default   { throw "unknown op: $($req.op)" }
        }
    } catch {
        $res.error = $_.Exception.Message
    }
    [Console]::Out.WriteLine(($res | ConvertTo-Json -Compress -Depth 5))
    [Console]::Out.Flush()
}
