$ErrorActionPreference = "Stop"

# PassGuard source-specific security patch.
# Run from the project root. Creates timestamped backups before editing.
$ProjectRoot = (Get-Location).Path
$BackendPath = Join-Path $ProjectRoot "backend\app\main.py"
$VaultPath = Join-Path $ProjectRoot "frontend\src\VaultPage.jsx"
$AppPath = Join-Path $ProjectRoot "frontend\src\App.jsx"

foreach ($path in @($BackendPath, $VaultPath, $AppPath)) {
    if (-not (Test-Path -LiteralPath $path -PathType Leaf)) {
        throw "Required source file not found: $path. Run this script from the PassGuard project root."
    }
}

function Replace-ExactOnce {
    param(
        [string]$Path,
        [string]$Before,
        [string]$After,
        [string]$Description
    )
    $original = [System.IO.File]::ReadAllText($Path)
    $newline = if ($original.Contains("`r`n")) { "`r`n" } else { "`n" }
    $content = $original.Replace("`r`n", "`n")
    $beforeNormalized = $Before.Replace("`r`n", "`n")
    $afterNormalized = $After.Replace("`r`n", "`n")
    $count = ([regex]::Matches($content, [regex]::Escape($beforeNormalized))).Count
    if ($count -ne 1) {
        throw "$Description`: expected exactly one matching source block, found $count. No files were changed by this operation."
    }
    $updated = $content.Replace($beforeNormalized, $afterNormalized).Replace("`n", $newline)
    [System.IO.File]::WriteAllText($Path, $updated, [System.Text.UTF8Encoding]::new($false))
    Write-Host "PATCHED: $Description"
}

# Read all three files before making any edits.
$backend = [System.IO.File]::ReadAllText($BackendPath)
$vault = [System.IO.File]::ReadAllText($VaultPath)
$app = [System.IO.File]::ReadAllText($AppPath)

function Test-ExactOnce {
    param([string]$Content, [string]$Block, [string]$Description)
    $normalizedContent = $Content.Replace("`r`n", "`n")
    $normalizedBlock = $Block.Replace("`r`n", "`n")
    $count = ([regex]::Matches($normalizedContent, [regex]::Escape($normalizedBlock))).Count
    if ($count -ne 1) {
        throw "$Description`: expected exactly one matching source block, found $count. No files have been changed."
    }
}

$logoutBefore = @'
    response.delete_cookie(
        key=SESSION_COOKIE,
        path="/",
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
    )

    return Response(status_code=204)
'@
$logoutAfter = @'
    response.delete_cookie(
        key=SESSION_COOKIE,
        path="/",
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="lax",
    )
    response.status_code = 204
    response.body = b""
    return response
'@

$vaultImportBefore = "import { useEffect, useState } from 'react'"
$vaultImportAfter = "import { useEffect, useRef, useState } from 'react'"
$vaultStateBefore = @'
  const [vaultKey, setVaultKey] = useState(null)
  const [entries, setEntries] = useState([])
'@
$vaultStateAfter = @'
  const [vaultKey, setVaultKey] = useState(null)
  const vaultKeyRef = useRef(null)
  const [entries, setEntries] = useState([])
'@
$loadBefore = @'
      const data = await vaultRequest('/api/vault/entries')
      const encryptedEntries = readEntriesResponse(data)
      const decryptedEntries = await Promise.all(
        encryptedEntries.map(async (item) => {
          const value = await decryptVaultValue(key, item.encrypted_data, item.iv)
          return { id: item.id, ...value, created_at: item.created_at, updated_at: item.updated_at }
        }),
      )
      setEntries(decryptedEntries)
    } catch (err) {
      setEntries([])
      setError(err.message || 'Could not decrypt the saved vault entries.')
      throw err
    } finally {
      setLoadingEntries(false)
    }
'@
$loadAfter = @'
      const data = await vaultRequest('/api/vault/entries')
      if (vaultKeyRef.current !== key) return
      const encryptedEntries = readEntriesResponse(data)
      const decryptedEntries = await Promise.all(
        encryptedEntries.map(async (item) => {
          const value = await decryptVaultValue(key, item.encrypted_data, item.iv)
          return { id: item.id, ...value, created_at: item.created_at, updated_at: item.updated_at }
        }),
      )
      if (vaultKeyRef.current !== key) return
      setEntries(decryptedEntries)
    } catch (err) {
      if (vaultKeyRef.current !== key) return
      setEntries([])
      setError(err.message || 'Could not decrypt the saved vault entries.')
      throw err
    } finally {
      if (vaultKeyRef.current === key) setLoadingEntries(false)
    }
'@
$createKeyBefore = @'
      setVaultStatus({ configured: true, salt, kdf_params: getKdfParams(), encrypted_check: check.encrypted_data, check_iv: check.iv, key_version: 1 })
      setVaultKey(key)
'@
$createKeyAfter = @'
      setVaultStatus({ configured: true, salt, kdf_params: getKdfParams(), encrypted_check: check.encrypted_data, check_iv: check.iv, key_version: 1 })
      vaultKeyRef.current = key
      setVaultKey(key)
'@
$unlockKeyBefore = @'
      setVaultKey(key)
      setMasterPassword('')
      await loadEntries(key)
'@
$unlockKeyAfter = @'
      vaultKeyRef.current = key
      setVaultKey(key)
      setMasterPassword('')
      await loadEntries(key)
'@
$lockBefore = @'
  function lockVault() {
    setVaultKey(null)
    setEntries([])
'@
$lockAfter = @'
  function lockVault() {
    vaultKeyRef.current = null
    setVaultKey(null)
    setEntries([])
    setLoadingEntries(false)
'@

# Avoid exposing one-time email action tokens in browser history/address bar.
$urlEffectBefore = @'
  useEffect(() => {
    if (initialMode !== 'verify') return
'@
$urlEffectAfter = @'
  useEffect(() => {
    if (initialMode === 'verify' || initialMode === 'reset') {
      window.history.replaceState(window.history.state, '', initialPath)
    }
  }, [initialMode, initialPath])

  useEffect(() => {
    if (initialMode !== 'verify') return
'@

Test-ExactOnce $backend $logoutBefore "Logout response block"
Test-ExactOnce $vault $vaultImportBefore "Vault React import"
Test-ExactOnce $vault $vaultStateBefore "Vault key state"
Test-ExactOnce $vault $loadBefore "Vault asynchronous entry loader"
Test-ExactOnce $vault $createKeyBefore "Vault creation key assignment"
Test-ExactOnce $vault $unlockKeyBefore "Vault unlock key assignment"
Test-ExactOnce $vault $lockBefore "Vault lock function"
Test-ExactOnce $app $urlEffectBefore "Email token URL cleanup insertion point"

$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupMap = @(
    @($BackendPath, "$BackendPath.backup_security_patch_$stamp"),
    @($VaultPath, "$VaultPath.backup_security_patch_$stamp"),
    @($AppPath, "$AppPath.backup_security_patch_$stamp")
)
foreach ($item in $backupMap) {
    Copy-Item -LiteralPath $item[0] -Destination $item[1] -ErrorAction Stop
    Write-Host "BACKUP: $($item[1])"
}

try {
    Replace-ExactOnce -Path $BackendPath -Before $logoutBefore -After $logoutAfter -Description "Logout returns the response carrying the cookie deletion header"
    Replace-ExactOnce -Path $VaultPath -Before $vaultImportBefore -After $vaultImportAfter -Description "Import useRef for Vault key lifecycle guard"
    Replace-ExactOnce -Path $VaultPath -Before $vaultStateBefore -After $vaultStateAfter -Description "Track the active Vault key in a ref"
    Replace-ExactOnce -Path $VaultPath -Before $loadBefore -After $loadAfter -Description "Prevent stale async decryption from restoring entries after lock"
    Replace-ExactOnce -Path $VaultPath -Before $createKeyBefore -After $createKeyAfter -Description "Register Vault key after creation"
    Replace-ExactOnce -Path $VaultPath -Before $unlockKeyBefore -After $unlockKeyAfter -Description "Register Vault key after unlock"
    Replace-ExactOnce -Path $VaultPath -Before $lockBefore -After $lockAfter -Description "Invalidate pending Vault loads immediately on lock"
    Replace-ExactOnce -Path $AppPath -Before $urlEffectBefore -After $urlEffectAfter -Description "Remove one-time email tokens from the address bar"
} catch {
    Write-Error "Patch stopped. Backups were preserved. Review the files before retrying. Details: $_"
    throw
}

Write-Host ""
Write-Host "PATCH COMPLETE. Backups are saved beside the three modified source files."
Write-Host "Next, run the validation commands provided separately."
