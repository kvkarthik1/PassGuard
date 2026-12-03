import { useEffect, useRef, useState } from 'react'
import {
  KeyRound,
  ShieldCheck,
  LockKeyhole,
  Plus,
  Search,
  Eye,
  EyeOff,
  Copy,
  Pencil,
  Trash2,
  LogOut,
  X,
  Check,
  AlertTriangle,
  Globe,
  UserRound,
  FileText,
} from 'lucide-react'
import {
  createVaultCheck,
  createVaultSalt,
  deriveVaultKey,
  getKdfParams,
  verifyVaultKey,
  encryptVaultValue,
  decryptVaultValue,
} from './vaultCrypto'
import './VaultPage.css'

const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'

async function vaultRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  })

  const data = response.status === 204
    ? null
    : await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data?.detail || 'The Password Vault request failed.')
  }

  return data
}

function readEntriesResponse(data) {
  if (Array.isArray(data)) return data
  if (Array.isArray(data?.entries)) return data.entries
  return []
}

export default function VaultPage() {
  const [vaultStatus, setVaultStatus] = useState(null)
  const [checkingStatus, setCheckingStatus] = useState(true)
  const [vaultKey, setVaultKey] = useState(null)
  const vaultKeyRef = useRef(null)
  const [entries, setEntries] = useState([])
  const [loadingEntries, setLoadingEntries] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [masterPassword, setMasterPassword] = useState('')
  const [confirmMasterPassword, setConfirmMasterPassword] = useState('')
  const [showMasterPassword, setShowMasterPassword] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')
  const [showEntryForm, setShowEntryForm] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [visiblePasswords, setVisiblePasswords] = useState({})
  const [form, setForm] = useState({
    site: '',
    username: '',
    password: '',
    notes: '',
  })

  useEffect(() => {
    let mounted = true

    vaultRequest('/api/vault/status')
      .then((data) => {
        if (mounted) setVaultStatus(data)
      })
      .catch((err) => {
        if (mounted) setError(err.message)
      })
      .finally(() => {
        if (mounted) setCheckingStatus(false)
      })

    return () => {
      mounted = false
    }
  }, [])

  async function loadEntries(key) {
    setLoadingEntries(true)
    setError('')

    try {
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
  }

  function resetEntryForm() {
    setForm({ site: '', username: '', password: '', notes: '' })
    setEditingId(null)
    setShowEntryForm(false)
  }

  async function handleCreateVault(event) {
    event.preventDefault()
    setError('')
    setNotice('')

    if (masterPassword.length < 12) {
      setError('Choose a Master Password with at least 12 characters.')
      return
    }
    if (masterPassword !== confirmMasterPassword) {
      setError('The Master Password confirmation does not match.')
      return
    }

    setBusy(true)
    try {
      const salt = createVaultSalt()
      const key = await deriveVaultKey(masterPassword, salt)
      const check = await createVaultCheck(key)

      await vaultRequest('/api/vault/setup', {
        method: 'POST',
        body: JSON.stringify({
          salt,
          kdf_params: getKdfParams(),
          encrypted_check: check.encrypted_data,
          check_iv: check.iv,
        }),
      })

      setVaultStatus({ configured: true, salt, kdf_params: getKdfParams(), encrypted_check: check.encrypted_data, check_iv: check.iv, key_version: 1 })
      vaultKeyRef.current = key
      setVaultKey(key)
      setMasterPassword('')
      setConfirmMasterPassword('')
      setNotice('Your encrypted vault has been created. Save your Master Password safely; it cannot be reset.')
      await loadEntries(key)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function handleUnlockVault(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)

    try {
      const key = await deriveVaultKey(masterPassword, vaultStatus.salt)
      const valid = await verifyVaultKey(key, vaultStatus.encrypted_check, vaultStatus.check_iv)

      if (!valid) {
        setError('Incorrect Master Password. Your vault has not been unlocked.')
        setMasterPassword('')
        return
      }

      vaultKeyRef.current = key
      setVaultKey(key)
      setMasterPassword('')
      await loadEntries(key)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function lockVault() {
    vaultKeyRef.current = null
    setVaultKey(null)
    setEntries([])
    setLoadingEntries(false)
    setVisiblePasswords({})
    resetEntryForm()
    setSearchTerm('')
    setNotice('Vault locked.')
    setError('')
  }

  function beginAddEntry() {
    setForm({ site: '', username: '', password: '', notes: '' })
    setEditingId(null)
    setShowEntryForm(true)
    setError('')
  }

  function beginEditEntry(entry) {
    setForm({
      site: entry.site || '',
      username: entry.username || '',
      password: entry.password || '',
      notes: entry.notes || '',
    })
    setEditingId(entry.id)
    setShowEntryForm(true)
    setError('')
  }

  async function saveEntry(event) {
    event.preventDefault()
    if (!vaultKey) return

    setBusy(true)
    setError('')
    setNotice('')

    try {
      const encrypted = await encryptVaultValue(vaultKey, {
        site: form.site.trim(),
        username: form.username.trim(),
        password: form.password,
        notes: form.notes.trim(),
      })

      if (editingId !== null) {
        await vaultRequest(`/api/vault/entries/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(encrypted),
        })
        setNotice('Vault entry updated.')
      } else {
        await vaultRequest('/api/vault/entries', {
          method: 'POST',
          body: JSON.stringify(encrypted),
        })
        setNotice('Vault entry saved securely.')
      }

      await loadEntries(vaultKey)
      resetEntryForm()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function deleteEntry(entry) {
    if (!window.confirm(`Delete the saved credentials for "${entry.site}"? This cannot be undone.`)) return

    setError('')
    setNotice('')
    try {
      await vaultRequest(`/api/vault/entries/${entry.id}`, { method: 'DELETE' })
      setEntries((current) => current.filter((item) => item.id !== entry.id))
      setNotice('Vault entry deleted.')
    } catch (err) {
      setError(err.message)
    }
  }

  async function copyValue(value, label) {
    try {
      await navigator.clipboard.writeText(value || '')
      setNotice(`${label} copied to clipboard.`)
    } catch {
      setError('Clipboard access was blocked. Copy the value manually.')
    }
  }

  const filteredEntries = entries.filter((entry) => {
    const search = searchTerm.trim().toLowerCase()
    return !search ||
      (entry.site || '').toLowerCase().includes(search) ||
      (entry.username || '').toLowerCase().includes(search) ||
      (entry.notes || '').toLowerCase().includes(search)
  })

  if (checkingStatus) {
    return (
      <div className="vault-page">
        <div className="vault-loading"><span className="vault-spinner" /> Checking your encrypted vault…</div>
      </div>
    )
  }

  if (!vaultStatus) {
    return (
      <div className="vault-page">
        <div className="vault-message-card">
          <AlertTriangle size={28} />
          <h2>Vault service unavailable</h2>
          <p>{error || 'PassGuard could not check the vault status. Confirm that the backend is running and sign in again.'}</p>
          <button type="button" className="vault-secondary-button" onClick={() => window.location.reload()}>Retry</button>
        </div>
      </div>
    )
  }

  if (!vaultKey) {
    const isConfigured = vaultStatus.configured === true

    return (
      <div className="vault-page">
        <div className="vault-hero">
          <div className="vault-hero-icon"><KeyRound size={27} /></div>
          <div>
            <span className="vault-eyebrow">PRIVATE CREDENTIAL STORAGE</span>
            <h2>{isConfigured ? 'Unlock your Password Vault' : 'Create your Password Vault'}</h2>
            <p>{isConfigured
              ? 'Enter your separate Master Password to decrypt your saved credentials in this browser.'
              : 'Set a separate Master Password. Your credentials are encrypted in your browser before they are sent to PassGuard.'}</p>
          </div>
        </div>

        <div className="vault-security-strip">
          <ShieldCheck size={19} />
          <span><strong>Client-side encryption</strong> · AES-256-GCM with an Argon2id-derived key</span>
        </div>

        <form className="vault-lock-card" onSubmit={isConfigured ? handleUnlockVault : handleCreateVault}>
          <div className="vault-lock-heading">
            <LockKeyhole size={22} />
            <div>
              <h3>{isConfigured ? 'Master Password' : 'Choose a Master Password'}</h3>
              <p>This is separate from your PassGuard account password.</p>
            </div>
          </div>

          <label htmlFor="vault-master-password">{isConfigured ? 'Master Password' : 'New Master Password'}</label>
          <div className="vault-password-input">
            <input
              id="vault-master-password"
              type={showMasterPassword ? 'text' : 'password'}
              autoComplete="off"
              value={masterPassword}
              onChange={(event) => setMasterPassword(event.target.value)}
              placeholder="Enter at least 12 characters"
              minLength={12}
              required
            />
            <button type="button" onClick={() => setShowMasterPassword((value) => !value)} aria-label={showMasterPassword ? 'Hide Master Password' : 'Show Master Password'}>
              {showMasterPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {!isConfigured && (
            <>
              <label htmlFor="vault-confirm-master-password">Confirm Master Password</label>
              <input
                id="vault-confirm-master-password"
                className="vault-plain-input"
                type="password"
                autoComplete="new-password"
                value={confirmMasterPassword}
                onChange={(event) => setConfirmMasterPassword(event.target.value)}
                placeholder="Re-enter your Master Password"
                minLength={12}
                required
              />
              <p className="vault-field-hint">Use a long, unique passphrase that you do not use for any other account.</p>
            </>
          )}

          {error && <div className="vault-error" role="alert">{error}</div>}
          {notice && <div className="vault-notice" role="status">{notice}</div>}

          <button className="vault-primary-button" type="submit" disabled={busy || masterPassword.length < 12}>
            <LockKeyhole size={17} />
            {busy ? 'Working…' : isConfigured ? 'Unlock Vault' : 'Create Encrypted Vault'}
          </button>
        </form>

        <div className="vault-warning">
          <AlertTriangle size={19} />
          <p><strong>Important:</strong> Your Master Password is not stored by PassGuard. If you forget it, your encrypted entries cannot be recovered. There is no password reset or recovery key in this version.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="vault-page">
      <div className="vault-hero vault-unlocked-hero">
        <div className="vault-hero-icon"><KeyRound size={27} /></div>
        <div>
          <span className="vault-eyebrow">ENCRYPTED CREDENTIALS</span>
          <h2>Password Vault</h2>
          <p>Your entries are decrypted locally while the vault is unlocked.</p>
        </div>
        <button type="button" className="vault-lock-button" onClick={lockVault}><LogOut size={16} /> Lock Vault</button>
      </div>

      <div className="vault-toolbar">
        <div className="vault-search">
          <Search size={18} />
          <input value={searchTerm} onChange={(event) => setSearchTerm(event.target.value)} placeholder="Search websites or usernames…" aria-label="Search vault entries" />
        </div>
        <button type="button" className="vault-primary-button vault-add-button" onClick={beginAddEntry}><Plus size={18} /> Add Credential</button>
      </div>

      {error && <div className="vault-error vault-inline-message" role="alert">{error}</div>}
      {notice && <div className="vault-notice vault-inline-message" role="status"><Check size={15} /> {notice}</div>}

      {showEntryForm && (
        <form className="vault-entry-form" onSubmit={saveEntry}>
          <div className="vault-form-heading">
            <div><h3>{editingId !== null ? 'Edit credential' : 'Add a credential'}</h3><p>Fields are encrypted before being sent to the server.</p></div>
            <button type="button" className="vault-icon-button" onClick={resetEntryForm} aria-label="Close form"><X size={19} /></button>
          </div>
          <div className="vault-form-grid">
            <div><label htmlFor="vault-site">Website / App name</label><input id="vault-site" value={form.site} onChange={(event) => setForm({ ...form, site: event.target.value })} placeholder="e.g. GitHub" maxLength={120} required /></div>
            <div><label htmlFor="vault-username">Username / Email</label><input id="vault-username" value={form.username} onChange={(event) => setForm({ ...form, username: event.target.value })} placeholder="you@example.com" maxLength={254} /></div>
            <div className="vault-form-wide"><label htmlFor="vault-entry-password">Password</label><input id="vault-entry-password" type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Enter the account password" maxLength={2000} required /></div>
            <div className="vault-form-wide"><label htmlFor="vault-notes">Notes (optional)</label><textarea id="vault-notes" value={form.notes} onChange={(event) => setForm({ ...form, notes: event.target.value })} placeholder="Optional details…" rows={3} maxLength={2000} /></div>
          </div>
          <div className="vault-form-actions">
            <button type="button" className="vault-secondary-button" onClick={resetEntryForm}>Cancel</button>
            <button type="submit" className="vault-primary-button" disabled={busy || !form.site.trim() || !form.password}>{busy ? 'Saving…' : editingId !== null ? 'Update Credential' : 'Save Credential'}</button>
          </div>
        </form>
      )}

      {loadingEntries ? (
        <div className="vault-loading"><span className="vault-spinner" /> Decrypting your entries…</div>
      ) : filteredEntries.length === 0 ? (
        <div className="vault-empty">
          <div className="vault-empty-icon"><KeyRound size={30} /></div>
          <h3>{entries.length === 0 ? 'Your vault is empty' : 'No matching credentials'}</h3>
          <p>{entries.length === 0 ? 'Save your first website or app credential. The secret fields are encrypted in your browser.' : 'Try another website name, username or note.'}</p>
          {entries.length === 0 && <button type="button" className="vault-primary-button" onClick={beginAddEntry}><Plus size={17} /> Add your first credential</button>}
        </div>
      ) : (
        <div className="vault-entry-list">
          {filteredEntries.map((entry) => (
            <article className="vault-entry-card" key={entry.id}>
              <div className="vault-entry-top">
                <div className="vault-site-icon"><Globe size={20} /></div>
                <div className="vault-entry-title"><h3>{entry.site}</h3><span>{entry.username || 'No username saved'}</span></div>
                <div className="vault-entry-actions">
                  <button type="button" className="vault-icon-button" title="Edit credential" onClick={() => beginEditEntry(entry)}><Pencil size={17} /></button>
                  <button type="button" className="vault-icon-button vault-delete-button" title="Delete credential" onClick={() => deleteEntry(entry)}><Trash2 size={17} /></button>
                </div>
              </div>
              <div className="vault-secret-row">
                <span>Password</span>
                <code>{visiblePasswords[entry.id] ? entry.password : '••••••••••••'}</code>
                <button type="button" className="vault-icon-button" title={visiblePasswords[entry.id] ? 'Hide password' : 'Show password'} onClick={() => setVisiblePasswords((current) => ({ ...current, [entry.id]: !current[entry.id] }))}>{visiblePasswords[entry.id] ? <EyeOff size={17} /> : <Eye size={17} />}</button>
                <button type="button" className="vault-icon-button" title="Copy password" onClick={() => copyValue(entry.password, 'Password')}><Copy size={16} /></button>
              </div>
              {entry.notes && <div className="vault-entry-notes"><FileText size={15} /><span>{entry.notes}</span></div>}
              {entry.username && <button type="button" className="vault-copy-username" onClick={() => copyValue(entry.username, 'Username')}><UserRound size={14} /> Copy username</button>}
            </article>
          ))}
        </div>
      )}

      <div className="vault-footer-note"><ShieldCheck size={16} /><span>Encrypted data is stored on the server. The Master Password and decrypted credentials are not sent to the API.</span></div>
    </div>
  )
}
