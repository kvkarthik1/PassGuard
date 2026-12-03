
import { useCallback, useEffect, useRef, useState } from 'react'

import {
  Eye,
  EyeOff,
  Check,
  X,
  ShieldCheck,
  LayoutDashboard,
  LockKeyhole,
  History,
  Settings,
  CircleHelp,
  Bell,
  Shield,
  Activity,
  Fingerprint,
  ArrowUpRight,
  Trash2,
  RotateCcw,
  KeyRound,
  Info,
  UserRound,
  Users,
  LogOut,
  ChevronDown,
  UserPlus,
  UserCheck,
  UserX,
  Pencil,
  AlertTriangle,
  CheckCircle2,
  Lightbulb,
  Download,
  Shuffle,
  ChevronLeft,
  ChevronRight,
  List,
  Search,

  Terminal,
  Sun,
  Moon,
} from 'lucide-react'

import './App.css'
import PasswordCrackEstimator from './PasswordCrackEstimator'
import VaultPage from './VaultPage'
import CrunchCenter from './CrunchCenter'

// ==========================================
// SIDEBAR
// ==========================================

function Sidebar({ activePage, onNavigate, currentUser }) {
 const workspaceItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'analyzer', label: 'Password Analyzer', icon: LockKeyhole },
  { id: 'generator', label: 'Password Generator', icon: ShieldCheck },
  { id: 'history', label: 'Analysis History', icon: History },
  { id: 'vault', label: 'Password Vault', icon: KeyRound },
]

  const preferenceItems = [
    { id: 'profile', label: 'My Profile', icon: UserRound },
    ...(currentUser?.role === 'admin' ? [{ id: 'users', label: 'User Maintenance', icon: Users }] : []),
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'reset', label: 'Reset Data', icon: RotateCcw },
    { id: 'help', label: 'Help & Support', icon: CircleHelp },
  ]

  function renderNavigation(items) {
    return items.map((item) => {
      const Icon = item.icon

      return (
        <button
          key={item.id}
          type="button"
          className={`nav-item ${activePage === item.id ? 'active' : ''}`}
          onClick={() => onNavigate(item.id)}
        >
          <Icon size={19} />
          {item.label}
        </button>
      )
    })
  }

  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-icon">
          <ShieldCheck size={25} />
        </div>
        <div>
          <h2>PassGuard</h2>
          <span>SECURITY CENTER</span>
        </div>
      </div>

      <div className="nav-label">WORKSPACE</div>
      <nav className="navigation">
        {renderNavigation(workspaceItems)}
      </nav>

      <div className="nav-label tools-label">PREFERENCES</div>
      <nav className="navigation">
        {renderNavigation(preferenceItems)}
      </nav>

      <div className="sidebar-bottom">
        <div className="sidebar-security">
          <Shield size={21} />
          <div>
            <strong>Your security matters</strong>
            <span>Passwords are not stored.</span>
          </div>
        </div>

        <span className="version">PASSGUARD • VERSION 1.0</span>
      </div>
    </aside>
  )
}

function ThemeControl({ theme, onThemeChange, compact = false }) {
  return (
    <div className={`theme-control ${compact ? 'theme-control-compact' : ''}`} role="group" aria-label="Color theme">
      <button
        type="button"
        className={`theme-option ${theme === 'light' ? 'selected' : ''}`}
        aria-pressed={theme === 'light'}
        onClick={() => onThemeChange('light')}
      >
        <Sun size={16} />
        <span>Light</span>
      </button>
      <button
        type="button"
        className={`theme-option ${theme === 'dark' ? 'selected' : ''}`}
        aria-pressed={theme === 'dark'}
        onClick={() => onThemeChange('dark')}
      >
        <Moon size={16} />
        <span>Dark</span>
      </button>
    </div>
  )
}

// ==========================================
// HEADER
// ==========================================

function Header({ activePage, currentUser, onLogout, onNavigate, theme, onThemeChange }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef(null)

  useEffect(() => {
    if (!menuOpen) return

    function handleOutsidePointer(event) {
      if (!menuRef.current?.contains(event.target)) {
        setMenuOpen(false)
      }
    }

    function handleEscape(event) {
      if (event.key === 'Escape') {
        setMenuOpen(false)
      }
    }

    document.addEventListener('pointerdown', handleOutsidePointer)
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointer)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [menuOpen])
 const pageTitles = {
  dashboard: 'Security Dashboard',
  analyzer: 'Password Analyzer',
  generator: 'Password Generator',
  history: 'Analysis History',
  settings: 'Settings',
  reset: 'Reset Data',
  help: 'Help & Support',
  profile: 'My Profile',
  users: 'User Maintenance',
  vault: 'Password Vault',
}
  async function handleLogout() {
    setMenuOpen(false)
    await onLogout()
  }

  return (
    <header className="topbar">
      <div>
        <span className="breadcrumb">Workspace / {pageTitles[activePage]}</span>
        <h1>{pageTitles[activePage]}</h1>
      </div>
      <div className="header-actions">
        <div className="system-status"><span className="status-dot"></span>PassGuard active</div>
        <button className="icon-button" type="button" aria-label="Notifications" title="Notifications"><Bell size={19} /></button>
        <div className="profile-menu-wrap" ref={menuRef}>
          <button className={`profile profile-trigger ${menuOpen ? 'profile-open' : ''}`} type="button"
            aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((v) => !v)}>
            <div className="profile-avatar">{(currentUser?.display_name || currentUser?.username || 'PG').slice(0, 2).toUpperCase()}</div>
            <div className="profile-info"><strong>{currentUser?.display_name || currentUser?.username || 'Security User'}</strong>
              <span>{currentUser?.role === 'admin' ? 'Administrator Workspace' : 'Personal Workspace'}</span></div>
            <ChevronDown size={16} className={`profile-chevron ${menuOpen ? 'rotated' : ''}`} />
          </button>
          {menuOpen && <div className="profile-dropdown" role="menu">
            <div className="profile-dropdown-user"><strong>{currentUser?.display_name || currentUser?.username}</strong><span>@{currentUser?.username} · {currentUser?.role}</span></div>
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onNavigate('profile') }}><UserRound size={17}/>My Profile</button>
            <button type="button" role="menuitem" onClick={() => { setMenuOpen(false); onNavigate('settings') }}><Settings size={17}/>Account Settings</button>
            <div className="profile-theme-section">
              <span className="profile-theme-label">APPEARANCE</span>
              <ThemeControl theme={theme} onThemeChange={onThemeChange} compact />
            </div>
            <div className="profile-dropdown-divider" />
            <button type="button" role="menuitem" className="dropdown-logout" onClick={handleLogout}><LogOut size={17}/>Logout</button>
          </div>}
        </div>
      </div>
    </header>
  )
}

// ==========================================
// PASSWORD ANALYZER
// ==========================================

function PasswordAnalyzer({ minLength, onAnalyze }) {
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [assessment, setAssessment] = useState(null)
  const checks = [
    {
      label: `Minimum ${minLength} characters`,
      passed: password.length >= minLength,
      title: 'Increase your password length',
      detail: `Your password should contain at least ${minLength} characters to meet this application's configured minimum.`,
      action: `Create a longer password or passphrase. Aim for 16 or more characters where practical.`,
    },
    {
      label: 'Uppercase letters (A-Z)',
      passed: /[A-Z]/.test(password),
      title: 'Add an uppercase letter',
      detail: 'The current checklist did not find an uppercase English letter.',
      action: 'If you keep this character policy, include one or more capital letters from A to Z.',
    },
    {
      label: 'Lowercase letters (a-z)',
      passed: /[a-z]/.test(password),
      title: 'Add a lowercase letter',
      detail: 'The current checklist did not find a lowercase English letter.',
      action: 'Include one or more lowercase letters from a to z.',
    },
    {
      label: 'Numbers (0-9)',
      passed: /[0-9]/.test(password),
      title: 'Include a number',
      detail: 'The current checklist did not find a numeric digit.',
      action: 'Include a digit from 0 to 9, without relying on predictable substitutions.',
    },
    {
      label: 'Special characters (!@#$...)',
      passed: /[^A-Za-z0-9]/.test(password),
      title: 'Include a special character',
      detail: 'The current checklist did not find a character outside letters and numbers.',
      action: 'Consider a supported symbol such as !, @, #, $, or %.',
    },
  ]

  const passedCount = checks.filter((check) => check.passed).length
  const score = password.length > 0 ? passedCount * 20 : 0

  const strength =
    score <= 20 ? 'Weak'
      : score <= 60 ? 'Moderate'
        : score <= 80 ? 'Strong'
          : 'Very Strong'

  const lengthRecommendation =
    password.length < minLength
      ? `Too short — minimum ${minLength} characters required`
      : password.length < 12
        ? 'Acceptable length — consider using 12 or more characters'
        : password.length < 16
          ? 'Good password length'
          : password.length < 20
            ? 'Strong password length'
            : 'Excellent password length'

  const reportFailedChecks = assessment?.checks.filter((check) => !check.passed) || []

  function handleAnalysis() {
    if (!password) return

    // Keep only non-secret checklist results for the report.
    const result = {
      score,
      strength,
      passedCount,
      totalChecks: checks.length,
      checks: checks.map((check) => ({ ...check })),
    }

    setAssessment(result)
    setPassword('')
    setShowPassword(false)

    // The password itself is never sent to application state.
    onAnalyze({
      score: result.score,
      strength: result.strength,
      passedCount: result.passedCount,
      totalChecks: result.totalChecks,
    })
  }

  return (
    <div className="password-analyzer">
      <div className="password-input-section">
        <label htmlFor="password-input">Enter your password</label>

        <div className="password-input-wrapper">
          <input
            id="password-input"
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter a password to evaluate..."
            value={password}
            onChange={(event) => {
              setPassword(event.target.value)
              setAssessment(null)
            }}
            autoComplete="off"
            spellCheck={false}
          />

          <button
            type="button"
            className="password-visibility"
            onClick={() => setShowPassword(!showPassword)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </div>

        <p className="privacy-message">
          <ShieldCheck size={14} />
          The password input is cleared after assessment; only checklist results remain.
        </p>
      </div>

      <div className="strength-section">
        <div className="strength-heading">
          <span>Password strength</span>
          <strong>{password ? strength : 'Not evaluated'}</strong>
        </div>

        <div className="strength-track">
          <div
            className="strength-fill"
            style={{ width: `${score}%` }}
          />
        </div>

        <div className="strength-score">
          <span>Requirement score</span>
          <strong>{password ? `${score}/100` : '--'}</strong>
        </div>

        <p className="length-recommendation">
          {password
            ? lengthRecommendation
            : `Minimum recommended length: ${minLength} characters`}
        </p>
      </div>

      <div className="requirements-section">
        <h3>Password requirements</h3>

        <div className="requirements-grid">
          {checks.map((check) => (
            <div className="requirement-item" key={check.label}>
              <span className={check.passed ? 'check-icon passed' : 'check-icon'}>
                {check.passed ? <Check size={14} /> : <X size={14} />}
              </span>
              <span>{check.label}</span>
            </div>
          ))}
        </div>
      </div>

      <button
        className="analyze-button"
        type="button"
        onClick={handleAnalysis}
        disabled={!password}
      >
        <ShieldCheck size={18} />
        Analyze Password
      </button>

      {assessment && (
        <section
          className={`analysis-report ${reportFailedChecks.length > 0 ? 'needs-action' : 'all-clear'}`}
          aria-live="polite"
        >
          <div className="analysis-report-header">
            <div className={`analysis-report-icon ${reportFailedChecks.length > 0 ? 'warning' : 'success'}`}>
              {reportFailedChecks.length > 0
                ? <AlertTriangle size={23} />
                : <CheckCircle2 size={23} />}
            </div>

            <div className="analysis-report-title">
              <span className="analysis-report-eyebrow">PASSWORD ASSESSMENT REPORT</span>
              <h3>{reportFailedChecks.length > 0 ? 'Action required' : 'Analysis complete'}</h3>
              <p>
                {reportFailedChecks.length > 0
                  ? `${reportFailedChecks.length} ${reportFailedChecks.length === 1 ? 'parameter needs' : 'parameters need'} your attention. Review the recommendations below.`
                  : 'All five basic checklist parameters have been satisfied.'}
              </p>
            </div>

            <div className={`analysis-report-status ${reportFailedChecks.length > 0 ? 'warning' : 'success'}`}>
              {reportFailedChecks.length > 0 ? 'Needs attention' : 'All checks passed'}
            </div>
          </div>

          <div className="analysis-report-summary">
            <div className="analysis-summary-stat">
              <strong>{assessment.score}<small>/100</small></strong>
              <span>Requirement score</span>
            </div>
            <div className="analysis-summary-stat">
              <strong>{assessment.passedCount}<small>/{assessment.totalChecks}</small></strong>
              <span>Checks passed</span>
            </div>
            <div className="analysis-summary-stat">
              <strong>{reportFailedChecks.length}</strong>
              <span>Actions required</span>
            </div>
          </div>

          {reportFailedChecks.length > 0 ? (
            <div className="analysis-recommendations">
              <div className="analysis-subheading">
                <AlertTriangle size={17} />
                <div>
                  <h4>Recommended actions</h4>
                  <p>Address these checklist items and run the analysis again.</p>
                </div>
              </div>

              <div className="analysis-action-list">
                {reportFailedChecks.map((check, index) => (
                  <article className="analysis-action-card" key={check.label}>
                    <div className="analysis-action-number">{String(index + 1).padStart(2, '0')}</div>
                    <div className="analysis-action-content">
                      <h5>{check.title}</h5>
                      <p>{check.detail}</p>
                      <div className="analysis-action-tip">
                        <Lightbulb size={15} />
                        <span>{check.action}</span>
                      </div>
                    </div>
                    <span className="analysis-action-state">Pending</span>
                  </article>
                ))}
              </div>
            </div>
          ) : (
            <div className="analysis-success-panel">
              <CheckCircle2 size={19} />
              <div>
                <strong>Every checklist parameter passed</strong>
                <p>
                  Your password meets the five checks currently configured in PassGuard.
                  This score is a basic checklist result, not proof that a password is
                  unique, unpredictable, or resistant to every attack.
                </p>
              </div>
            </div>
          )}

          <div className="analysis-best-practices">
            <div className="analysis-subheading">
              <ShieldCheck size={17} />
              <div>
                <h4>Security recommendations</h4>
                <p>Good habits that go beyond the five checklist parameters.</p>
              </div>
            </div>

            <div className="analysis-practice-grid">
              <div><Check size={15} /><span>Use a long, unique password for every account.</span></div>
              <div><Check size={15} /><span>Avoid names, birthdays, common phrases and predictable patterns.</span></div>
              <div><Check size={15} /><span>Store passwords in a trusted password manager.</span></div>
              <div><Check size={15} /><span>Enable multi-factor authentication wherever available.</span></div>
            </div>
          </div>

          <p className="analysis-report-privacy">
            <ShieldCheck size={14} />
            The password itself was not saved in analysis history or included in this report.
          </p>
        </section>
      )}
    </div>
  )
}

// ==========================================
// PASSWORD GENERATOR
// ==========================================

function PasswordGenerator({ initialSettings, generatedPassword, onGeneratedPasswordChange, onSettingsChange, onGenerated }) {
  const [length, setLength] = useState(initialSettings?.length ?? 20)
  const [uppercase, setUppercase] = useState(initialSettings?.uppercase ?? true)
  const [lowercase, setLowercase] = useState(initialSettings?.lowercase ?? true)
  const [numbers, setNumbers] = useState(initialSettings?.numbers ?? true)
  const [symbols, setSymbols] = useState(initialSettings?.symbols ?? true)
  const [excludeAmbiguous, setExcludeAmbiguous] = useState(initialSettings?.excludeAmbiguous ?? true)

  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  const ambiguousCharacters = 'O0Il'

  const onSettingsChangeRef = useRef(onSettingsChange)

  useEffect(() => {
    onSettingsChangeRef.current = onSettingsChange
  }, [onSettingsChange])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onSettingsChangeRef.current?.({ length, uppercase, lowercase, numbers, symbols, excludeAmbiguous })
    }, 450)
    return () => window.clearTimeout(timer)
  }, [length, uppercase, lowercase, numbers, symbols, excludeAmbiguous])

  const categories = [
    { enabled: uppercase, characters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
    { enabled: lowercase, characters: 'abcdefghijklmnopqrstuvwxyz' },
    { enabled: numbers, characters: '0123456789' },
    { enabled: symbols, characters: '!@#$%^&*()-_=+[]{};:,.?/' },
  ]

  function randomInt(max) {
    if (!Number.isInteger(max) || max <= 0) {
      throw new Error('Invalid character selection.')
    }

    const range = 0x100000000
    const limit = Math.floor(range / max) * max
    const values = new Uint32Array(1)
    let value

    do {
      window.crypto.getRandomValues(values)
      value = values[0]
    } while (value >= limit)

    return value % max
  }

  function shuffleCharacters(characters) {
    const result = [...characters]

    for (let i = result.length - 1; i > 0; i--) {
      const j = randomInt(i + 1)
      ;[result[i], result[j]] = [result[j], result[i]]
    }

    return result.join('')
  }

  function generatePassword() {
    setError('')
    setCopied(false)

    try {
      if (!window.crypto?.getRandomValues) {
        throw new Error('Secure random generation is unavailable.')
      }

      const selectedCategories = categories
        .filter((category) => category.enabled)
        .map((category) => {
          let characters = category.characters

          if (excludeAmbiguous) {
            characters = [...characters]
              .filter((character) => !ambiguousCharacters.includes(character))
              .join('')
          }

          return { ...category, characters }
        })

      if (selectedCategories.length === 0) {
        throw new Error('Select at least one character category.')
      }

      if (length < selectedCategories.length) {
        throw new Error('Password length is too short for the selected categories.')
      }

      const characterPool = selectedCategories
        .map((category) => category.characters)
        .join('')

      const passwordCharacters = []

      for (const category of selectedCategories) {
        passwordCharacters.push(
          category.characters[randomInt(category.characters.length)]
        )
      }

      while (passwordCharacters.length < length) {
        passwordCharacters.push(
          characterPool[randomInt(characterPool.length)]
        )
      }

      onGeneratedPasswordChange?.(shuffleCharacters(passwordCharacters))
      onGenerated?.()
    } catch (generationError) {
      onGeneratedPasswordChange?.('')
      setError(generationError.message)
    }
  }

  async function copyPassword() {
    if (!generatedPassword) return

    try {
      await navigator.clipboard.writeText(generatedPassword)
      setCopied(true)
    } catch {
      setError('Clipboard access failed. Please copy the password manually.')
    }
  }

  const selectedCount = categories.filter((category) => category.enabled).length

  const poolSize = categories
    .filter((category) => category.enabled)
    .reduce((total, category) => {
      let chars = category.characters

      if (excludeAmbiguous) {
        chars = [...chars]
          .filter((character) => !ambiguousCharacters.includes(character))
          .join('')
      }

      return total + chars.length
    }, 0)

  const meetsLength = generatedPassword.length >= 12
  const meetsVariety = selectedCount >= 3

  const generatorScore = generatedPassword
    ? Math.min(
        100,
        (meetsLength ? 40 : generatedPassword.length / 12 * 40) +
        selectedCount * 15
      )
    : 0

  const generatorStrength =
    generatorScore >= 90 ? 'Very Strong'
      : generatorScore >= 65 ? 'Strong'
        : generatorScore >= 40 ? 'Moderate'
          : 'Weak'

  return (
    <div className="generator-layout">
      <div className="generator-card">
        <div className="generator-card-heading">
          <div>
            <h3>Customize your password</h3>
            <p>Choose the requirements for your new password.</p>
          </div>
          <LockKeyhole size={24} />
        </div>

        <div className="generator-length">
          <label htmlFor="generator-length">Password length</label>
          <strong>{length} characters</strong>
        </div>

        <input
          id="generator-length"
          className="generator-slider"
          type="range"
          min="8"
          max="64"
          value={length}
          onChange={(event) => {
            setLength(Number(event.target.value))
            setCopied(false)
          }}
        />

        <div className="slider-labels">
          <span>8 characters</span>
          <span>64 characters</span>
        </div>

        <div className="generator-options">
          <h4>Character requirements</h4>

          {[
            { label: 'Uppercase letters', hint: 'A–Z', value: uppercase, setter: setUppercase },
            { label: 'Lowercase letters', hint: 'a–z', value: lowercase, setter: setLowercase },
            { label: 'Numbers', hint: '0–9', value: numbers, setter: setNumbers },
            { label: 'Special characters', hint: '!@#$%', value: symbols, setter: setSymbols },
          ].map((option) => (
            <label className="generator-option" key={option.label}>
              <input
                type="checkbox"
                checked={option.value}
                onChange={(event) => {
                  option.setter(event.target.checked)
                }}
              />
              <span>{option.label}</span>
              <small>{option.hint}</small>
            </label>
          ))}
        </div>

        <label className="ambiguous-option">
          <input
            type="checkbox"
            checked={excludeAmbiguous}
            onChange={(event) => {
              setExcludeAmbiguous(event.target.checked)
            }}
          />
          Exclude ambiguous characters (O, 0, I, l)
        </label>

        <button
          type="button"
          className="generate-button"
          onClick={generatePassword}
        >
          <ShieldCheck size={18} />
          Generate Secure Password
        </button>

        {error && <p className="generator-error">{error}</p>}
      </div>

      <div className="generator-card generated-result">
        <div className="generator-card-heading">
          <div>
            <h3>Generated password</h3>
            <p>Your password will appear here.</p>
          </div>
          <Fingerprint size={25} />
        </div>

        <div className="generated-password-box">
          <code>{generatedPassword || 'Your password will appear here'}</code>

          <button
            type="button"
            className="clear-generated-button"
            disabled={!generatedPassword}
            onClick={() => {
              onGeneratedPasswordChange?.('')
              setCopied(false)
              setError('')
            }}
          >
            <X size={16} />
            Clear
          </button>

          <button
            type="button"
            className="copy-button"
            disabled={!generatedPassword}
            onClick={copyPassword}
          >
            {copied ? <Check size={18} /> : <ArrowUpRight size={18} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        {generatedPassword ? (
          <>
            <div className="strength-heading">
              <span>Preliminary strength indicator</span>
              <strong>{generatorStrength}</strong>
            </div>

            <div className="strength-track">
              <div
                className="strength-fill"
                style={{ width: `${generatorScore}%` }}
              />
            </div>

            <div className="strength-score">
              <span>Configuration score</span>
              <strong>{Math.round(generatorScore)}/100</strong>
            </div>

            <div className="generator-report">
              <h4>Generation report</h4>
              <p><Check size={15} /> Password length: {generatedPassword.length}</p>
              <p><Check size={15} /> Character pool: {poolSize} possible characters</p>
              <p><Check size={15} /> All selected categories included</p>
              <p>
                {meetsLength ? <Check size={15} /> : <X size={15} />}
                {meetsLength ? 'At least 12 characters' : 'Consider using at least 12 characters'}
              </p>
              <p>
                {meetsVariety ? <Check size={15} /> : <X size={15} />}
                {meetsVariety ? 'Good character variety' : 'Consider selecting more categories'}
              </p>
            </div>

            <p className="generator-disclaimer">
              This is a preliminary configuration indicator, not a verified
              security or cracking-time estimate.
            </p>
          </>
        ) : (
          <div className="generator-empty">
            <ShieldCheck size={35} />
            <p>Configure your requirements and generate a password.</p>
          </div>
        )}
      </div>
    </div>
  )
}

// ==========================================

// ==========================================
// CRUNCH-STYLE WORDLIST GENERATOR
// ==========================================

const WORDLIST_MAX_ENTRIES = 50000
const WORDLIST_TOTAL_MAX_ENTRIES = 1000000
const WORDLIST_PAGE_SIZE = 50
const WORDLIST_SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/'

function parseWordlistPool(mode, input) {
  if (mode === 'characters') {
    const values = Array.from(input.replace(/\s/g, ''))
    return [...new Set(values)]
  }

  return [...new Set(
    input.split(/[\n,]+/).map((value) => value.trim()).filter(Boolean)
  )]
}

function chooseBigInt(n, r) {
  if (r < 0 || n < 0n || BigInt(r) > n) return 0n
  let result = 1n
  const count = BigInt(r)
  for (let i = 1n; i <= count; i++) {
    result = (result * (n - count + i)) / i
  }
  return result
}

function estimateWordlistCount({ pool, method, minLength, maxLength, allowRepeat, pattern }) {
  if (method === 'pattern') {
    const groups = []
    for (let i = 0; i < pattern.length; i++) {
      if (pattern[i] === '?' && i + 1 < pattern.length) {
        const code = pattern[i + 1]
        const choices = code === 'l' ? 'abcdefghijklmnopqrstuvwxyz'
          : code === 'u' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
            : code === 'd' ? '0123456789'
              : code === 's' ? WORDLIST_SYMBOLS
                : code === 'a' ? 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' + WORDLIST_SYMBOLS
                  : null
        if (choices) {
          groups.push(BigInt(choices.length))
          i += 1
          continue
        }
      }
      groups.push(1n)
    }
    return groups.reduce((total, size) => total * size, 1n)
  }

  const n = BigInt(pool.length)
  let total = 0n
  for (let length = minLength; length <= maxLength; length++) {
    if (method === 'combinations') {
      total += allowRepeat
        ? chooseBigInt(n + BigInt(length) - 1n, length)
        : chooseBigInt(n, length)
    } else if (!allowRepeat) {
      if (length <= pool.length) {
        let count = 1n
        for (let i = 0; i < length; i++) count *= n - BigInt(i)
        total += count
      }
    } else {
      total += n ** BigInt(length)
    }
  }
  return total
}

function* iterateWordlist({ pool, method, minLength, maxLength, allowRepeat, pattern }) {
  if (method === 'pattern') {
    const groups = []
    for (let i = 0; i < pattern.length; i++) {
      if (pattern[i] === '?' && i + 1 < pattern.length) {
        const code = pattern[i + 1]
        const choices = code === 'l' ? 'abcdefghijklmnopqrstuvwxyz'
          : code === 'u' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
            : code === 'd' ? '0123456789'
              : code === 's' ? WORDLIST_SYMBOLS
                : code === 'a' ? 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' + WORDLIST_SYMBOLS
                  : null
        if (choices) {
          groups.push(Array.from(choices))
          i += 1
          continue
        }
      }
      groups.push([pattern[i]])
    }

    function* walkPattern(index, current) {
      if (index === groups.length) {
        yield current
        return
      }
      for (const item of groups[index]) yield* walkPattern(index + 1, current + item)
    }
    yield* walkPattern(0, '')
    return
  }

  function* walk(targetLength, current, used) {
    if (current.length === targetLength) {
      yield current.join('')
      return
    }

    const start = method === 'combinations'
      ? (used.length ? used[used.length - 1] : 0)
      : 0

    for (let index = start; index < pool.length; index++) {
      if (!allowRepeat && used.includes(index)) continue
      current.push(pool[index])
      used.push(index)
      yield* walk(targetLength, current, used)
      used.pop()
      current.pop()
    }
  }

  for (let length = minLength; length <= maxLength; length++) {
    if (!allowRepeat && method !== 'combinations' && length > pool.length) continue
    if (!allowRepeat && method === 'combinations' && length > pool.length) continue
    yield* walk(length, [], [])
  }
}

function createBatchReader(iterator) {
  let pending = null
  let finished = false
  return {
    read(limit) {
      const entries = []
      while (entries.length < limit && !finished) {
        if (pending !== null) {
          entries.push(pending)
          pending = null
          continue
        }
        const next = iterator.next()
        if (next.done) {
          finished = true
          break
        }
        entries.push(next.value)
      }

      // Look ahead one item to know whether another iteration is available.
      // Keep that item buffered so the next batch starts without skipping it.
      if (!finished && pending === null) {
        const next = iterator.next()
        if (next.done) finished = true
        else pending = next.value
      }
      return { entries, done: finished }
    },
  }
}

function secureRandomIndex(max) {
  if (!Number.isInteger(max) || max <= 0) throw new Error('No wordlist entries are available.')
  const range = 0x100000000
  const ceiling = Math.floor(range / max) * max
  const value = new Uint32Array(1)
  do {
    window.crypto.getRandomValues(value)
  } while (value[0] >= ceiling)
  return value[0] % max
}

function WordlistGenerator({ session, onSessionChange, iteratorRef }) {
  const savedMinLength = Math.max(7, Math.min(15, Number(session?.configuration?.minLength ?? 7)))
  const savedMaxLength = Math.max(savedMinLength, Math.min(15, Number(session?.configuration?.maxLength ?? 15)))
  const [inputMode, setInputMode] = useState(session?.configuration?.inputMode || 'characters')
  const [input, setInput] = useState(session?.configuration?.input || 'abc123@#')
  const [method, setMethod] = useState(session?.configuration?.method || 'cartesian')
  const [minLength, setMinLength] = useState(savedMinLength)
  const [maxLength, setMaxLength] = useState(savedMaxLength)
  const [allowRepeat, setAllowRepeat] = useState(session?.configuration?.allowRepeat ?? true)
  const [pattern, setPattern] = useState(session?.configuration?.pattern || '?l?d?d')
  const [page, setPage] = useState(1)
  const [randomPicks, setRandomPicks] = useState([])
  const [randomCount, setRandomCount] = useState(1)
  const [randomScope, setRandomScope] = useState('all')
  const [activeIteration, setActiveIteration] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [pageInput, setPageInput] = useState('1')
  const [lookupInput, setLookupInput] = useState('')
  const [lookupMessage, setLookupMessage] = useState(null)
  const [searchResult, setSearchResult] = useState(null)
  const configMenuRef = useRef(null)
  const outputMenuRef = useRef(null)

  useEffect(() => {
    function closeWordlistMenus(event) {
      if (event.type === 'keydown' && event.key !== 'Escape') return
      if (event.type === 'pointerdown') {
        if (configMenuRef.current && !configMenuRef.current.contains(event.target)) {
          configMenuRef.current.open = false
        }
        if (outputMenuRef.current && !outputMenuRef.current.contains(event.target)) {
          outputMenuRef.current.open = false
        }
        return
      }
      if (event.key === 'Escape') {
        if (configMenuRef.current) configMenuRef.current.open = false
        if (outputMenuRef.current) outputMenuRef.current.open = false
      }
    }

    document.addEventListener('pointerdown', closeWordlistMenus)
    document.addEventListener('keydown', closeWordlistMenus)
    return () => {
      document.removeEventListener('pointerdown', closeWordlistMenus)
      document.removeEventListener('keydown', closeWordlistMenus)
    }
  }, [])

  const pool = parseWordlistPool(inputMode, input)
  const config = { mode: inputMode, pool, method, minLength, maxLength, allowRepeat, pattern }
  const configKey = JSON.stringify(config)
  const estimatedCount = method === 'pattern'
    ? estimateWordlistCount(config)
    : pool.length ? estimateWordlistCount(config) : 0n
  const estimateLabel = estimatedCount.toLocaleString()
  const entries = session?.entries || []
  const iterations = session?.iterations || []
  const currentIteration = iterations.find((item) => item.number === activeIteration) || iterations[iterations.length - 1]
  const activeStart = currentIteration?.startIndex || 0
  const activeEnd = currentIteration?.endIndex || entries.length
  const activeEntries = entries.slice(activeStart, activeEnd)
  const totalPages = Math.max(1, Math.ceil(activeEntries.length / WORDLIST_PAGE_SIZE))
  const matchedIteration = searchResult
    ? iterations.find((item) => item.number === searchResult.iterationNumber)
    : null
  const matchedPageEntries = matchedIteration
    ? entries.slice(
        matchedIteration.startIndex + (searchResult.pageNumber - 1) * WORDLIST_PAGE_SIZE,
        Math.min(
          matchedIteration.endIndex,
          matchedIteration.startIndex + searchResult.pageNumber * WORDLIST_PAGE_SIZE
        )
      )
    : []
  const visibleResults = activeEntries.slice((page - 1) * WORDLIST_PAGE_SIZE, page * WORDLIST_PAGE_SIZE)
  const generatedCount = entries.length
  const remainingCount = estimatedCount > BigInt(generatedCount)
    ? estimatedCount - BigInt(generatedCount)
    : 0n
  const totalLimitReached = generatedCount >= WORDLIST_TOTAL_MAX_ENTRIES

  function setCurrentPage(nextPage) {
    const resolvedPage = typeof nextPage === 'function' ? nextPage(page) : nextPage
    setPage(resolvedPage)
    setPageInput(String(resolvedPage))
  }

  function invalidateGeneration(message = '') {
    iteratorRef.current = null
    onSessionChange(null)
    setCurrentPage(1)
    setActiveIteration(0)
    setRandomPicks([])
    setSearchResult(null)
    setLookupMessage(null)
    setLookupInput('')
    setError('')
    setNotice(message)
  }

  function validateConfiguration() {
    if (method !== 'pattern' && pool.length === 0) throw new Error('Enter at least one character or word.')
    if (input.length > 512) throw new Error('Input is too long. Keep it under 512 characters.')
    if (pool.length > 32) throw new Error('Use no more than 32 unique characters or tokens per generation.')
    if (minLength < 7 || minLength > 15 || maxLength < minLength || maxLength > 15) throw new Error('Choose a valid length range from 7 to 15.')
    if (method === 'pattern' && (!pattern || pattern.length > 32)) throw new Error('Enter a pattern between 1 and 32 characters.')
    if (estimatedCount === 0n) throw new Error('This configuration does not produce any valid entries. Check the input, length and repetition settings.')
  }

  function generateFirstIteration() {
    setError('')
    setNotice('')
    setRandomPicks([])
    setSearchResult(null)
    setLookupMessage(null)
    try {
      if (!window.crypto?.getRandomValues) throw new Error('Secure browser APIs are unavailable.')
      validateConfiguration()
      if (estimatedCount > BigInt(WORDLIST_TOTAL_MAX_ENTRIES)) {
        setNotice(`This configuration contains ${estimateLabel} possibilities. PassGuard will generate them in batches of ${WORDLIST_MAX_ENTRIES.toLocaleString()}, up to the current total safety limit of ${WORDLIST_TOTAL_MAX_ENTRIES.toLocaleString()} entries.`)
      }
      const iterator = iterateWordlist(config)
      const reader = createBatchReader(iterator)
      const firstBatch = reader.read(WORDLIST_MAX_ENTRIES)
      if (!firstBatch.entries.length) throw new Error('No entries could be generated for this configuration.')
      iteratorRef.current = { configKey, reader }
      const now = new Date().toLocaleString()
      const firstIteration = {
        number: 1,
        startIndex: 0,
        endIndex: firstBatch.entries.length,
        count: firstBatch.entries.length,
        status: firstBatch.done ? 'Completed' : 'Generated',
        generatedAt: now,
      }
      onSessionChange({
        configKey,
        configuration: { inputMode, input, method, minLength, maxLength, allowRepeat, pattern },
        entries: firstBatch.entries,
        iterations: [firstIteration],
        estimatedCount: estimatedCount.toString(),
        generatedAt: now,
        complete: firstBatch.done,
      })
      setActiveIteration(1)
      setCurrentPage(1)
      setNotice(firstBatch.done
        ? `Iteration #1 completed. Generated all ${firstBatch.entries.length.toLocaleString()} possibilities.`
        : `Iteration #1 generated ${firstBatch.entries.length.toLocaleString()} entries. Select Next Iteration to continue.`)
    } catch (generationError) {
      iteratorRef.current = null
      onSessionChange(null)
      setError(generationError.message)
    }
  }

  function generateNextIteration() {
    setError('')
    setNotice('')
    setRandomPicks([])
    if (!session || !iteratorRef.current || iteratorRef.current.configKey !== configKey || session.configKey !== configKey) {
      setError('The generation session is unavailable. Generate the first iteration again.')
      return
    }
    if (session.complete) {
      setNotice('All possibilities have already been generated.')
      return
    }
    if (session.entries.length >= WORDLIST_TOTAL_MAX_ENTRIES) {
      setError(`The total safety limit of ${WORDLIST_TOTAL_MAX_ENTRIES.toLocaleString()} entries has been reached.`)
      return
    }

    const remainingCapacity = WORDLIST_TOTAL_MAX_ENTRIES - session.entries.length
    const batchSize = Math.min(WORDLIST_MAX_ENTRIES, remainingCapacity)
    const batch = iteratorRef.current.reader.read(batchSize)
    if (!batch.entries.length) {
      onSessionChange({ ...session, complete: true })
      setNotice('Generation completed. There are no remaining entries.')
      return
    }

    const startIndex = session.entries.length
    const number = session.iterations.length + 1
    const endIndex = startIndex + batch.entries.length
    const now = new Date().toLocaleString()
    const nextIteration = {
      number,
      startIndex,
      endIndex,
      count: batch.entries.length,
      status: batch.done ? 'Completed' : 'Generated',
      generatedAt: now,
    }
    const nextEntries = [...session.entries, ...batch.entries]
    const nextIterations = session.iterations.map((item) => ({ ...item, status: 'Completed' }))
    nextIterations.push(nextIteration)

    onSessionChange({
      ...session,
      entries: nextEntries,
      iterations: nextIterations,
      complete: batch.done || nextEntries.length >= WORDLIST_TOTAL_MAX_ENTRIES,
    })
    setActiveIteration(number)
    setCurrentPage(1)
    setNotice(`Iteration #${number} generated entries ${(startIndex + 1).toLocaleString()}–${endIndex.toLocaleString()}.`)
  }

  function pickRandom() {
    setError('')
    setNotice('')
    if (!entries.length) {
      setError('Generate a wordlist before using Random Pick.')
      return
    }
    const source = randomScope === 'current' && currentIteration
      ? entries.slice(currentIteration.startIndex, currentIteration.endIndex)
      : entries
    const count = Math.min(randomCount, source.length)
    const indexes = Array.from({ length: source.length }, (_, index) => index)
    for (let i = 0; i < count; i++) {
      const j = i + secureRandomIndex(indexes.length - i)
      ;[indexes[i], indexes[j]] = [indexes[j], indexes[i]]
    }
    setRandomPicks(indexes.slice(0, count).map((index) => source[index]))
  }

  function downloadEntries(values, filename) {
    if (!values.length) return
    const blob = new Blob([values.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
  }

  function exportAllWordlist() {
    downloadEntries(entries, `passguard-wordlist-all-${Date.now()}.txt`)
  }

  function exportCurrentIteration() {
    if (!currentIteration) return
    downloadEntries(
      entries.slice(currentIteration.startIndex, currentIteration.endIndex),
      `passguard-wordlist-iteration-${currentIteration.number}-${Date.now()}.txt`
    )
  }

  function clearWordlist() {
    invalidateGeneration('Wordlist output and iteration history cleared. Your configuration has been kept.')
  }

  function resetWordlistConfiguration() {
    setInputMode('characters')
    setInput('abc123@#')
    setMethod('cartesian')
    setMinLength(7)
    setMaxLength(15)
    setAllowRepeat(true)
    setPattern('?l?d?d')
    invalidateGeneration('Configuration restored to the default settings. Previous generated entries were cleared.')
  }

  function selectIteration(iteration) {
    setActiveIteration(iteration.number)
    setCurrentPage(1)
    setRandomPicks([])
    setSearchResult(null)
    setLookupMessage(null)
  }

  function jumpToPage() {
    const requestedPage = Number.parseInt(pageInput, 10)
    if (!Number.isInteger(requestedPage) || requestedPage < 1 || requestedPage > totalPages) {
      setError(`Enter a page number between 1 and ${totalPages.toLocaleString()} for the selected iteration.`)
      return
    }
    setError('')
    setCurrentPage(requestedPage)
    setSearchResult(null)
    setLookupMessage(null)
  }

  function findGeneratedPassword() {
    // Trim accidental whitespace from the search field, but keep password
    // matching case-sensitive and otherwise exact.
    const query = String(lookupInput ?? '').trim()
    setError('')
    setSearchResult(null)
    if (!query) {
      setLookupMessage({ type: 'error', text: 'Enter the password or word you want to find.' })
      return
    }
    if (!session || !entries.length) {
      setLookupMessage({ type: 'error', text: 'Generate at least one iteration before searching.' })
      return
    }

    // Search the complete stored entries array first. This avoids relying on
    // iteration slice boundaries when locating an entry already visible in a page.
    const globalEntryIndex = entries.findIndex((entry) => String(entry).trim() === query)
    let found = null
    if (globalEntryIndex !== -1) {
      const matchedIteration = iterations.find((iteration) =>
        globalEntryIndex >= iteration.startIndex && globalEntryIndex < iteration.endIndex
      )
      if (matchedIteration) {
        const offsetInIteration = globalEntryIndex - matchedIteration.startIndex
        found = {
          value: String(entries[globalEntryIndex]).trim(),
          iterationNumber: matchedIteration.number,
          pageNumber: Math.floor(offsetInIteration / WORDLIST_PAGE_SIZE) + 1,
          entryNumber: globalEntryIndex + 1,
        }
      }
    }

    if (!found) {
      setLookupMessage({ type: 'error', text: 'Not found in the generated entries currently stored in this session. Copy the entry directly from the preview and try again.' })
      return
    }

    setActiveIteration(found.iterationNumber)
    setCurrentPage(found.pageNumber)

    setSearchResult(found)
    setLookupMessage({
      type: 'success',
      text: `Match Found! Iteration #${found.iterationNumber}, page ${found.pageNumber}, entry #${found.entryNumber.toLocaleString()}. The complete page containing this match is displayed below.`,
    })
  }

  const configChanged = Boolean(session && session.configKey !== configKey)
  const canContinue = Boolean(session && !session.complete && !configChanged && !totalLimitReached)

  return (
    <section className="wordlist-workspace">
      <div className="wordlist-config-card">
        <div className="wordlist-card-heading">
          <div>
            <span className="wordlist-eyebrow">CRUNCH-STYLE ENGINE</span>
            <h3>Custom wordlist configuration</h3>
            <p>Define your input, choose a generation method and calculate every valid result.</p>
          </div>
          <details ref={configMenuRef} className="wordlist-action-menu wordlist-config-menu">
            <summary aria-label="Configuration actions" title="Configuration actions">
              <List size={28} strokeWidth={2.2} />
            </summary>
            <div className="wordlist-action-menu-panel" role="group" aria-label="Configuration actions">
              <button type="button" onClick={(event) => { event.currentTarget.closest('details').open = false; generateFirstIteration() }}>
                <RotateCcw size={16} /> Restart generation
              </button>
              <button type="button" onClick={(event) => { event.currentTarget.closest('details').open = false; resetWordlistConfiguration() }}>
                <RotateCcw size={16} /> Reset configuration
              </button>
            </div>
          </details>
        </div>

        <label className="wordlist-field-label">Input mode</label>
        <div className="wordlist-segmented">
          <button type="button" className={inputMode === 'characters' ? 'active' : ''} onClick={() => { setInputMode('characters'); invalidateGeneration() }}>Character-based</button>
          <button type="button" className={inputMode === 'tokens' ? 'active' : ''} onClick={() => { setInputMode('tokens'); invalidateGeneration() }}>Word / token-based</button>
        </div>

        <label className="wordlist-field-label" htmlFor="wordlist-input">
          {inputMode === 'characters' ? 'Characters, letters, numbers and symbols' : 'Words or names (comma or new line separated)'}
        </label>
        <textarea
          id="wordlist-input"
          className="wordlist-textarea"
          rows={inputMode === 'characters' ? 3 : 5}
          maxLength={512}
          value={input}
          onChange={(event) => { setInput(event.target.value); invalidateGeneration() }}
          placeholder={inputMode === 'characters' ? 'Example: abc123@#' : 'Example:\nalex\njohn\nsample-name'}
        />
        <p className="wordlist-hint">
          {inputMode === 'characters'
            ? 'Each distinct non-whitespace character is treated as one item.'
            : 'Each comma- or line-separated word is treated as one indivisible item.'}
        </p>

        <label className="wordlist-field-label">Generation method</label>
        <div className="wordlist-method-grid">
          {[
            { value: 'cartesian', label: 'Cartesian product', detail: 'Ordered sequences; repetition allowed when enabled.' },
            { value: 'permutations', label: 'Permutations', detail: 'Order matters; items are not reused unless enabled.' },
            { value: 'combinations', label: 'Combinations', detail: 'Order does not matter; unique selections.' },
            { value: 'pattern', label: 'Pattern-based', detail: 'Crunch-style placeholders such as ?l ?u ?d ?s.' },
          ].map((item) => (
            <button type="button" key={item.value} className={method === item.value ? 'active' : ''} onClick={() => { setMethod(item.value); invalidateGeneration() }}>
              <strong>{item.label}</strong>
              <small>{item.detail}</small>
            </button>
          ))}
        </div>

        {method === 'pattern' ? (
          <>
            <label className="wordlist-field-label" htmlFor="wordlist-pattern">Pattern</label>
            <input id="wordlist-pattern" className="wordlist-input" value={pattern} maxLength={32} onChange={(event) => { setPattern(event.target.value); invalidateGeneration() }} />
            <p className="wordlist-hint">Placeholders: ?l lowercase, ?u uppercase, ?d digit, ?s symbol, ?a any supported character. Other characters are literal.</p>
          </>
        ) : (
          <div className="wordlist-length-grid">
            <div>
              <label className="wordlist-field-label" htmlFor="wordlist-min">Minimum length (items)</label>
              <input id="wordlist-min" className="wordlist-input" type="number" min="7" max="15" value={minLength} onChange={(event) => { setMinLength(Number(event.target.value)); invalidateGeneration() }} />
            </div>
            <div>
              <label className="wordlist-field-label" htmlFor="wordlist-max">Maximum length (items)</label>
              <input id="wordlist-max" className="wordlist-input" type="number" min="7" max="15" value={maxLength} onChange={(event) => { setMaxLength(Number(event.target.value)); invalidateGeneration() }} />
            </div>
          </div>
        )}

        {method !== 'pattern' && (
          <label className="wordlist-toggle">
            <input type="checkbox" checked={allowRepeat} onChange={(event) => { setAllowRepeat(event.target.checked); invalidateGeneration() }} />
            <span>Allow repeated items</span>
          </label>
        )}

        <div className="wordlist-estimate">
          <span>Estimated possibilities</span>
          <strong>{estimateLabel}</strong>
          <small>Batch size: {WORDLIST_MAX_ENTRIES.toLocaleString()} entries · Total in-memory safety limit: {WORDLIST_TOTAL_MAX_ENTRIES.toLocaleString()} entries</small>
        </div>

        <button type="button" className="wordlist-generate-button" onClick={generateFirstIteration}>
          <ShieldCheck size={18} /> Generate / Restart at Iteration #1
        </button>
        {error && <p className="wordlist-error" role="alert">{error}</p>}
      </div>

      <div className="wordlist-output-card">
        <div className="wordlist-card-heading">
          <div>
            <span className="wordlist-eyebrow">LIVE WORDLIST VIEWER</span>
            <h3>Generated wordlist</h3>
            <p>{session?.generatedAt ? `Started ${session.generatedAt}` : 'Your generated entries will appear here.'}</p>
          </div>
          <details ref={outputMenuRef} className="wordlist-action-menu wordlist-output-menu">
            <summary aria-label="Generated wordlist actions" title="Generated wordlist actions">
              <List size={28} strokeWidth={2.2} />
            </summary>
            <div className="wordlist-action-menu-panel" role="group" aria-label="Generated wordlist actions">
              <button type="button" disabled={!currentIteration} onClick={(event) => { event.currentTarget.closest('details').open = false; exportCurrentIteration() }}>
                <Download size={16} /> Export current iteration
              </button>
              <button type="button" disabled={!entries.length} onClick={(event) => { event.currentTarget.closest('details').open = false; exportAllWordlist() }}>
                <Download size={16} /> Export all generated
              </button>
              <button type="button" disabled={!entries.length} onClick={(event) => { event.currentTarget.closest('details').open = false; pickRandom() }}>
                <Shuffle size={16} /> Random pick
              </button>
              <button type="button" className="wordlist-menu-danger" disabled={!entries.length} onClick={(event) => { event.currentTarget.closest('details').open = false; clearWordlist() }}>
                <Trash2 size={16} /> Clear wordlist
              </button>
            </div>
          </details>
        </div>

        {session && (
          <div className="wordlist-progress-card">
            <div className="wordlist-progress-topline">
              <span>Generation progress</span>
              <strong>{session.entries.length.toLocaleString()} / {estimatedCount.toLocaleString()}</strong>
            </div>
            <div className="wordlist-progress-track">
              <div className="wordlist-progress-fill" style={{ width: `${Math.min(100, estimatedCount > 0n ? Number((BigInt(session.entries.length) * 10000n) / estimatedCount) / 100 : 0)}%` }} />
            </div>
            <div className="wordlist-progress-meta">
              <span>{session.iterations.length} iteration{session.iterations.length === 1 ? '' : 's'} generated</span>
              <span>{remainingCount.toLocaleString()} remaining</span>
            </div>
          </div>
        )}

        <div className="wordlist-stats">
          <div><strong>{generatedCount.toLocaleString()}</strong><span>Total generated</span></div>
          <div><strong>{currentIteration ? `#${currentIteration.number}` : '—'}</strong><span>Selected iteration</span></div>
        </div>

        {iterations.length > 0 && (
          <div className="wordlist-iteration-panel">
            <div className="wordlist-iteration-heading">
              <div>
                <strong>Iteration history</strong>
                <p>Each batch is numbered and can be opened again.</p>
              </div>
              <span>{iterations.length} batch{iterations.length === 1 ? '' : 'es'}</span>
            </div>
            <div className="wordlist-iteration-list">
              {iterations.map((iteration) => (
                <button
                  type="button"
                  key={iteration.number}
                  className={`wordlist-iteration-item${activeIteration === iteration.number ? ' active' : ''}`}
                  onClick={() => selectIteration(iteration)}
                >
                  <span className="wordlist-iteration-number">#{iteration.number}</span>
                  <span className="wordlist-iteration-range">
                    <strong>Entries {iteration.startIndex + 1}–{iteration.endIndex}</strong>
                    <small>{iteration.count.toLocaleString()} entries · {iteration.generatedAt}</small>
                  </span>
                  <span className={`wordlist-iteration-status ${iteration.status === 'Completed' ? 'complete' : 'generated'}`}>{iteration.status}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="wordlist-lookup-panel">
          <div className="wordlist-lookup-heading">
            <div>
              <strong>Find a generated password</strong>
              <p>Search all generated iterations. Matching is exact and case-sensitive.</p>
            </div>
            <Search size={19} />
          </div>
          <div className="wordlist-lookup-controls">
            <input
              type="text"
              value={lookupInput}
              onChange={(event) => setLookupInput(event.target.value)}
              onKeyDown={(event) => { if (event.key === 'Enter') findGeneratedPassword() }}
              placeholder="Enter a generated password or word"
              aria-label="Find a generated password"
            />
            <button type="button" onClick={findGeneratedPassword}><Search size={15} /> Find</button>
          </div>
          {lookupMessage && (
            <p className={`wordlist-lookup-message ${lookupMessage.type}`} role="status">
              {lookupMessage.type === 'success' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
              {lookupMessage.text}
            </p>
          )}
          {searchResult && matchedIteration && (
            <div className="wordlist-match-page">
              <div className="wordlist-match-page-heading">
                <div>
                  <strong><CheckCircle2 size={16} /> Match Found</strong>
                  <p>Iteration #{searchResult.iterationNumber} · Page {searchResult.pageNumber} · Entry #{searchResult.entryNumber.toLocaleString()}</p>
                </div>
                <span>{matchedPageEntries.length} entries on this page</span>
              </div>
              <div className="wordlist-match-page-list">
                {matchedPageEntries.map((entry, index) => {
                  const absoluteEntryNumber =
                    matchedIteration.startIndex +
                    (searchResult.pageNumber - 1) * WORDLIST_PAGE_SIZE +
                    index + 1
                  const isMatch = entry === searchResult.value
                  return (
                    <div className={`wordlist-match-page-row${isMatch ? ' matched' : ''}`} key={`${absoluteEntryNumber}-${entry}`}>
                      <span>{absoluteEntryNumber.toLocaleString()}</span>
                      <code>{entry}</code>
                      {isMatch && <b> MATCH</b>}
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        <div className="wordlist-preview-heading">
          <strong>{currentIteration ? `Iteration #${currentIteration.number} preview` : 'Iteration preview'}</strong>
          <span>{currentIteration ? `${activeEntries.length.toLocaleString()} entries` : 'No active batch'}</span>
        </div>
        <div className="wordlist-preview" aria-live="polite">
          {activeEntries.length ? visibleResults.map((entry, index) => (
            <div
              className={`wordlist-preview-row${searchResult && searchResult.iterationNumber === currentIteration.number && searchResult.pageNumber === page && searchResult.value === entry ? ' found-match' : ''}`}
              key={`${activeStart + (page - 1) * WORDLIST_PAGE_SIZE + index}-${entry}`}
            >
              <span>{(activeStart + (page - 1) * WORDLIST_PAGE_SIZE + index + 1).toString().padStart(7, '0')}</span>
              <code>{entry}</code>
            </div>
          )) : (
            <div className="wordlist-empty">
              <List size={36} />
              <strong>No wordlist generated</strong>
              <p>Configure your input and generation rules, then generate the first iteration.</p>
            </div>
          )}
        </div>

        {activeEntries.length > 0 && (
          <>
            <div className="wordlist-pagination">
              <button type="button" disabled={page <= 1} onClick={() => setCurrentPage((value) => Math.max(1, value - 1))}><ChevronLeft size={16} /> Previous</button>
              <span>Page {page} of {totalPages} · Iteration #{currentIteration.number}</span>
              <button type="button" disabled={page >= totalPages} onClick={() => setCurrentPage((value) => Math.min(totalPages, value + 1))}>Next <ChevronRight size={16} /></button>
            </div>

            <div className="wordlist-page-jump">
              <div>
                <strong>Jump directly to a page</strong>
                <p>Enter a page number instead of moving through pages one by one.</p>
              </div>
              <div className="wordlist-page-jump-controls">
                <input
                  type="number"
                  min="1"
                  max={totalPages}
                  value={pageInput}
                  onChange={(event) => setPageInput(event.target.value)}
                  onKeyDown={(event) => { if (event.key === 'Enter') jumpToPage() }}
                  aria-label="Page number"
                />
                <span>of {totalPages.toLocaleString()}</span>
                <button type="button" onClick={jumpToPage}>Go to page</button>
              </div>
            </div>

            <div className="wordlist-random-panel">
              <div>
                <strong>Random Pick</strong>
                <p>Select random entries from the current iteration or all generated iterations.</p>
              </div>
              <div className="wordlist-random-controls">
                <select value={randomScope} onChange={(event) => setRandomScope(event.target.value)} aria-label="Random pick scope">
                  <option value="all">All generated</option>
                  <option value="current">Current iteration</option>
                </select>
                <select value={randomCount} onChange={(event) => setRandomCount(Number(event.target.value))} aria-label="Number of random picks">
                  {[1, 5, 10, 20].map((count) => <option key={count} value={count}>{count} pick{count > 1 ? 's' : ''}</option>)}
                </select>
                <button type="button" onClick={pickRandom}><Shuffle size={16} /> Pick</button>
              </div>
              {randomPicks.length > 0 && (
                <div className="wordlist-random-results">
                  {randomPicks.map((entry, index) => <code key={`${entry}-${index}`}>{entry}</code>)}
                </div>
              )}
            </div>


          </>
        )}

        {canContinue && (
          <button type="button" className="wordlist-next-iteration-button" onClick={generateNextIteration}>
            <ChevronRight size={18} /> Generate Next Iteration #{iterations.length + 1} · Up to {Math.min(WORDLIST_MAX_ENTRIES, WORDLIST_TOTAL_MAX_ENTRIES - generatedCount).toLocaleString()} entries
          </button>
        )}
        {session?.complete && <p className="wordlist-complete-notice"><CheckCircle2 size={16}/> All possibilities for this configuration have been generated.</p>}
        {totalLimitReached && !session?.complete && <p className="wordlist-error">The total safety limit has been reached. Export your generated batches before starting a smaller generation.</p>}
        {notice && <p className="wordlist-notice" role="status">{notice}</p>}
      </div>
    </section>
  )
}

// DASHBOARD PAGE
// ==========================================

function DashboardPage({ history, lastAnalysis, onOpenAnalyzer }) {
  const totalAnalyzed = history.length

  const averageScore = totalAnalyzed > 0
    ? Math.round(
        history.reduce((sum, item) => sum + item.score, 0) / totalAnalyzed
      )
    : 0

  const strongCount = history.filter(
    (item) => item.score >= 80
  ).length

  const moderateCount = history.filter(
    (item) => item.score >= 40 && item.score < 80
  ).length

  const weakCount = history.filter(
    (item) => item.score < 40
  ).length

  const status = !lastAnalysis
    ? 'Awaiting assessment'
    : lastAnalysis.score >= 80
      ? 'Good'
      : lastAnalysis.score >= 40
        ? 'Needs improvement'
        : 'At risk'

  return (
    <div className="dashboard-page">

      {/* WELCOME BANNER */}

      <div className="welcome">
        <div>
          <span className="eyebrow">SECURITY OVERVIEW</span>
          <h2>Welcome to PassGuard</h2>
          <p>
            Monitor your password assessments and review your security posture.
          </p>
        </div>

        <div className="welcome-icon">
          <Fingerprint size={43} />
        </div>
      </div>

      {/* DASHBOARD STATISTICS */}

      <div className="dashboard-metrics">

        <div className="dashboard-metric-card">
          <div className="metric-top">
            <span>Latest Security Score</span>
            <ShieldCheck size={20} />
          </div>

          <h3>{lastAnalysis ? `${lastAnalysis.score}/100` : '--'}</h3>

          <p>
            {lastAnalysis
              ? lastAnalysis.strength
              : 'No assessment completed yet'}
          </p>
        </div>

        <div className="dashboard-metric-card">
          <div className="metric-top">
            <span>Total Assessments</span>
            <Activity size={20} />
          </div>

          <h3>{totalAnalyzed}</h3>
          <p>Completed analysis sessions</p>
        </div>

        <div className="dashboard-metric-card">
          <div className="metric-top">
            <span>Average Score</span>
            <Activity size={20} />
          </div>

          <h3>{totalAnalyzed ? `${averageScore}/100` : '--'}</h3>
          <p>Across recorded assessments</p>
        </div>

        <div className="dashboard-metric-card">
          <div className="metric-top">
            <span>Security Status</span>
            <Shield size={20} />
          </div>

          <h3 className="dashboard-status-value">{status}</h3>
          <p>
            {lastAnalysis
              ? 'Based on the latest checklist score'
              : 'Run your first password assessment'}
          </p>
        </div>

      </div>

      {/* PASSWORD SECURITY AWARENESS */}

      <section className="password-awareness-panel">
        <div className="awareness-heading">
          <div className="awareness-heading-icon">
            <ShieldCheck size={23} />
          </div>
          <div>
            <span className="eyebrow">SECURITY EDUCATION</span>
            <h3>Password Security Awareness</h3>
            <p>Understand why strong, unique passwords matter and how attackers try to compromise accounts.</p>
          </div>
        </div>

        <div className="awareness-intro">
          <h4>Your password is the first line of defense.</h4>
          <p>Weak or reused passwords can put email, financial, work and personal accounts at risk. A long, unique and unpredictable password makes guessing attacks harder. Combine it with multi-factor authentication for an additional layer of protection.</p>
        </div>

        <div className="awareness-attack-grid">
          <article className="awareness-attack-card">
            <div className="awareness-card-icon attack-amber"><KeyRound size={19} /></div>
            <h4>Brute-force attacks</h4>
            <p>Attackers use automated attempts to try many possible password combinations until they find a match.</p>
          </article>

          <article className="awareness-attack-card">
            <div className="awareness-card-icon attack-blue"><LockKeyhole size={19} /></div>
            <h4>Dictionary attacks</h4>
            <p>Attackers test lists of common passwords, words and predictable variations that people often choose.</p>
          </article>

          <article className="awareness-attack-card">
            <div className="awareness-card-icon attack-purple"><Activity size={19} /></div>
            <h4>Credential stuffing</h4>
            <p>Previously exposed username and password pairs are tried on other services, especially when passwords are reused.</p>
          </article>
        </div>

        <div className="awareness-best-practices">
          <div className="best-practices-heading">
            <div className="awareness-card-icon attack-green"><Shield size={19} /></div>
            <div>
              <h4>How to strengthen your passwords</h4>
              <p>Practical habits that improve account security.</p>
            </div>
          </div>

          <div className="best-practices-grid">
            <div><Check size={16} /><span>Use long passwords or passphrases — aim for 16 or more characters where practical.</span></div>
            <div><Check size={16} /><span>Choose a unique password for every account. Never reuse important passwords.</span></div>
            <div><Check size={16} /><span>Avoid names, birthdays, keyboard patterns and predictable substitutions.</span></div>
            <div><Check size={16} /><span>Use a trusted password manager to create and store unique passwords.</span></div>
            <div><Check size={16} /><span>Enable multi-factor authentication (MFA), especially on email and financial accounts.</span></div>
            <div><Check size={16} /><span>Change a password promptly if an account may have been exposed or compromised.</span></div>
          </div>
        </div>

        <div className="awareness-tip">
          <Info size={19} />
          <div>
            <strong>PassGuard security tip</strong>
            <p>Password complexity alone is not a guarantee. Length, uniqueness, unpredictability, safe storage and MFA all contribute to stronger protection.</p>
          </div>
        </div>
      </section>

      {/* MAIN DASHBOARD CONTENT */}

      <div className="dashboard-content-grid">

        {/* SECURITY DISTRIBUTION */}

        <section className="dashboard-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h3>Assessment Distribution</h3>
              <p>Results grouped by preliminary checklist score</p>
            </div>
            <Activity size={20} />
          </div>

          {totalAnalyzed === 0 ? (
            <div className="dashboard-empty">
              <ShieldCheck size={30} />
              <p>No assessment data available yet.</p>
            </div>
          ) : (
            <div className="distribution-list">

              <div className="distribution-item">
                <div className="distribution-label">
                  <span className="distribution-dot strong-dot"></span>
                  <span>Strong</span>
                  <strong>{strongCount}</strong>
                </div>
                <div className="distribution-track">
                  <div
                    className="distribution-fill strong-fill"
                    style={{
                      width: `${(strongCount / totalAnalyzed) * 100}%`,
                    }}
                  />
                </div>
              </div>

              <div className="distribution-item">
                <div className="distribution-label">
                  <span className="distribution-dot moderate-dot"></span>
                  <span>Moderate</span>
                  <strong>{moderateCount}</strong>
                </div>
                <div className="distribution-track">
                  <div
                    className="distribution-fill moderate-fill"
                    style={{
                      width: `${(moderateCount / totalAnalyzed) * 100}%`,
                    }}
                  />
                </div>
              </div>

              <div className="distribution-item">
                <div className="distribution-label">
                  <span className="distribution-dot weak-dot"></span>
                  <span>Weak</span>
                  <strong>{weakCount}</strong>
                </div>
                <div className="distribution-track">
                  <div
                    className="distribution-fill weak-fill"
                    style={{
                      width: `${(weakCount / totalAnalyzed) * 100}%`,
                    }}
                  />
                </div>
              </div>

            </div>
          )}

          <p className="dashboard-disclaimer">
            Categories are based on PassGuard's current basic checklist score,
            not a complete password-security assessment.
          </p>
        </section>

        {/* QUICK ACTION */}

        <section className="dashboard-panel dashboard-quick-panel">
          <div className="dashboard-panel-heading">
            <div>
              <h3>Security Operations</h3>
              <p>Open the tools to assess or generate a password.</p>
            </div>
            <LockKeyhole size={20} />
          </div>

          <Fingerprint
            size={36}
            className="dashboard-workspace-fingerprint"
            aria-hidden="true"
          />

          <h4>Password Security Workspace</h4>

          <p>
            Check an existing password or generate a new one using your
            preferred character requirements.
          </p>

          <button
            type="button"
            className="dashboard-open-button"
            onClick={() => onOpenAnalyzer('checker')}
          >
            Open Password Analyzer
            <ArrowUpRight size={17} />
          </button>
        </section>

      </div>


    </div>
  )
}


// ==========================================
// ANALYZER PAGE
// ==========================================

function AnalyzerPage({ minLength, onAnalyze }) {
  return (
    <div className="content-page analyzer-page">
      <div className="section-heading">
        <div>
          <h2>How secure is my password?</h2>
          <p>Evaluate an existing password and understand how resistant it may be to guessing attacks.</p>
        </div>
        <span className="live-indicator">
          <span></span>
          READY TO ANALYZE
        </span>
      </div>
      <PasswordAnalyzer minLength={minLength} onAnalyze={onAnalyze} />
      <PasswordCrackEstimator />
    </div>
  )
}

function GeneratorPage({ generatorSettings, generatedPassword, onGeneratedPasswordChange, onGeneratorSettingsChange, onGenerated, wordlistSession, onWordlistSessionChange, wordlistIteratorRef }) {
  const [activeGeneratorTab, setActiveGeneratorTab] = useState(() => {
    try {
      const savedTab = sessionStorage.getItem('passguard.activeGeneratorTab')
      return ['secure', 'wordlist', 'crunch'].includes(savedTab) ? savedTab : 'secure'
    } catch {
      return 'secure'
    }
  })

  useEffect(() => {
    try {
      sessionStorage.setItem('passguard.activeGeneratorTab', activeGeneratorTab)
    } catch {
      // Generator tabs remain usable if session storage is unavailable.
    }
  }, [activeGeneratorTab])

  return (
    <div className="content-page generator-page">
      <div className="section-heading">
        <div>
          <h2>Password Generation Center</h2>
          <p>Create a secure password or build a custom wordlist for authorized security testing.</p>
        </div>
        <span className="live-indicator">
          <span></span>
          GENERATION CENTER
        </span>
      </div>

      <div className="generator-mode-tabs" role="tablist" aria-label="Password generation tools">
        <button type="button" role="tab" aria-selected={activeGeneratorTab === 'secure'} className={activeGeneratorTab === 'secure' ? 'active' : ''} onClick={() => setActiveGeneratorTab('secure')}>
          <ShieldCheck size={17} /> Secure Password
        </button>
        <button type="button" role="tab" aria-selected={activeGeneratorTab === 'wordlist'} className={activeGeneratorTab === 'wordlist' ? 'active' : ''} onClick={() => setActiveGeneratorTab('wordlist')}>
          <List size={17} /> Native Wordlist
        </button>
        <button type="button" role="tab" aria-selected={activeGeneratorTab === 'crunch'} className={activeGeneratorTab === 'crunch' ? 'active' : ''} onClick={() => setActiveGeneratorTab('crunch')}>
          <Terminal size={17} /> Crunch Engine
        </button>
      </div>

      {activeGeneratorTab === 'secure' ? (
        <PasswordGenerator initialSettings={generatorSettings} generatedPassword={generatedPassword} onGeneratedPasswordChange={onGeneratedPasswordChange} onSettingsChange={onGeneratorSettingsChange} onGenerated={onGenerated} />
      ) : activeGeneratorTab === 'wordlist' ? (
        <WordlistGenerator session={wordlistSession} onSessionChange={onWordlistSessionChange} iteratorRef={wordlistIteratorRef} />
      ) : <CrunchCenter />}
    </div>
  )
}

// ==========================================
// HISTORY PAGE
// ==========================================

function HistoryPage({ history, onClearHistory }) {
  return (
    <div className="content-page">
      <div className="section-heading">
        <div>
          <h2>Analysis History</h2>
          <p>Review your previous password assessment results.</p>
        </div>
        {history.length > 0 && (
          <button className="clear-history-button" onClick={onClearHistory}>
            <Trash2 size={15} />
            Clear history
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="empty-page-state">
          <History size={38} />
          <h3>No analysis history yet</h3>
          <p>Your completed password assessments will appear here.</p>
        </div>
      ) : (
        <div className="history-list">
          {history.map((item) => (
            <div className="history-item" key={item.id}>
              <div className="history-icon">
                <ShieldCheck size={20} />
              </div>
              <div className="history-details">
                <strong>Password assessment</strong>
                <span>{item.date}</span>
                <small>
                  {item.passedCount} of {item.totalChecks} requirements passed
                </small>
              </div>
              <div className="history-score">
                <strong>{item.score}/100</strong>
                <span>{item.strength}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="privacy-message">
        <ShieldCheck size={14} />
        History contains assessment results only. Actual passwords are never stored.
      </p>
    </div>
  )
}

// ==========================================
// SETTINGS PAGE
// ==========================================

function SettingsPage({ minLength, setMinLength, theme, onThemeChange }) {
  return (
    <div className="content-page">
      <div className="section-heading">
        <div>
          <h2>Security Settings</h2>
          <p>Configure the password checker requirements.</p>
        </div>
      </div>

      <div className="settings-card settings-appearance-card">
        <div className="settings-card-heading">
          <div className="settings-icon">
            <Sun size={21} />
          </div>
          <div>
            <strong>Appearance</strong>
            <p>Choose the PassGuard color theme. Your preference is saved on this device.</p>
          </div>
        </div>
        <ThemeControl theme={theme} onThemeChange={onThemeChange} />
        <p className="settings-note">Switch between the dark cybersecurity interface and a bright, easy-to-read light interface at any time.</p>
      </div>

      <div className="settings-card">
        <div className="settings-card-heading">
          <div className="settings-icon">
            <LockKeyhole size={21} />
          </div>
          <div>
            <strong>Minimum password length</strong>
            <p>Choose the minimum number of characters required by the checker.</p>
          </div>
        </div>

        <div className="settings-choice-row">
          {[8, 12, 16].map((value) => (
            <button
              key={value}
              type="button"
              className={`settings-choice ${minLength === value ? 'selected' : ''}`}
              onClick={() => setMinLength(value)}
            >
              {value} characters
            </button>
          ))}
        </div>

        <p className="settings-note">
          Current minimum: {minLength} characters. This setting changes the
          checker's length requirement; it does not guarantee password security.
        </p>
      </div>

      <div className="settings-card">
        <div className="settings-card-heading">
          <div className="settings-icon">
            <ShieldCheck size={21} />
          </div>
          <div>
            <strong>Privacy protection</strong>
            <p>PassGuard keeps actual passwords out of analysis history.</p>
          </div>
        </div>
        <span className="privacy-enabled">
          <Check size={15} /> Password retention disabled
        </span>
      </div>
    </div>
  )
}

// ==========================================
// HELP PAGE
// ==========================================


function HelpPage() {
  const [selectedTopic, setSelectedTopic] = useState(null)

  const helpTopics = [
    {
      id: 'checker',
      title: 'How to check your password using PassGuard?',
      category: 'PASSWORD ANALYSIS',
      icon: LockKeyhole,
      description:
        'Evaluate an existing password and identify which basic security requirements it meets.',
      steps: [
        { title: 'Open Password Analyzer', detail: 'Select Password Analyzer from the left navigation sidebar.' },
        { title: 'Choose Password Checker', detail: 'Select the Password Checker tab to open the evaluation tool.' },
        { title: 'Enter a password', detail: 'Type the password you want to evaluate into the password field. For privacy, use a test password while trying the application.' },
        { title: 'Show or hide the password', detail: 'Use the eye icon to reveal or hide the text while entering it.' },
        { title: 'Review the requirements', detail: 'PassGuard checks minimum length, uppercase letters, lowercase letters, numbers and special characters.' },
        { title: 'Run the assessment', detail: 'Select Analyze Password to record the assessment result.' },
        { title: 'Understand the result', detail: 'Review the requirement score, strength label and the individual requirements that passed.' },
      ],
      note: 'The current checker awards 20 points for each of five basic requirements. This is a preliminary checklist score, not a complete password-security audit or a guarantee that a password cannot be guessed.',
    },
    {
      id: 'generator',
      title: 'How to generate a secure password using PassGuard?',
      category: 'PASSWORD GENERATION',
      icon: KeyRound,
      description:
        'Create a new random password by selecting its length and the character types it can contain.',
      steps: [
        { title: 'Open Password Analyzer', detail: 'Select Password Analyzer from the left navigation sidebar.' },
        { title: 'Choose Password Generator', detail: 'Select the Password Generator tab to open the password creation tool.' },
        { title: 'Set the password length', detail: 'Move the slider to choose a length from 8 to 64 characters. A longer randomly generated password, such as 16 characters or more, is generally a stronger choice.' },
        { title: 'Choose uppercase letters', detail: 'Enable uppercase letters (A–Z) if you want capital letters included.' },
        { title: 'Choose lowercase letters', detail: 'Enable lowercase letters (a–z) if you want small letters included.' },
        { title: 'Choose numbers', detail: 'Enable numbers (0–9) to include digits.' },
        { title: 'Choose special characters', detail: 'Enable special characters to include supported symbols such as !, @, #, $, and %.' },
        { title: 'Exclude ambiguous characters (optional)', detail: 'Enable this option to omit characters that can be confused visually, such as O, 0, I and l.' },
        { title: 'Generate the password', detail: 'Select Generate Secure Password. PassGuard uses the browser cryptographic random-number API and includes at least one character from each selected category.' },
        { title: 'Review the result', detail: 'Review the generated password and the configuration indicator. If you change your requirements, generate a new password.' },
        { title: 'Copy and store it safely', detail: 'Select Copy and save the password in a trusted password manager. Do not share it or include it in screenshots.' },
      ],
      note: 'PassGuard uses the browser cryptographic random API for generation. The displayed configuration indicator is not a verified entropy calculation or cracking-time estimate. Never reuse an important real password in a public demonstration.',
    },
    {
      id: 'history',
      title: 'How to view and manage analysis history?',
      category: 'ANALYSIS HISTORY',
      icon: History,
      description:
        'Review previous assessment records and clear the current session history when needed.',
      steps: [
        { title: 'Open Analysis History', detail: 'Select Analysis History from the left navigation sidebar.' },
        { title: 'Review your records', detail: 'The page lists assessments completed during the current application session.' },
        { title: 'Check assessment details', detail: 'Each record shows its date and time, score, strength label and number of requirements passed.' },
        { title: 'Compare results', detail: 'Compare the recorded scores to see whether later test passwords meet more of the basic requirements.' },
        { title: 'Clear the records', detail: 'Select Clear History to remove the assessment records currently held by the application.' },
      ],
      note: 'History records contain assessment results, not the password text. In the current frontend implementation, history is held in application memory and is cleared when the page is refreshed.',
    },
    {
      id: 'score',
      title: 'How to understand your password security score?',
      category: 'SECURITY SCORES',
      icon: Activity,
      description:
        'Learn what the current checklist score means and how to interpret its requirements.',
      steps: [
        { title: 'Run a password check', detail: 'Open Password Checker, enter a test password and select Analyze Password.' },
        { title: 'Review the five checks', detail: 'The current checker evaluates minimum length, uppercase letters, lowercase letters, numbers and special characters.' },
        { title: 'Understand the points', detail: 'Each passed requirement contributes 20 points, giving a checklist score from 0 to 100.' },
        { title: 'Read the strength label', detail: 'The interface groups the checklist score into Weak, Moderate, Strong or Very Strong.' },
        { title: 'Find what to improve', detail: 'Look for requirements marked as not passed and consider improving those characteristics.' },
        { title: 'Run the check again', detail: 'After changing the test password, run another assessment to see how the checklist result changes.' },
      ],
      note: 'A score of 100 means all five basic checks passed; it does not prove that a password is secure. The current score does not yet measure password entropy, detect breached passwords, or estimate real-world cracking time.',
    },
    {
      id: 'privacy',
      title: 'How does PassGuard protect your password privacy?',
      category: 'PRIVACY & SECURITY',
      icon: ShieldCheck,
      description:
        'Understand what the current frontend stores and how to handle passwords safely.',
      steps: [
        { title: 'Password checking', detail: 'The current checker evaluates the entered password in the browser.' },
        { title: 'Password generation', detail: 'The generator creates passwords in the browser using its cryptographic random API.' },
        { title: 'Assessment history', detail: 'The history record stores the assessment score, strength label, requirement counts and timestamp, rather than the password text.' },
        { title: 'Avoid sharing secrets', detail: 'Do not send real passwords in screenshots, support requests, chat messages or public repositories.' },
        { title: 'Use a password manager', detail: 'Store important generated passwords in a reputable password manager rather than in notes or screenshots.' },
      ],
      note: 'This describes the current frontend behavior. The complete privacy and data-flow claims must be checked again after the backend is connected and before the application is deployed.',
    },
  ]

  const topic = helpTopics.find((item) => item.id === selectedTopic)

  if (topic) {
    const TopicIcon = topic.icon

    return (
      <div className="content-page help-page">
        <button
          type="button"
          className="help-back-button"
          onClick={() => setSelectedTopic(null)}
        >
          <ArrowUpRight size={16} className="back-arrow" />
          Back to Help & Support
        </button>

        <div className="help-detail-card">
          <div className="help-detail-heading">
            <div className="help-icon">
              <TopicIcon size={24} />
            </div>
            <div>
              <span className="eyebrow">{topic.category}</span>
              <h2>{topic.title}</h2>
              <p>{topic.description}</p>
            </div>
          </div>

          <div className="help-detail-content">
            <h3>Step-by-step instructions</h3>
            <ol className="help-steps">
              {topic.steps.map((step, index) => (
                <li key={`${topic.id}-${index}`}>
                  <span className="help-step-number">{index + 1}</span>
                  <div className="help-step-content">
                    <strong>{step.title}</strong>
                    <p>{step.detail}</p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="help-note">
              <Info size={19} />
              <div>
                <strong>Important information</strong>
                <p>{topic.note}</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="content-page help-page">
      <div className="section-heading">
        <div>
          <h2>How can we help you?</h2>
          <p>Select a topic to open its detailed instructions.</p>
        </div>
      </div>

      <div className="help-topic-list">
        {helpTopics.map((item) => {
          const TopicIcon = item.icon

          return (
            <button
              type="button"
              className="help-topic-link"
              key={item.id}
              onClick={() => setSelectedTopic(item.id)}
            >
              <span className="help-icon">
                <TopicIcon size={21} />
              </span>
              <span className="help-topic-text">
                <strong>{item.title}</strong>
                <small>{item.description}</small>
              </span>
              <ArrowUpRight size={19} className="help-topic-arrow" />
            </button>
          )
        })}
      </div>

      <div className="help-contact-note">
        <ShieldCheck size={18} />
        <span>PassGuard Security Center — Help and documentation</span>
      </div>
    </div>
  )
}


// ==========================================
// AUTHENTICATION AND ACCOUNT PAGES
// ==========================================

const API_BASE = import.meta.env.VITE_API_BASE_URL || ''

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const data = response.status === 204 ? null : await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data?.detail || 'The request could not be completed.')
  return data
}

// Share one verification request across React StrictMode's development effect replay.
const emailVerificationRequests = new Map()

function verifyEmailTokenOnce(token) {
  if (!emailVerificationRequests.has(token)) {
    const request = apiRequest('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    }).catch((error) => {
      emailVerificationRequests.delete(token)
      throw error
    })
    emailVerificationRequests.set(token, request)
  }
  return emailVerificationRequests.get(token)
}

function LoginPage({ onLogin }) {
  const initialPath = window.location.pathname
  const initialParams = new URLSearchParams(window.location.search)
  const initialToken = initialParams.get('token') || ''
  const initialMode = initialPath === '/verify-email' ? 'verify'
    : initialPath === '/reset-password' ? 'reset' : 'login'

  const [mode, setMode] = useState(initialMode)
  const [token] = useState(initialToken)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [error, setError] = useState(() => initialMode === 'verify' && !initialToken ? 'This verification link is missing its token.' : '')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (initialMode === 'verify' || initialMode === 'reset') {
      window.history.replaceState(window.history.state, '', initialPath)
    }
  }, [initialMode, initialPath])

  useEffect(() => {
    if (initialMode !== 'verify') return
    let mounted = true
    if (!initialToken) return undefined
    setBusy(true)
    verifyEmailTokenOnce(initialToken).then((data) => {
      if (mounted) setNotice(data?.message || 'Email verified successfully. You can now sign in.')
    }).catch((err) => {
      if (mounted) setError(err.message)
    }).finally(() => {
      if (mounted) setBusy(false)
    })
    return () => { mounted = false }
  }, [initialMode, initialToken])

  function switchMode(nextMode) {
    setMode(nextMode)
    setError('')
    setNotice('')
    setUsername('')
    setDisplayName('')
    setEmail('')
    setPassword('')
    setConfirmPassword('')
    setShowPassword(false)
    setShowConfirmPassword(false)
    if (window.location.pathname !== '/') window.history.replaceState({}, '', '/')
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    try {
      if (mode === 'register') {
        if (password !== confirmPassword) throw new Error('The passwords do not match.')
        const data = await apiRequest('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            username: username.trim(),
            display_name: displayName.trim(),
            email: email.trim(),
            password,
          }),
        })
        setMode('login')
        setPassword('')
        setConfirmPassword('')
        setShowPassword(false)
        setShowConfirmPassword(false)
        setNotice(data?.message || 'Registration successful. Check your email for a verification link.')
      } else if (mode === 'forgot') {
        const data = await apiRequest('/api/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        })
        setNotice(data?.message || 'If an eligible account exists, a password reset email will be sent.')
      } else if (mode === 'resend') {
        const data = await apiRequest('/api/auth/resend-verification', {
          method: 'POST',
          body: JSON.stringify({ email: email.trim() }),
        })
        setNotice(data?.message || 'If an eligible account exists, a verification email will be sent.')
      } else if (mode === 'reset') {
        if (password !== confirmPassword) throw new Error('The passwords do not match.')
        const data = await apiRequest('/api/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token, new_password: password }),
        })
        setNotice(data?.message || 'Password reset successfully. Please sign in with your new password.')
        setPassword('')
        setConfirmPassword('')
        setMode('login')
        window.history.replaceState({}, '', '/')
      } else {
        await onLogin(username.trim(), password)
      }
    } catch (err) {
      setError(err instanceof TypeError
        ? 'Cannot connect to the PassGuard server. Please start the FastAPI backend in a separate terminal, then try again.'
        : err.message)
    } finally {
      setBusy(false)
    }
  }

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword
  const isPasswordMode = mode === 'login' || mode === 'register' || mode === 'reset'
  const title = {
    login: 'Welcome to PassGuard',
    register: 'Create your PassGuard account',
    forgot: 'Recover your account',
    resend: 'Resend verification email',
    reset: 'Choose a new password',
    verify: 'Verify your email address',
  }[mode]
  const subtitle = {
    login: 'Sign in to access your Password Security Analyzer.',
    register: 'Register with your email address, username and password.',
    forgot: 'Enter the email address linked to your PassGuard account.',
    resend: 'Enter the email address you used when registering.',
    reset: 'Create a new password for your PassGuard account.',
    verify: 'We are checking your one-time verification link.',
  }[mode]

  return <main className="auth-screen"><div className="auth-glow auth-glow-one"/><div className="auth-glow auth-glow-two"/>
    <form className="auth-card" onSubmit={submit}>
      <div className="auth-brand-mark"><ShieldCheck size={30}/></div>
      <div className="auth-eyebrow">SECURITY OPERATIONS WORKSPACE</div>
      <h1>{title}</h1>
      <p className="auth-subtitle">{subtitle}</p>

      {mode === 'register' && <>
        <label htmlFor="register-display-name">Display name</label>
        <input id="register-display-name" autoComplete="name" value={displayName} onChange={e => setDisplayName(e.target.value)} placeholder="Enter your display name" maxLength={60} required />
      </>}

      {(mode === 'register' || mode === 'forgot' || mode === 'resend') && <>
        <label htmlFor="auth-email">Email address</label>
        <input id="auth-email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com" maxLength={254} required />
      </>}

      {(mode === 'login' || mode === 'register') && <>
        <label htmlFor="login-username">Username</label>
        <input id="login-username" autoComplete="username" value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter your username" minLength={mode === 'register' ? 3 : 1} maxLength={32} required />
        {mode === 'register' && <small className="auth-form-hint">3–32 characters. Use letters, numbers, dots, underscores or hyphens.</small>}
      </>}

      {isPasswordMode && <>
        <label htmlFor="login-password">{mode === 'login' ? 'Password' : 'New password'}</label>
        <div className="auth-password-field">
          <input id="login-password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={e => setPassword(e.target.value)} placeholder={mode === 'login' ? 'Enter your password' : 'At least 7 characters'} minLength={mode === 'login' ? 1 : 7} maxLength={128} required />
          <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button>
        </div>
      </>}

      {(mode === 'register' || mode === 'reset') && <>
        {mode === 'register' && <small className="auth-form-hint">At least 7 characters. Choose a unique password that you do not use elsewhere.</small>}
        <label htmlFor="register-confirm-password">Confirm password</label>
        <div className="auth-password-field auth-confirm-wrap">
          <input id="register-confirm-password" type={showConfirmPassword ? 'text' : 'password'} autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Re-enter your password" minLength={7} maxLength={128} required aria-invalid={passwordsMismatch} aria-describedby={confirmPassword.length > 0 ? 'password-match-feedback' : undefined} />
          <button type="button" aria-label={showConfirmPassword ? 'Hide confirmation password' : 'Show confirmation password'} onClick={() => setShowConfirmPassword(v => !v)}>{showConfirmPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button>
        </div>
        {confirmPassword.length > 0 && <div id="password-match-feedback" className={`password-match-feedback ${passwordsMatch ? 'matched' : 'not-matched'}`} role="status">
          {passwordsMatch ? <><Check size={14}/> Passwords match</> : <><X size={14}/> Passwords do not match</>}
        </div>}
      </>}

      {notice && <div className="auth-success" role="status">{notice}</div>}
      {error && <div className="auth-error" role="alert">{error}</div>}

      {mode !== 'verify' && <button className="auth-submit" type="submit" disabled={busy || ((mode === 'register' || mode === 'reset') && (!passwordsMatch || password.length < 7))}>
        {busy ? 'Please wait…' : ({ login: 'Sign In', register: 'Create Account', forgot: 'Send reset link', resend: 'Send verification link', reset: 'Reset password' }[mode])} <ArrowUpRight size={17}/>
      </button>}
      {mode === 'verify' && busy && <div className="auth-loading-inline">Verifying your email securely…</div>}

      <div className="auth-switch">
        {mode === 'login' ? <>
          <div className="auth-recovery-links">
            <button type="button" onClick={() => switchMode('forgot')}>Forgot password?</button>
            <button type="button" onClick={() => switchMode('resend')}>Resend verification email</button>
          </div>
          New to PassGuard? <button type="button" onClick={() => switchMode('register')}>Create an account</button>
        </> : mode === 'verify' ? <button type="button" onClick={() => switchMode('login')}>Continue to Sign In</button>
          : <button type="button" onClick={() => switchMode('login')}>Back to Sign In</button>}
      </div>
      <div className="auth-footnote"><LockKeyhole size={14}/> Protected access · Passwords are securely hashed</div>
    </form>
  </main>
}

function ProfilePage({ currentUser, onProfileUpdated, onPasswordChanged }) {
  const [username, setUsername] = useState(currentUser.username || '')
  const [usernamePassword, setUsernamePassword] = useState('')
  const [displayName, setDisplayName] = useState(currentUser.display_name || '')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [usernameBusy, setUsernameBusy] = useState(false)
  const [usernameEditing, setUsernameEditing] = useState(false)
  const [displayNameEditing, setDisplayNameEditing] = useState(false)
  const usernameSectionRef = useRef(null)
  const displayNameSectionRef = useRef(null)

  // Abandon an unfinished username draft when the user clicks outside its editor.
  useEffect(() => {
    if (!usernameEditing || usernameBusy) return undefined

    function handleOutsidePointerDown(event) {
      if (usernameSectionRef.current && !usernameSectionRef.current.contains(event.target)) {
        setUsername(currentUser.username || '')
        setUsernamePassword('')
        setUsernameEditing(false)
      }
    }

    document.addEventListener('pointerdown', handleOutsidePointerDown)
    return () => document.removeEventListener('pointerdown', handleOutsidePointerDown)
  }, [usernameEditing, usernameBusy, currentUser.username])

  // Apply the same discard-on-outside-click behaviour to the display-name editor.
  useEffect(() => {
    if (!displayNameEditing) return undefined

    function handleDisplayNameOutsidePointerDown(event) {
      if (displayNameSectionRef.current && !displayNameSectionRef.current.contains(event.target)) {
        setDisplayName(currentUser.display_name || '')
        setDisplayNameEditing(false)
      }
    }

    document.addEventListener('pointerdown', handleDisplayNameOutsidePointerDown)
    return () => document.removeEventListener('pointerdown', handleDisplayNameOutsidePointerDown)
  }, [displayNameEditing, currentUser.display_name])

  async function changeUsername(e) {
    e.preventDefault()
    setMessage('')
    setError('')
    setUsernameBusy(true)

    try {
      const data = await apiRequest('/api/profile/username', {
        method: 'PATCH',
        body: JSON.stringify({
          username: username.trim(),
          current_password: usernamePassword,
        }),
      })
      onProfileUpdated(data)
      setUsername(data.username)
      setUsernamePassword('')
      setUsernameEditing(false)
      setMessage('Username updated successfully.')
    } catch (err) {
      setError(err.message)
    } finally {
      setUsernameBusy(false)
    }
  }

  async function saveProfile(e) {
    e.preventDefault()
    setMessage('')
    setError('')
    try {
      const data = await apiRequest('/api/profile', {
        method: 'PATCH',
        body: JSON.stringify({ display_name: displayName }),
      })
      onProfileUpdated(data)
      setDisplayName(data.display_name || displayName)
      setDisplayNameEditing(false)
      setMessage('Display name updated successfully.')
    } catch (err) {
      setError(err.message)
    }
  }

  async function changePassword(e) {
    e.preventDefault()
    setMessage('')
    setError('')
    try {
      await apiRequest('/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setMessage('Password changed. Please sign in again.')
      onPasswordChanged?.()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="content-page account-page">
      <div className="section-heading">
        <div>
          <h2>My Profile</h2>
          <p>Manage your PassGuard account information and password.</p>
        </div>
      </div>

      <div className="account-grid">
        <section className="account-card">
          <div className="account-card-title">
            <UserRound />
            <div>
              <h3>Account information</h3>
              <p>Your registered account details</p>
            </div>
          </div>

          <div className="account-identity">
            <div className="account-avatar">
              {(currentUser.display_name || currentUser.username).slice(0, 2).toUpperCase()}
            </div>
            <div>
              <strong>{currentUser.display_name || currentUser.username}</strong>
              <span>@{currentUser.username}</span>
            </div>
            <span className={`role-pill ${currentUser.role}`}>{currentUser.role}</span>
          </div>

          <div className="username-section" ref={usernameSectionRef}>
            <div className="username-section-heading">
              <label htmlFor="profile-username-display">Username</label>
              <button
                type="button"
                className={`username-edit-button${usernameEditing ? ' is-editing' : ''}`}
                onClick={() => {
                  if (usernameEditing) return
                  setUsername(currentUser.username || '')
                  setUsernamePassword('')
                  setError('')
                  setMessage('')
                  setUsernameEditing(true)
                }}
                disabled={usernameEditing || usernameBusy}
                aria-label="Edit username"
                title={usernameEditing ? 'Use Save username or Cancel below' : 'Edit username'}
              >
                <Pencil size={15} />
              </button>
            </div>

            {!usernameEditing ? (
              <div className="username-display-row">
                <input
                  id="profile-username-display"
                  value={currentUser.username}
                  readOnly
                  aria-label="Current username"
                />
              </div>
            ) : (
              <form onSubmit={changeUsername} className="account-form username-change-form">
                <input
                  id="profile-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  minLength={3}
                  maxLength={32}
                  pattern="[A-Za-z0-9_.-]{3,32}"
                  autoComplete="username"
                  aria-describedby="username-guidance"
                  autoFocus
                />
                <small id="username-guidance">
                  3–32 characters. Use letters, numbers, dots, underscores or hyphens.
                  Your change stays here until you choose Save username or Cancel.
                </small>

                <label htmlFor="username-current-password">Confirm with current password</label>
                <input
                  id="username-current-password"
                  type="password"
                  value={usernamePassword}
                  onChange={(e) => setUsernamePassword(e.target.value)}
                  autoComplete="current-password"
                  maxLength={128}
                  required
                />
                <small className="username-password-hint">
                  Enter your current PassGuard password to authorize this change.
                </small>
                <div className="username-edit-actions">
                  <button
                    className="auth-submit account-submit"
                    type="submit"
                    disabled={usernameBusy}
                  >
                    {usernameBusy ? 'Updating…' : 'Save username'}
                  </button>
                  <button
                    className="username-cancel-button"
                    type="button"
                    disabled={usernameBusy}
                    onClick={() => {
                      setUsername(currentUser.username || '')
                      setUsernamePassword('')
                      setUsernameEditing(false)
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="display-name-section" ref={displayNameSectionRef}>
            <div className="username-section-heading">
              <label htmlFor="profile-display-readonly">Display name</label>
              <button
                type="button"
                className={`username-edit-button${displayNameEditing ? ' is-editing' : ''}`}
                onClick={() => {
                  if (displayNameEditing) return
                  setDisplayName(currentUser.display_name || '')
                  setError('')
                  setMessage('')
                  setDisplayNameEditing(true)
                }}
                disabled={displayNameEditing}
                aria-label="Edit display name"
                title={displayNameEditing ? 'Use Save display name or Cancel below' : 'Edit display name'}
              >
                <Pencil size={15} />
              </button>
            </div>

            {!displayNameEditing ? (
              <div className="username-display-row">
                <input
                  id="profile-display-readonly"
                  value={currentUser.display_name || ''}
                  readOnly
                  aria-label="Current display name"
                />
              </div>
            ) : (
              <form onSubmit={saveProfile} className="account-form display-name-change-form">
                <input
                  id="profile-display"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                  minLength={1}
                  maxLength={60}
                  autoFocus
                />
                <small>Change your display name (up to 60 characters). Click outside to discard your draft.</small>
                <div className="username-edit-actions">
                  <button className="auth-submit account-submit" type="submit">
                    Save display name
                  </button>
                  <button
                    className="username-cancel-button"
                    type="button"
                    onClick={() => {
                      setDisplayName(currentUser.display_name || '')
                      setDisplayNameEditing(false)
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="account-meta">
            <span>Account status</span>
            <strong>{currentUser.is_active ? 'Active' : 'Inactive'}</strong>
          </div>
          <div className="account-meta">
            <span>Role</span>
            <strong>{currentUser.role}</strong>
          </div>
        </section>

        <section className="account-card">
          <div className="account-card-title">
            <LockKeyhole />
            <div>
              <h3>Change password</h3>
              <p>Choose a strong, unique password.</p>
            </div>
          </div>
          <form onSubmit={changePassword} className="account-form">
            <label htmlFor="current-password">Current password</label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              maxLength={128}
              required
            />
            <label htmlFor="new-password">New password</label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={7}
              maxLength={128}
              required
            />
            <small>Use at least 7 characters. Never reuse a password from another account.</small>
            <button className="auth-submit account-submit" type="submit">
              Update password
            </button>
          </form>
        </section>
      </div>

      {message && <div className="account-success" role="status">{message}</div>}
      {error && <div className="auth-error account-message" role="alert">{error}</div>}
    </div>
  )
}

function UserMaintenancePage() {
  const [users, setUsers] = useState([])
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState('user')
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [editingEmailUser, setEditingEmailUser] = useState(null)
  const [editingEmail, setEditingEmail] = useState('')
  const [busyUserId, setBusyUserId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadUsers = useCallback(async () => {
    try {
      const data = await apiRequest('/api/users')
      setUsers(Array.isArray(data) ? data : [])
    } catch (err) {
      setError(err.message)
    }
  }, [])
  useEffect(() => { loadUsers() }, [loadUsers])

  async function createUser(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    try {
      const data = await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({ username: username.trim(), display_name: displayName.trim(), email: email.trim(), password, role }),
      })
      setUsername('')
      setDisplayName('')
      setEmail('')
      setPassword('')
      setRole('user')
      setMessage(data?.message || 'User created. A verification email has been sent.')
      await loadUsers()
    } catch (err) {
      setError(err.message)
    }
  }

  async function toggleUser(user) {
    setError('')
    setMessage('')
    setBusyUserId(user.id)
    try {
      const data = await apiRequest(`/api/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ is_active: !user.is_active }),
      })
      setMessage(data?.message || 'User status updated.')
      await loadUsers()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyUserId(null)
    }
  }

  async function deleteUser(user) {
    if (!window.confirm(`Delete the account “${user.username}”? This cannot be undone.`)) return
    setError('')
    setMessage('')
    setBusyUserId(user.id)
    try {
      await apiRequest(`/api/users/${user.id}`, { method: 'DELETE' })
      setMessage(`Account @${user.username} deleted.`)
      await loadUsers()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyUserId(null)
    }
  }

  async function resendVerification(user) {
    setError('')
    setMessage('')
    setBusyUserId(user.id)
    try {
      const data = await apiRequest(`/api/users/${user.id}/resend-verification`, { method: 'POST' })
      setMessage(data?.message || 'Verification email sent.')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyUserId(null)
    }
  }

  function beginEmailEdit(user) {
    setEditingEmailUser(user.id)
    setEditingEmail(user.email || '')
    setError('')
    setMessage('')
  }

  async function saveEmail(user) {
    setError('')
    setMessage('')
    setBusyUserId(user.id)
    try {
      const data = await apiRequest(`/api/users/${user.id}/email`, {
        method: 'PATCH',
        body: JSON.stringify({ email: editingEmail.trim() }),
      })
      setEditingEmailUser(null)
      setEditingEmail('')
      setMessage(data?.message || 'Email updated. The user must verify the new address.')
      await loadUsers()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusyUserId(null)
    }
  }

  const filteredUsers = users.filter((user) => {
    const term = searchTerm.trim().toLowerCase()
    const matchesSearch = !term || [user.username, user.display_name, user.email].some(value => String(value || '').toLowerCase().includes(term))
    const matchesStatus = filterStatus === 'all'
      || (filterStatus === 'active' && user.is_active)
      || (filterStatus === 'inactive' && !user.is_active)
      || (filterStatus === 'verified' && user.email_verified)
      || (filterStatus === 'unverified' && !user.email_verified)
    return matchesSearch && matchesStatus
  })

  return <div className="content-page account-page">
    <div className="section-heading"><div><h2>User Maintenance</h2><p>Create and manage PassGuard accounts. This area is restricted to administrators.</p></div></div>

    <section className="account-card user-create-card">
      <div className="account-card-title"><UserPlus/><div><h3>Create user</h3><p>New accounts require email verification before sign-in.</p></div></div>
      <form className="user-create-form" onSubmit={createUser}>
        <div><label htmlFor="admin-new-username">Username</label><input id="admin-new-username" value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={32} pattern="[A-Za-z0-9_.-]+" placeholder="e.g. analyst01" required/></div>
        <div><label htmlFor="admin-new-display">Display name</label><input id="admin-new-display" value={displayName} onChange={e=>setDisplayName(e.target.value)} maxLength={60} placeholder="Full name" required/></div>
        <div><label htmlFor="admin-new-email">Email address</label><input id="admin-new-email" type="email" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254} placeholder="user@example.com" required/></div>
        <div><label htmlFor="admin-new-password">Temporary password</label><input id="admin-new-password" type="password" value={password} onChange={e=>setPassword(e.target.value)} minLength={7} maxLength={128} placeholder="At least 7 characters" required/></div>
        <div><label htmlFor="admin-new-role">Role</label><select id="admin-new-role" value={role} onChange={e=>setRole(e.target.value)}><option value="user">User</option><option value="admin">Admin</option></select></div>
        <button className="auth-submit" type="submit">Create account</button>
      </form>
    </section>

    {message && <div className="account-success" role="status">{message}</div>}
    {error && <div className="auth-error account-message" role="alert">{error}</div>}

    <section className="account-card user-list-card">
      <div className="account-card-title"><Users/><div><h3>Registered users</h3><p>{filteredUsers.length} of {users.length} account(s)</p></div></div>
      <div className="user-list-tools">
        <div className="user-search"><Search size={17}/><input aria-label="Search users" value={searchTerm} onChange={e=>setSearchTerm(e.target.value)} placeholder="Search username, name or email"/></div>
        <select aria-label="Filter users" value={filterStatus} onChange={e=>setFilterStatus(e.target.value)}>
          <option value="all">All accounts</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="verified">Email verified</option><option value="unverified">Email unverified</option>
        </select>
        <button type="button" className="user-refresh-button" onClick={loadUsers}>Refresh</button>
      </div>
      <div className="user-table-wrap"><table className="user-table">
        <thead><tr><th>User</th><th>Email</th><th>Role</th><th>Account</th><th>Verification</th><th>Created</th><th>Actions</th></tr></thead>
        <tbody>{filteredUsers.map(user=><tr key={user.id}>
          <td><strong>{user.display_name || user.username}</strong><small>@{user.username}</small></td>
          <td><div className="admin-user-email">{user.email || <span className="muted">Not provided</span>}</div>
            {editingEmailUser === user.id ? <div className="admin-email-editor"><input type="email" aria-label={`New email for ${user.username}`} value={editingEmail} onChange={e=>setEditingEmail(e.target.value)} placeholder="New email address"/><button type="button" disabled={busyUserId===user.id || !editingEmail.trim()} onClick={()=>saveEmail(user)}>Save</button><button type="button" onClick={()=>setEditingEmailUser(null)}>Cancel</button></div>
              : <button type="button" className="admin-inline-action" onClick={()=>beginEmailEdit(user)}>{user.email ? 'Change email' : 'Add email'}</button>}
          </td>
          <td><span className={`role-pill ${user.role}`}>{user.role}</span></td>
          <td><span className={`status-pill ${user.is_active ? 'active' : 'inactive'}`}>{user.is_active ? 'Active' : 'Inactive'}</span></td>
          <td><span className={`status-pill ${user.email_verified ? 'active' : 'inactive'}`}>{user.email_verified ? 'Verified' : (user.email ? 'Unverified' : 'No email')}</span></td>
          <td>{user.created_at ? new Date(user.created_at).toLocaleDateString() : '—'}</td>
          <td><div className="user-actions admin-user-actions">
            {user.email && !user.email_verified && <button type="button" disabled={busyUserId===user.id} onClick={()=>resendVerification(user)}>Resend verification</button>}
            <button type="button" disabled={busyUserId===user.id} onClick={()=>toggleUser(user)} title={user.is_active ? 'Deactivate user' : 'Activate user'}>{user.is_active ? <UserX size={16}/> : <UserCheck size={16}/>} {user.is_active ? 'Deactivate' : 'Activate'}</button>
            <button type="button" className="user-delete" disabled={busyUserId===user.id} onClick={()=>deleteUser(user)}><Trash2 size={15}/> Delete</button>
          </div></td>
        </tr>)}</tbody>
      </table>{filteredUsers.length===0 && <p className="empty-users">No matching user accounts found.</p>}</div>
      <p className="admin-privacy-note"><LockKeyhole size={14}/> Passwords, password hashes and personal vault contents are never displayed here.</p>
    </section>
  </div>
}


// ==========================================
// RESET DATA PAGE
// ==========================================

function ResetDataPage({ onReset, busyCategory }) {
  const options = [
    { id: 'dashboard', title: 'Erase Dashboard data', description: 'Clears dashboard metrics and the latest dashboard assessment snapshot. Analysis History remains untouched.' },
    { id: 'analyzer', title: 'Erase Password Analyzer data', description: 'Deletes saved assessment history and resets the analyzer minimum-length preference. Dashboard data remains untouched.' },
    { id: 'generator', title: 'Erase Password Generator data', description: 'Resets generator preferences and non-sensitive generation activity. Generated passwords are never stored.' },
  ]

  return (
    <div className="content-page reset-data-page">
      <div className="section-heading">
        <div><h2>Reset Workspace Data</h2><p>Choose exactly which PassGuard workspace data to erase for your account.</p></div>
      </div>
      <div className="reset-safety-note"><ShieldCheck size={19}/><div><strong>Password Vault is protected</strong><p>All reset options below preserve your Vault setup and every encrypted credential. You can still delete individual credentials from inside the unlocked Vault.</p></div></div>
      <div className="reset-options">
        {options.map((option) => (
          <section className="reset-option-card" key={option.id}>
            <div><h3>{option.title}</h3><p>{option.description}</p></div>
            <button type="button" className="reset-category-button" disabled={Boolean(busyCategory)} onClick={() => onReset(option.id)}>{busyCategory === option.id ? 'Erasing…' : 'Erase this data'}</button>
          </section>
        ))}
      </div>
      <section className="reset-everything-card">
        <div><h3>Erase Everything</h3><p>Erases Dashboard, Password Analyzer and Password Generator workspace data for this account. Your login account and Password Vault entries remain safe.</p></div>
        <button type="button" className="reset-everything-button" disabled={Boolean(busyCategory)} onClick={() => onReset('all')}><Trash2 size={16}/>{busyCategory === 'all' ? 'Erasing…' : 'Erase all workspace data'}</button>
      </section>
      <p className="reset-data-footnote"><LockKeyhole size={14}/> Resets apply only to the currently signed-in account and cannot be undone.</p>
    </div>
  )
}

// ==========================================
// MAIN APPLICATION
// ==========================================

function App() {
  const DEFAULT_GENERATOR = {
    length: 20, uppercase: true, lowercase: true, numbers: true,
    symbols: true, excludeAmbiguous: true,
  }
  const [theme, setTheme] = useState(() => {
    try {
      const savedTheme = localStorage.getItem('passguard.theme')
      return savedTheme === 'light' ? 'light' : 'dark'
    } catch {
      return 'dark'
    }
  })

  const handleThemeChange = useCallback((nextTheme) => {
    if (nextTheme !== 'light' && nextTheme !== 'dark') return
    setTheme(nextTheme)
    try {
      localStorage.setItem('passguard.theme', nextTheme)
    } catch {
      // Theme still changes for the current session if storage is unavailable.
    }
  }, [])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.documentElement.style.colorScheme = theme
  }, [theme])

  const [activePage, setActivePage] = useState(() => {
    const allowedPages = [
      'dashboard', 'analyzer', 'generator', 'history',
      'vault', 'profile', 'settings', 'reset', 'help', 'users'
    ]
    try {
      const savedPage = sessionStorage.getItem('passguard.activePage')
      return allowedPages.includes(savedPage) ? savedPage : 'dashboard'
    } catch {
      return 'dashboard'
    }
  })

  useEffect(() => {
    try {
      sessionStorage.setItem('passguard.activePage', activePage)
    } catch {
      // Page navigation still works if session storage is unavailable.
    }
  }, [activePage])
  const [minLength, setMinLength] = useState(8)
  const [history, setHistory] = useState([])
  const [dashboardHistory, setDashboardHistory] = useState([])
  const [lastAnalysis, setLastAnalysis] = useState(null)
  const [generatorData, setGeneratorData] = useState({ settings: DEFAULT_GENERATOR, generatedCount: 0, lastGeneratedAt: null })
  const [generatedPassword, setGeneratedPassword] = useState('')
  const [currentUser, setCurrentUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [workspaceLoading, setWorkspaceLoading] = useState(false)
  const [resetBusy, setResetBusy] = useState('')
  const [resetNotice, setResetNotice] = useState('')
  const [resetError, setResetError] = useState('')
  const [generatorMountKey, setGeneratorMountKey] = useState(0)
  const [wordlistSession, setWordlistSession] = useState(null)
  const wordlistIteratorRef = useRef(null)

  async function loadWorkspace() {
    setWorkspaceLoading(true)
    try {
      const data = await apiRequest('/api/workspace/data')
      const analyzer = data?.analyzer || {}
      const dashboard = data?.dashboard || {}
      const generator = data?.generator || {}
      const savedHistory = Array.isArray(analyzer.history) ? analyzer.history : []
      const savedDashboardHistory = Array.isArray(dashboard.history) ? dashboard.history : []
      setHistory(savedHistory)
      setDashboardHistory(savedDashboardHistory)
      setLastAnalysis(dashboard.lastAnalysis || null)
      setMinLength([8, 12, 16].includes(analyzer.minLength) ? analyzer.minLength : 8)
      setGeneratorData({
        settings: { ...DEFAULT_GENERATOR, ...(generator.settings || {}) },
        generatedCount: Number.isInteger(generator.generatedCount) ? generator.generatedCount : 0,
        lastGeneratedAt: generator.lastGeneratedAt || null,
      })
    } catch (error) {
      setResetError(`Could not load saved workspace data: ${error.message}`)
    } finally {
      setWorkspaceLoading(false)
    }
  }

  useEffect(() => {
    let mounted = true
    apiRequest('/api/auth/me')
      .then(async (user) => {
        if (!mounted) return
        setCurrentUser(user)
        try {
          const data = await apiRequest('/api/workspace/data')
          if (!mounted) return
          const analyzer = data?.analyzer || {}
          const dashboard = data?.dashboard || {}
          const generator = data?.generator || {}
          const defaults = { length: 20, uppercase: true, lowercase: true, numbers: true, symbols: true, excludeAmbiguous: true }
          setHistory(Array.isArray(analyzer.history) ? analyzer.history : [])
          setDashboardHistory(Array.isArray(dashboard.history) ? dashboard.history : [])
          setLastAnalysis(dashboard.lastAnalysis || null)
          setMinLength([8, 12, 16].includes(analyzer.minLength) ? analyzer.minLength : 8)
          setGeneratorData({ settings: { ...defaults, ...(generator.settings || {}) }, generatedCount: Number.isInteger(generator.generatedCount) ? generator.generatedCount : 0, lastGeneratedAt: generator.lastGeneratedAt || null })
        } catch (error) {
          if (mounted) setResetError(`Could not load saved workspace data: ${error.message}`)
        }
      })
      .catch(() => { if (mounted) setCurrentUser(null) })
      .finally(() => { if (mounted) setAuthLoading(false) })
    return () => { mounted = false }
  }, [])

  async function handleLogin(username, password) {
    await apiRequest('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password }) })
    const user = await apiRequest('/api/auth/me')
    setCurrentUser(user)
    // Keep the last selected page when authentication is renewed after a browser refresh.
    // Logout already resets the page to Dashboard.
    await loadWorkspace()
  }

  async function handleLogout() {
    try { await apiRequest('/api/auth/logout', { method: 'POST' }) }
    finally {
      setCurrentUser(null); setHistory([]); setDashboardHistory([]); setLastAnalysis(null)
      setGeneratorData({ settings: { length: 20, uppercase: true, lowercase: true, numbers: true, symbols: true, excludeAmbiguous: true }, generatedCount: 0, lastGeneratedAt: null })
      setGeneratedPassword('')
      setWordlistSession(null); wordlistIteratorRef.current = null
      setActivePage('dashboard')
    }
  }

  async function saveCategory(category, data) {
    await apiRequest(`/api/workspace/data/${category}`, { method: 'PUT', body: JSON.stringify({ data }) })
  }

  async function handleAnalysis(result) {
    const record = { id: `${Date.now()}-${history.length}`, score: result.score, strength: result.strength, passedCount: result.passedCount, totalChecks: result.totalChecks, date: new Date().toLocaleString() }
    const nextAnalyzerHistory = [record, ...history].slice(0, 500)
    const nextDashboardHistory = [record, ...dashboardHistory].slice(0, 500)
    setHistory(nextAnalyzerHistory)
    setDashboardHistory(nextDashboardHistory)
    setLastAnalysis(record)
    try {
      await Promise.all([
        saveCategory('analyzer', { history: nextAnalyzerHistory, minLength }),
        saveCategory('dashboard', { history: nextDashboardHistory, lastAnalysis: record }),
      ])
    } catch (error) {
      setResetError(`Assessment shown, but could not save it: ${error.message}`)
    }
  }

  async function handleClearHistory() {
    try {
      await apiRequest('/api/workspace/data/analyzer', { method: 'DELETE' })
      setHistory([])
      setMinLength(8)
    } catch (error) { setResetError(error.message) }
  }

  async function handleGeneratorSettingsChange(settings) {
    const next = { ...generatorData, settings }
    setGeneratorData(next)
    try { await saveCategory('generator', next) } catch (error) { setResetError(`Could not save generator settings: ${error.message}`) }
  }

  async function handleGenerated() {
    const next = { ...generatorData, generatedCount: (generatorData.generatedCount || 0) + 1, lastGeneratedAt: new Date().toISOString() }
    setGeneratorData(next)
    try { await saveCategory('generator', next) } catch (error) { setResetError(`Could not save generator activity: ${error.message}`) }
  }

  async function handleReset(category) {
    const descriptions = {
      dashboard: 'Erase Dashboard data? Your Password Analyzer history will remain.',
      analyzer: 'Erase Password Analyzer data? Your Dashboard snapshot will remain.',
      generator: 'Erase Password Generator preferences and activity?',
      all: 'Erase ALL Dashboard, Analyzer and Generator data? Your Password Vault entries will be preserved.',
    }
    if (!window.confirm(`${descriptions[category]} This cannot be undone.`)) return
    setResetBusy(category); setResetError(''); setResetNotice('')
    try {
      if (category === 'all') {
        await apiRequest('/api/workspace/data', { method: 'DELETE' })
        setHistory([]); setDashboardHistory([]); setLastAnalysis(null); setMinLength(8)
        setGeneratorData({ settings: { length: 20, uppercase: true, lowercase: true, numbers: true, symbols: true, excludeAmbiguous: true }, generatedCount: 0, lastGeneratedAt: null })
        setGeneratedPassword('')
        setWordlistSession(null); wordlistIteratorRef.current = null
        setGeneratorMountKey((key) => key + 1)
      } else {
        await apiRequest(`/api/workspace/data/${category}`, { method: 'DELETE' })
        if (category === 'dashboard') { setDashboardHistory([]); setLastAnalysis(null) }
        if (category === 'analyzer') { setHistory([]); setMinLength(8) }
        if (category === 'generator') {
          setGeneratorData({ settings: { length: 20, uppercase: true, lowercase: true, numbers: true, symbols: true, excludeAmbiguous: true }, generatedCount: 0, lastGeneratedAt: null })
          setGeneratedPassword('')
          setWordlistSession(null); wordlistIteratorRef.current = null
          setGeneratorMountKey((key) => key + 1)
        }
      }
      setResetNotice(category === 'all' ? 'All workspace data erased. Your Password Vault was preserved.' : `${category[0].toUpperCase()}${category.slice(1)} data erased.`)
    } catch (error) { setResetError(`Reset failed: ${error.message}`) }
    finally { setResetBusy('') }
  }

  function handleNavigate(page) { setActivePage(page) }
  function openAnalyzer() { setActivePage('analyzer') }

  function renderPage() {
    switch (activePage) {
      case 'analyzer': return <AnalyzerPage minLength={minLength} onAnalyze={handleAnalysis} />
      case 'generator': return <GeneratorPage key={generatorMountKey} generatorSettings={generatorData.settings} generatedPassword={generatedPassword} onGeneratedPasswordChange={setGeneratedPassword} onGeneratorSettingsChange={handleGeneratorSettingsChange} onGenerated={handleGenerated} wordlistSession={wordlistSession} onWordlistSessionChange={setWordlistSession} wordlistIteratorRef={wordlistIteratorRef} />
      case 'history': return <HistoryPage history={history} onClearHistory={handleClearHistory} />
      case 'settings': return <SettingsPage minLength={minLength} setMinLength={(value) => { setMinLength(value); saveCategory('analyzer', { history, minLength: value }).catch((error) => setResetError(error.message)) }} theme={theme} onThemeChange={handleThemeChange} />
      case 'reset': return <ResetDataPage onReset={handleReset} busyCategory={resetBusy} />
      case 'help': return <HelpPage />
      case 'profile': return <ProfilePage currentUser={currentUser} onProfileUpdated={setCurrentUser} onPasswordChanged={handleLogout} />
      case 'users': return currentUser?.role === 'admin' ? <UserMaintenancePage /> : <DashboardPage history={dashboardHistory} lastAnalysis={lastAnalysis} onOpenAnalyzer={openAnalyzer} />
      case 'vault': return <VaultPage />
      case 'dashboard': default: return <DashboardPage history={dashboardHistory} lastAnalysis={lastAnalysis} onOpenAnalyzer={openAnalyzer} />
    }
  }

  const isEmailActionRoute = window.location.pathname === '/verify-email' || window.location.pathname === '/reset-password'
  if (isEmailActionRoute) return <LoginPage onLogin={handleLogin} />
  if (authLoading) return <div className="auth-loading"><div className="auth-spinner"/><span>Securing your PassGuard session…</span></div>
  if (!currentUser) return <LoginPage onLogin={handleLogin} />
  return <div className="app-layout">
    <Sidebar activePage={activePage} onNavigate={handleNavigate} currentUser={currentUser}/>
    <main className="main-content">
      <Header activePage={activePage} currentUser={currentUser} onLogout={handleLogout} onNavigate={handleNavigate} theme={theme} onThemeChange={handleThemeChange}/>
      <section className="overview">
        {resetError && <div className="workspace-alert workspace-alert-error" role="alert">{resetError}<button type="button" onClick={() => setResetError('')} aria-label="Dismiss">×</button></div>}
        {resetNotice && <div className="workspace-alert workspace-alert-success" role="status">{resetNotice}<button type="button" onClick={() => setResetNotice('')} aria-label="Dismiss">×</button></div>}
        {workspaceLoading ? <div className="empty-page-state">Loading your saved workspace…</div> : renderPage()}
        <footer className="dashboard-footer"><span>© 2026 PassGuard Security</span><span>Privacy First <ArrowUpRight size={13}/></span></footer>
      </section>
    </main>
  </div>
}
export default App
