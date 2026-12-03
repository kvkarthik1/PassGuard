
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Activity, AlertCircle, CheckCircle2, Clock3, Download,
  HardDrive, History, Loader2, Play, RefreshCw, Server,
  ShieldCheck, Square, Terminal, Wifi, WifiOff, Trash2, X
} from 'lucide-react'
import './CrunchCenter.css'

const API = '/api/crunch'

const PATTERN_TYPES = [
  { id: 'charset', name: 'Character set', detail: 'Generate combinations from selected character groups.' },
  { id: 'template', name: 'Custom template', detail: 'Mix fixed text with Crunch placeholders.' },
  { id: 'lowercase', name: 'Lowercase only', detail: 'Use lowercase letters.' },
  { id: 'uppercase', name: 'Uppercase only', detail: 'Use uppercase letters.' },
  { id: 'digits', name: 'Digits only', detail: 'Use digits 0–9.' },
  { id: 'symbols', name: 'Symbols only', detail: 'Use the selected symbol set.' },
  { id: 'lower_digits', name: 'Lowercase + digits', detail: 'Combine lowercase letters and digits.' },
  { id: 'upper_digits', name: 'Uppercase + digits', detail: 'Combine uppercase letters and digits.' },
  { id: 'mixed', name: 'Mixed alphanumeric', detail: 'Combine upper, lower and digits.' },
  { id: 'all', name: 'All character groups', detail: 'Combine letters, digits and symbols.' },
  { id: 'word_permutation', name: 'Word permutation', detail: 'Use Crunch word-list permutation mode (-p).' },
]

async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: 'include',
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  })

  const data = response.status === 204
    ? null
    : await response.json().catch(() => ({}))

  if (!response.ok) {
    throw new Error(data?.detail || `Request failed (${response.status})`)
  }

  return data
}

function formatBytes(value = 0) {
  if (!value) return '0 B'

  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1
  )

  return `${(value / (1024 ** i)).toFixed(i ? 2 : 0)} ${units[i]}`
}

export default function CrunchCenter() {
  const [patternType, setPatternType] = useState('template')
  const [minLength, setMinLength] = useState(7)
  const [maxLength, setMaxLength] = useState(7)
  const [template, setTemplate] = useState('pass%%%')
  const [prefix, setPrefix] = useState('')
  const [suffix, setSuffix] = useState('')
  const [lower, setLower] = useState(true)
  const [upper, setUpper] = useState(true)
  const [digits, setDigits] = useState(true)
  const [symbols, setSymbols] = useState(false)
  const [symbolSet, setSymbolSet] = useState('!@#$%')
  const [wordTokens, setWordTokens] = useState('pass guard security')
  const [splitMb, setSplitMb] = useState(100)
  const [outputName, setOutputName] = useState('passguard-wordlist')
  const [duplicateLimit, setDuplicateLimit] = useState('unlimited')

  const [connection, setConnection] = useState({ connected: false })
  const [job, setJob] = useState(null)
  const [history, setHistory] = useState([])
  const [historyRefreshing, setHistoryRefreshing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Clear-history dialog state
  const [clearDialogOpen, setClearDialogOpen] = useState(false)
  const [clearingHistory, setClearingHistory] = useState(false)

  const estimated = useMemo(() => {
    if (patternType === 'template') {
      return 'Depends on placeholder positions'
    }

    if (patternType === 'word_permutation') {
      return 'n! combinations (Crunch permutation mode)'
    }

    const size =
      (lower ? 26 : 0) +
      (upper ? 26 : 0) +
      (digits ? 10 : 0) +
      (symbols ? symbolSet.length : 0)

    if (size < 1) return 'Select at least one character group'

    const total = Array.from(
      { length: maxLength - minLength + 1 },
      (_, i) => size ** (Number(minLength) + i)
    ).reduce((a, b) => a + b, 0)

    return total > 1e15
      ? `>${(1e15).toExponential(1)}`
      : Math.round(total).toLocaleString()
  }, [
    patternType, lower, upper, digits, symbols,
    symbolSet, minLength, maxLength
  ])

  const jobId = job?.id
  const refresh = useCallback(async () => {
    try {
      const [health, items] = await Promise.all([
        api('/connection'),
        api('/history')
      ])

      setConnection(health)
      setHistory(items.jobs || [])

      if (jobId) {
        const latest = await api(`/jobs/${jobId}`)
        setJob(latest)
      }

      setError('')
    } catch (e) {
      setConnection({ connected: false, detail: e.message })
    }
  }, [jobId])

  async function refreshHistory() {
    setHistoryRefreshing(true)
    try {
      const items = await api('/history')
      setHistory(items.jobs || [])
      setError('')
    } catch (e) {
      setError(e.message)
    } finally {
      setHistoryRefreshing(false)
    }
  }

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!job?.id || !['queued', 'running', 'stopping'].includes(job.status)) {
      return undefined
    }

    const timer = window.setInterval(async () => {
      try {
        const latest = await api(`/jobs/${job.id}`)
        setJob(latest)
        setHistory(prev => [
          latest,
          ...prev.filter(x => x.id !== latest.id)
        ])
      } catch (e) {
        setError(e.message)
      }
    }, 1800)

    return () => window.clearInterval(timer)
  }, [job?.id, job?.status])

  function buildConfig() {
    return {
      pattern_type: patternType,
      min_length: Number(minLength),
      max_length: Number(maxLength),
      template,
      prefix,
      suffix,
      lowercase: lower,
      uppercase: upper,
      digits,
      symbols,
      symbol_set: symbolSet,
      word_tokens: wordTokens.trim().split(/\s+/).filter(Boolean),
      split_mb: Number(splitMb),
      output_name: outputName.trim(),
      duplicate_limit: duplicateLimit
    }
  }

  async function start() {
    setError('')
    setNotice('')

    if (patternType === 'template' && !template.trim()) {
      setError('Enter a custom template before generating.')
      return
    }

    if (patternType === 'word_permutation' && !wordTokens.trim()) {
      setError('Enter at least one word for permutation mode.')
      return
    }

    if (!['template', 'word_permutation'].includes(patternType)) {
      const min = Number(minLength)
      const max = Number(maxLength)

      if (
        !Number.isInteger(min) ||
        !Number.isInteger(max) ||
        min < 1 ||
        max > 32
      ) {
        setError('Minimum and maximum lengths must be whole numbers between 1 and 32.')
        return
      }

      if (min > max) {
        setError('Minimum length cannot exceed maximum length.')
        return
      }
    }

    setBusy(true)

    try {
      const created = await api('/jobs', {
        method: 'POST',
        body: JSON.stringify(buildConfig())
      })

      setJob(created)
      setHistory(prev => [
        created,
        ...prev.filter(x => x.id !== created.id)
      ])

      setNotice('Generation request accepted by the Kali Crunch agent.')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function stop() {
    if (!job?.id) return

    try {
      const stopped = await api(`/jobs/${job.id}/stop`, {
        method: 'POST',
        body: '{}'
      })

      setJob(stopped)
      setNotice('Stop request sent.')
    } catch (e) {
      setError(e.message)
    }
  }

  async function download(jobId, fileName) {
    try {
      const response = await fetch(
        `${API}/jobs/${jobId}/download`,
        { credentials: 'include' }
      )

      if (!response.ok) {
        throw new Error('Output file is not available yet.')
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')

      a.href = url
      a.download = fileName || 'passguard-wordlist.txt'
      a.click()

      URL.revokeObjectURL(url)
    } catch (e) {
      setError(e.message)
    }
  }

  // Clear completed Crunch history and corresponding Kali files.
  async function clearHistory() {
    setClearingHistory(true)
    setError('')
    setNotice('')

    try {
      const result = await api('/history', {
        method: 'DELETE'
      })

      const updated = await api('/history')
      const remainingJobs = updated.jobs || []

      setHistory(remainingJobs)

      setJob(current => {
        if (!current) return null

        const stillInHistory = remainingJobs.some(
          item => item.id === current.id
        )

        const isActive = [
          'queued',
          'running',
          'stopping'
        ].includes(current.status)

        return stillInHistory || isActive ? current : null
      })

      setNotice(
        `History cleared: ${result.deleted_count} jobs deleted. ` +
        `${result.preserved_count} active or unverified jobs preserved.`
      )

      setClearDialogOpen(false)
    } catch (e) {
      setError(e.message)
    } finally {
      setClearingHistory(false)
    }
  }

  const running = job && ['queued', 'running', 'stopping'].includes(job.status)

  return (
    <section className="crunch-center">

      <header className="crunch-hero">
        <div className="crunch-hero-copy">
          <div className="crunch-kicker">
            <Terminal size={14}/> OFFLINE WORDLIST LAB
          </div>

          <h2>Crunch Engine Center</h2>

          <p>
            Generate authorized offline test wordlists using the real
            Crunch utility running inside your Kali Linux VirtualBox VM.
          </p>

          <div className="crunch-hero-pills">
            <span><ShieldCheck size={14}/> Controlled execution</span>
            <span><HardDrive size={14}/> Disk-based output</span>
            <span><Activity size={14}/> Live job tracking</span>
          </div>
        </div>

        <div className={`crunch-connection ${connection.connected ? 'is-online' : 'is-offline'}`}>
          <div className="crunch-connection-icon">
            {connection.connected ? <Wifi size={22}/> : <WifiOff size={22}/>}
          </div>

          <div>
            <small>KALI AGENT</small>
            <strong>{connection.connected ? 'Connected' : 'Not connected'}</strong>
            <span>
              {connection.host || connection.detail || 'Start the Kali agent to connect'}
            </span>
          </div>

          <button
            type="button"
            onClick={refresh}
            aria-label="Refresh connection"
          >
            <RefreshCw size={16}/>
          </button>
        </div>
      </header>

      <div className="crunch-stats">
        <div>
          <span>Engine status</span>
          <strong>{connection.connected ? 'Online' : 'Offline'}</strong>
          <small>{connection.version || 'Crunch agent'}</small>
        </div>

        <div>
          <span>Current job</span>
          <strong>{job?.status || 'Idle'}</strong>
          <small>
            {job?.id ? `Job ${job.id.slice(0, 8)}` : 'No active generation'}
          </small>
        </div>

        <div>
          <span>Generated entries</span>
          <strong>{Number(job?.generated_count || 0).toLocaleString()}</strong>
          <small>Reported by agent</small>
        </div>

        <div>
          <span>Output size</span>
          <strong>{formatBytes(job?.output_bytes || 0)}</strong>
          <small>Disk output</small>
        </div>
      </div>

      <div className="crunch-main-grid">

        <div className="crunch-panel crunch-config">
          <div className="crunch-panel-title">
            <div>
              <span>01 / CONFIGURATION</span>
              <h3>Build your wordlist</h3>
              <p>Choose a pattern family and configure its character rules.</p>
            </div>
            <Terminal size={21}/>
          </div>

          <label className="crunch-label">Pattern type</label>

          <div className="crunch-pattern-grid">
            {PATTERN_TYPES.map(item => (
              <button
                key={item.id}
                type="button"
                className={patternType === item.id ? 'selected' : ''}
                onClick={() => {
                  setPatternType(item.id)

                  const presets = {
                    lowercase: [true, false, false, false],
                    uppercase: [false, true, false, false],
                    digits: [false, false, true, false],
                    symbols: [false, false, false, true],
                    lower_digits: [true, false, true, false],
                    upper_digits: [false, true, true, false],
                    mixed: [true, true, true, false],
                    all: [true, true, true, true]
                  }

                  if (presets[item.id]) {
                    const [l, u, d, y] = presets[item.id]
                    setLower(l)
                    setUpper(u)
                    setDigits(d)
                    setSymbols(y)
                  }
                }}
              >
                <strong>{item.name}</strong>
                <small>{item.detail}</small>
              </button>
            ))}
          </div>

          {patternType === 'template' && (
            <div className="crunch-field-block">
              <label className="crunch-label" htmlFor="crunch-template">
                Custom template
              </label>

              <input
                id="crunch-template"
                value={template}
                onChange={e => setTemplate(e.target.value)}
                maxLength={64}
              />

              <div className="crunch-placeholder-grid">
                <span><b>@</b> lowercase</span>
                <span><b>,</b> uppercase</span>
                <span><b>%</b> digit</span>
                <span><b>^</b> symbol</span>
              </div>

              <p className="crunch-help">
                Example: <code>pass%%%</code> produces a fixed prefix
                followed by three digits. Literal characters remain unchanged.
              </p>
            </div>
          )}

          {patternType === 'word_permutation' && (
            <div className="crunch-field-block">
              <label className="crunch-label" htmlFor="crunch-words">
                Words to permute
              </label>

              <textarea
                id="crunch-words"
                value={wordTokens}
                onChange={e => setWordTokens(e.target.value)}
                rows={3}
              />

              <p className="crunch-help">
                Crunch permutation mode combines the supplied words.
                Use only authorized test data.
              </p>
            </div>
          )}

          {[
            'charset', 'lowercase', 'uppercase', 'digits',
            'symbols', 'lower_digits', 'upper_digits', 'mixed', 'all'
          ].includes(patternType) && (
            <div className="crunch-field-block">
              <label className="crunch-label">Character groups</label>

              <div className="crunch-check-grid">
                {[
                  ['lowercase', lower, setLower],
                  ['uppercase', upper, setUpper],
                  ['digits', digits, setDigits],
                  ['symbols', symbols, setSymbols]
                ].map(([name, checked, setter]) => (
                  <label key={name}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={e => setter(e.target.checked)}
                    />
                    {name[0].toUpperCase() + name.slice(1)}
                  </label>
                ))}
              </div>

              {symbols && (
                <>
                  <label className="crunch-label" htmlFor="crunch-symbols">
                    Custom symbols
                  </label>

                  <input
                    id="crunch-symbols"
                    value={symbolSet}
                    onChange={e => setSymbolSet(e.target.value)}
                    maxLength={32}
                  />
                </>
              )}
            </div>
          )}

          <div className="crunch-length-row">
            <div>
              <label className="crunch-label" htmlFor="crunch-min">
                Minimum length
              </label>

              <input
                id="crunch-min"
                type="number"
                min="1"
                max="32"
                value={
                  patternType === 'template'
                    ? template.length
                    : patternType === 'word_permutation'
                      ? wordTokens.trim().split(/\s+/).filter(Boolean).join('').length
                      : minLength
                }
                readOnly={
                  patternType === 'template' ||
                  patternType === 'word_permutation'
                }
                onChange={e => setMinLength(e.target.value)}
              />
            </div>

            <div>
              <label className="crunch-label" htmlFor="crunch-max">
                Maximum length
              </label>

              <input
                id="crunch-max"
                type="number"
                min="1"
                max="32"
                value={
                  patternType === 'template'
                    ? template.length
                    : patternType === 'word_permutation'
                      ? wordTokens.trim().split(/\s+/).filter(Boolean).join('').length
                      : maxLength
                }
                readOnly={
                  patternType === 'template' ||
                  patternType === 'word_permutation'
                }
                onChange={e => setMaxLength(e.target.value)}
              />
            </div>
          </div>

          {patternType === 'template' && (
            <p className="crunch-help">
              Fixed length: determined by the number of characters in your
              template, including placeholders. Edit the template to change its length.
            </p>
          )}

          {patternType === 'word_permutation' && (
            <p className="crunch-help">
              Fixed length: determined by the combined character count
              of the supplied words. Edit the words to change it.
            </p>
          )}

          {!['template', 'word_permutation'].includes(patternType) && (
            <p className="crunch-help">
              Choose any length from 1 to 32 characters.
              Minimum length cannot exceed maximum length.
            </p>
          )}

          {!['template', 'word_permutation'].includes(patternType) && (
            <div className="crunch-field-block">
              <label className="crunch-label" htmlFor="crunch-prefix">
                Fixed prefix <span>Optional</span>
              </label>

              <input
                id="crunch-prefix"
                value={prefix}
                onChange={e => setPrefix(e.target.value)}
                maxLength={32}
                placeholder="e.g. lab-"
              />

              <label className="crunch-label" htmlFor="crunch-suffix">
                Fixed suffix <span>Optional</span>
              </label>

              <input
                id="crunch-suffix"
                value={suffix}
                onChange={e => setSuffix(e.target.value)}
                maxLength={32}
                placeholder="e.g. -test"
              />
            </div>
          )}

          <div className="crunch-length-row">
            <div>
              <label className="crunch-label" htmlFor="crunch-duplicates">
                Lowercase consecutive repeat limit
              </label>

              <select
                id="crunch-duplicates"
                value={duplicateLimit}
                onChange={e => setDuplicateLimit(e.target.value)}
              >
                <option value="unlimited">No limit</option>
                <option value="2">Maximum 2 lowercase characters in a row</option>
                <option value="3">Maximum 3 lowercase characters in a row</option>
              </select>
            </div>

            <div>
              <label className="crunch-label" htmlFor="crunch-split">
                Split size (MB)
              </label>

              <input
                id="crunch-split"
                type="number"
                min="1"
                max="2048"
                value={splitMb}
                onChange={e => setSplitMb(e.target.value)}
              />
            </div>
          </div>

          <div className="crunch-output-name">
            <label className="crunch-label" htmlFor="crunch-output">
              Output file prefix
            </label>

            <input
              id="crunch-output"
              value={outputName}
              onChange={e => setOutputName(e.target.value.trim())}
              maxLength={48}
            />
          </div>

          <div className="crunch-estimate">
            <div>
              <span>Estimated combinations</span>
              <strong>{estimated}</strong>
            </div>

            <small>
              Estimate is indicative. Template and permutation counts are
              calculated by Crunch during execution.
            </small>
          </div>

          <div className="crunch-actions">
            <button
              type="button"
              className="crunch-start"
              onClick={start}
              disabled={busy || running || !connection.connected}
            >
              <Play size={16}/>
              {busy ? 'Submitting…' : 'Generate wordlist'}
            </button>

            <button
              type="button"
              className="crunch-stop"
              onClick={stop}
              disabled={!running}
            >
              <Square size={15}/> Stop
            </button>
          </div>

          {!connection.connected && (
            <p className="crunch-inline-warning">
              <AlertCircle size={15}/>
              Start the authenticated Crunch agent in Kali and refresh
              the connection before generating.
            </p>
          )}

          {error && (
            <p className="crunch-error">
              <AlertCircle size={15}/>{error}
            </p>
          )}

          {notice && (
            <p className="crunch-notice">
              <CheckCircle2 size={15}/>{notice}
            </p>
          )}
        </div>

        <div className="crunch-panel crunch-monitor">
          <div className="crunch-panel-title">
            <div>
              <span>02 / LIVE MONITOR</span>
              <h3>Execution monitor</h3>
              <p>Job details reported by the Kali agent.</p>
            </div>
            <Activity size={21}/>
          </div>

          <div className="crunch-monitor-state">
            <div className={`crunch-state-icon ${running ? 'active' : ''}`}>
              {running
                ? <Loader2 size={24} className="crunch-spin"/>
                : job?.status === 'completed'
                  ? <CheckCircle2 size={24}/>
                  : <Server size={24}/>
              }
            </div>

            <div>
              <strong>
                {job?.status ? job.status.toUpperCase() : 'ENGINE STANDBY'}
              </strong>

              <span>
                {job?.message || 'Configure a pattern and start a generation job.'}
              </span>
            </div>
          </div>

          <div className="crunch-progress">
            <div>
              <span>Job progress</span>
              <b>
                {job?.progress_percent != null
                  ? `${job.progress_percent}%`
                  : '—'}
              </b>
            </div>

            <div className="crunch-progress-track">
              <span
                style={{
                  width: `${Math.max(0, Math.min(100, job?.progress_percent || 0))}%`
                }}
              />
            </div>

            <small>
              Crunch does not expose a universal exact progress percentage
              for every generation mode. Progress may be indeterminate until completion.
            </small>
          </div>

          <div className="crunch-detail-list">
            <div>
              <span><Clock3 size={14}/> Started</span>
              <b>
                {job?.created_at
                  ? new Date(job.created_at).toLocaleString()
                  : '—'}
              </b>
            </div>

            <div>
              <span><HardDrive size={14}/> Output file</span>
              <b>{job?.output_name || '—'}</b>
            </div>

            <div>
              <span><Activity size={14}/> Generated count</span>
              <b>{Number(job?.generated_count || 0).toLocaleString()}</b>
            </div>

            <div>
              <span><HardDrive size={14}/> File size</span>
              <b>{formatBytes(job?.output_bytes || 0)}</b>
            </div>
          </div>

          {(job?.status === 'completed' ||
            (job?.status === 'stopped' &&
              ['output_limit_reached', 'disk_space_low'].includes(job?.error))) &&
            Number(job?.output_bytes || 0) > 0 && (
              <button
                type="button"
                className="crunch-download"
                onClick={() => download(
                  job.id,
                  `${job.output_name || 'passguard-wordlist'}.zip`
                )}
              >
                <Download size={16}/> Download generated output
              </button>
            )}

          {job?.status === 'failed' && (
            <p className="crunch-error">
              <AlertCircle size={15}/>
              {job.error || 'Crunch job failed.'}
            </p>
          )}
        </div>
      </div>

      {/* Generation History */}
      <div className="crunch-panel crunch-history">
        <div className="crunch-panel-title crunch-history-title">
          <div>
            <span>03 / ACTIVITY</span>
            <h3>Generation history</h3>
            <p>Previous Crunch jobs associated with your PassGuard account.</p>
          </div>

          <div className="crunch-history-tools">
            <button
              type="button"
              className="crunch-clear-history"
              onClick={() => setClearDialogOpen(true)}
              disabled={!history.length || clearingHistory}
              title="Clear completed generation history"
            >
              <Trash2 size={15}/>
              Clear History
            </button>

            <button
              type="button"
              className="crunch-history-refresh"
              onClick={refreshHistory}
              disabled={historyRefreshing}
              aria-label="Refresh generation history"
              title="Refresh generation history"
            >
              <RefreshCw size={18} className={historyRefreshing ? 'crunch-spin' : ''}/>
            </button>
          </div>
        </div>

        {history.length ? (
          <div className="crunch-history-table">
            <div className="crunch-history-head">
              <span>JOB / OUTPUT</span>
              <span>STATUS</span>
              <span>ENTRIES</span>
              <span>SIZE</span>
              <span>ACTION</span>
            </div>

            {history.map(item => (
              <div className="crunch-history-row" key={item.id}>
                <div>
                  <strong>{item.output_name || 'Wordlist job'}</strong>
                  <small>
                    {item.created_at
                      ? new Date(item.created_at).toLocaleString()
                      : '—'}
                  </small>
                </div>

                <span className={`crunch-status ${item.status}`}>
                  {item.status}
                </span>

                <b>{Number(item.generated_count || 0).toLocaleString()}</b>

                <b>{formatBytes(item.output_bytes || 0)}</b>

                <div>
                  {(item.status === 'completed' ||
                    (item.status === 'stopped' &&
                      ['output_limit_reached', 'disk_space_low'].includes(item.error))) &&
                    Number(item.output_bytes || 0) > 0 ? (
                      <button
                        type="button"
                        onClick={() => download(
                          item.id,
                          `${item.output_name || 'wordlist'}.zip`
                        )}
                      >
                        <Download size={15}/> Download
                      </button>
                    ) : '—'}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="crunch-empty">
            <History size={26}/>
            <strong>No generation history yet</strong>
            <span>Your completed and active jobs will appear here.</span>
          </div>
        )}
      </div>

      {/* Clear History Confirmation Dialog */}
      {clearDialogOpen && (
        <div
          className="crunch-dialog-overlay"
          onMouseDown={e => {
            if (e.target === e.currentTarget && !clearingHistory) {
              setClearDialogOpen(false)
            }
          }}
        >
          <div
            className="crunch-confirm-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="crunch-clear-title"
            aria-describedby="crunch-clear-description"
          >
            <div className="crunch-dialog-top">
              <div className="crunch-dialog-icon">
                <Trash2 size={22}/>
              </div>

              <button
                type="button"
                className="crunch-dialog-close"
                onClick={() => setClearDialogOpen(false)}
                disabled={clearingHistory}
                aria-label="Close confirmation"
              >
                <X size={19}/>
              </button>
            </div>

            <h3 id="crunch-clear-title">Clear Generation History?</h3>

            <p id="crunch-clear-description">
              This permanently deletes completed, failed and stopped
              Crunch job records and their generated files from the
              Kali output directory.
            </p>

            <div className="crunch-dialog-warning">
              <ShieldCheck size={17}/>
              <span>
                Running, queued and unverified jobs will be preserved.
                Your Password Vault and other PassGuard data will not be affected.
              </span>
            </div>

            <div className="crunch-dialog-actions">
              <button
                type="button"
                className="crunch-dialog-cancel"
                onClick={() => setClearDialogOpen(false)}
                disabled={clearingHistory}
              >
                Cancel
              </button>

              <button
                type="button"
                className="crunch-dialog-delete"
                onClick={clearHistory}
                disabled={clearingHistory}
              >
                {clearingHistory ? (
                  <>
                    <Loader2 size={15} className="crunch-spin"/>
                    Clearing…
                  </>
                ) : (
                  <>
                    <Trash2 size={15}/>
                    Delete History
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <p className="crunch-legal-note">
        <ShieldCheck size={15}/>
        For authorized offline password-recovery and security-testing
        workflows only. Generated wordlists are stored as files; avoid
        using real third-party credentials or targeting online login services.
      </p>
    </section>
  )
}
