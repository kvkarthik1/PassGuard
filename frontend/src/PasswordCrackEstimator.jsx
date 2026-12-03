import { useMemo, useState } from 'react'
import {
  Eye, EyeOff, ShieldCheck, Clock3, Fingerprint, AlertTriangle,
  CheckCircle2, Info, Lightbulb, LockKeyhole
} from 'lucide-react'
import { ZxcvbnFactory } from '@zxcvbn-ts/core'
import * as common from '@zxcvbn-ts/language-common'
import * as english from '@zxcvbn-ts/language-en'
import './PasswordCrackEstimator.css'

const estimator = new ZxcvbnFactory({
  translations: english.translations,
  graphs: common.adjacencyGraphs,
  dictionary: { ...common.dictionary, ...english.dictionary },
  useLevenshteinDistance: true,
})

const ATTACKS = [
  {
    key: 'onlineThrottlingXPerHour',
    title: 'Online attack — rate limited',
    rate: '100 guesses per hour (zxcvbn default)',
    explanation: 'The website limits repeated login attempts. zxcvbn models this scenario at 100 guesses per hour.',
  },
  {
    key: 'onlineNoThrottlingXPerSecond',
    title: 'Online attack — no rate limit',
    rate: '10 guesses per second',
    explanation: 'An attacker can make repeated login attempts without an effective delay.',
  },
  {
    key: 'offlineSlowHashingXPerSecond',
    title: 'Offline attack — slow password hash',
    rate: '10,000 guesses per second (model assumption)',
    explanation: 'The attacker has obtained salted password hashes and tests guesses against a deliberately expensive hash such as bcrypt, scrypt or PBKDF2. The model assumes 10,000 guesses per second.',
  },
  {
    key: 'offlineFastHashingXPerSecond',
    title: 'Offline attack — fast hash',
    rate: '10 billion guesses per second (model assumption)',
    explanation: 'The attacker has obtained salted hashes made with a fast hash such as SHA-1, SHA-256 or MD5. The model uses 10 billion guesses per second as an illustrative benchmark.',
  },
]

const PATTERN_INFO = {
  dictionary: ['Common word', 'A word or name found in a password dictionary can be guessed earlier than a random string.'],
  spatial: ['Keyboard pattern', 'A familiar keyboard path can be tested automatically by password-guessing tools.'],
  repeat: ['Repeated characters', 'Repeating the same character or group usually adds much less protection than adding new, unpredictable material.'],
  sequence: ['Sequence', 'Ordered characters such as 12345 or abcde are common guesses.'],
  regex: ['Year or date-like pattern', 'Dates and years are often tried early because people commonly use them in passwords.'],
  date: ['Date pattern', 'A date-like section may be predictable, especially when it represents a personal date.'],
  l33t: ['Common character substitution', 'Replacing letters with familiar symbols (for example, a with @) is a well-known guessing strategy.'],
  userInput: ['Personal information', 'A name or other personal term can be easier to guess when an attacker knows something about the account owner.'],
}

function strengthDetails(score) {
  const details = [
    ['Very weak', 'This password is highly predictable and should not be used.'],
    ['Weak', 'This password has patterns that password-guessing tools can try early.'],
    ['Fair', 'This password has some useful variety, but predictable parts still reduce its resistance.'],
    ['Strong', 'This password is harder to guess, although a longer, less predictable password may improve it further.'],
    ['Very strong', 'The estimator found no easy guessing route. Keep it unique and do not reuse it on other accounts.'],
  ]
  return details[score] || ['Not evaluated', 'Enter a password to see its assessment.']
}

function formatGuesses(value) {
  if (!Number.isFinite(value)) return 'Extremely large'
  if (value >= 1e12) return value.toExponential(2)
  return Math.round(value).toLocaleString('en-US')
}

export default function PasswordCrackEstimator() {
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)

  const result = useMemo(() => {
    if (!password) return null
    try { return estimator.check(password) }
    catch (error) {
      console.error('Password estimation failed:', error)
      return null
    }
  }, [password])

  const score = result?.score ?? 0
  const [strength, strengthExplanation] = strengthDetails(score)
  const patterns = (result?.sequence || []).filter(item => item.pattern !== 'bruteforce')
  const uniquePatterns = patterns.filter((item, index, all) =>
    all.findIndex(other => other.pattern === item.pattern && other.token === item.token) === index
  )
  const crackTimes = result?.crackTimes

  return (
    <section className="pg-crack-estimator" aria-labelledby="pg-crack-title">
      <header className="pgce-header">
        <div>
          <span className="pgce-eyebrow"><Fingerprint size={15} /> INDEPENDENT PASSWORD ASSESSMENT</span>
          <h2 id="pg-crack-title">How Secure Is My Password?</h2>
          <p>Understand how predictable a password is and how different attackers might try to guess it.</p>
        </div>
        <span className="pgce-private"><ShieldCheck size={15} /> Analyzed on this device</span>
      </header>

      <div className="pgce-input-card">
        <label htmlFor="pgce-password">Enter a password to assess</label>
        <div className="pgce-input-wrap">
          <input
            id="pgce-password"
            type={visible ? 'text' : 'password'}
            value={password}
            onChange={event => setPassword(event.target.value)}
            placeholder="Start typing a test password..."
            autoComplete="off"
            spellCheck="false"
          />
          <button type="button" onClick={() => setVisible(value => !value)} aria-label={visible ? 'Hide password' : 'Show password'}>
            {visible ? <EyeOff size={19} /> : <Eye size={19} />}
          </button>
        </div>
        <div className="pgce-privacy"><LockKeyhole size={14} /> Your password stays in this browser. It is not sent to PassGuard or saved.</div>
      </div>

      {!password ? (
        <div className="pgce-empty">
          <div className="pgce-empty-icon"><ShieldCheck size={25} /></div>
          <h3>Your assessment will appear here</h3>
          <p>Enter a password above. PassGuard will check for common words, keyboard patterns, sequences and repeated characters.</p>
        </div>
      ) : !result ? (
        <div className="pgce-empty pgce-error"><AlertTriangle size={22} /><h3>Could not assess this password</h3><p>Try entering a different test password.</p></div>
      ) : (
        <>
          <div className="pgce-overview">
            <article className="pgce-strength-card">
              <div className="pgce-card-topline"><span>STRENGTH ASSESSMENT</span><span className={`pgce-score-pill score-${score}`}>{score} / 4</span></div>
              <h3 className={`pgce-strength-name score-text-${score}`}>{strength}</h3>
              <div className="pgce-meter" aria-label={`Strength score ${score} out of 4`}>
                {[0, 1, 2, 3, 4].map(step => <span key={step} className={step <= score ? `active meter-${score}` : ''} />)}
              </div>
              <p className="pgce-meaning">{strengthExplanation}</p>
              <div className="pgce-guess-count"><strong>{formatGuesses(result.guesses)}</strong><span>estimated guesses in the model</span></div>
            </article>

            <article className="pgce-primary-time">
              <div className="pgce-card-topline"><span>FAST-HASH OFFLINE SCENARIO</span><Clock3 size={17} /></div>
              <span className="pgce-time-label">Estimated average time to guess</span>
              <strong className="pgce-big-time">{crackTimes?.offlineFastHashingXPerSecond?.display || 'Unavailable'}</strong>
              <p>This assumes an attacker has obtained salted password hashes made with a fast hashing algorithm. zxcvbn uses 10 billion guesses per second as its illustrative benchmark for this scenario.</p>
              <div className="pgce-caveat"><Info size={15} /> This is a model estimate, not a guarantee or a prediction for every website.</div>
            </article>
          </div>

          <section className="pgce-explain-card">
            <div className="pgce-section-heading"><Lightbulb size={18} /><div><h3>What does this result mean?</h3><p>A plain-language explanation of the assessment.</p></div></div>
            <p>
              The estimator looks for ways someone might guess the password, rather than treating every character as completely random.
              It uses those detected patterns to estimate how many guesses may be needed. A higher score means the password appears
              less predictable to this model.
            </p>
          </section>

          <section className="pgce-section">
            <div className="pgce-section-heading"><Clock3 size={18} /><div><h3>Compare attack scenarios</h3><p>The same password can take very different amounts of time to guess depending on the attacker's access and hashing method.</p></div></div>
            <div className="pgce-scenario-grid">
              {ATTACKS.map((attack, index) => (
                <article className="pgce-scenario" key={attack.key}>
                  <div className="pgce-scenario-number">0{index + 1}</div>
                  <div className="pgce-scenario-content">
                    <h4>{attack.title}</h4>
                    <strong>{crackTimes?.[attack.key]?.display || 'Unavailable'}</strong>
                    <span className="pgce-rate">{attack.rate}</span>
                    <p>{attack.explanation}</p>
                  </div>
                </article>
              ))}
            </div>
          </section>

          <div className="pgce-detail-grid">
            <section className="pgce-detail-card">
              <div className="pgce-section-heading"><Fingerprint size={18} /><div><h3>What patterns were found?</h3><p>Only meaningful pattern matches are shown below.</p></div></div>
              {uniquePatterns.length ? (
                <ul className="pgce-pattern-list">
                  {uniquePatterns.map((item, index) => {
                    const info = PATTERN_INFO[item.pattern]
                    return (
                      <li key={`${item.pattern}-${item.i}-${index}`}>
                        <span className="pgce-pattern-tag">{info?.[0] || 'Recognized pattern'}</span>
                        <p>{info?.[1] || 'This section was recognized as a pattern that may be easier to guess than random characters.'}</p>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="pgce-no-patterns"><CheckCircle2 size={17} /><p>No obvious dictionary, keyboard, sequence or repetition pattern was identified. This does not mean the password is impossible to guess.</p></div>
              )}
            </section>

            <section className="pgce-detail-card">
              <div className="pgce-section-heading"><ShieldCheck size={18} /><div><h3>How can you improve it?</h3><p>Suggestions based on the estimator's feedback.</p></div></div>
              {result.feedback?.warning || result.feedback?.suggestions?.length ? (
                <div className="pgce-recommendations">
                  {result.feedback.warning && <p className="pgce-warning"><AlertTriangle size={15} />{result.feedback.warning}</p>}
                  {result.feedback.suggestions?.map(suggestion => <p className="pgce-suggestion" key={suggestion}><CheckCircle2 size={15} />{suggestion}</p>)}
                </div>
              ) : (
                <div className="pgce-no-patterns"><CheckCircle2 size={17} /><p>The estimator has no specific improvement suggestion. Keep this password unique and use a password manager to avoid reuse.</p></div>
              )}
            </section>
          </div>

          <footer className="pgce-disclaimer">
            <Info size={16} />
            <p><strong>How to interpret these times:</strong> These are zxcvbn's back-of-the-envelope scenarios, not measured cracking speeds. Its defaults are 100 guesses/hour for rate-limited online attacks, 10/second for unthrottled online attacks, 10,000/second for a moderate-cost slow hash, and 10 billion/second for a fast hash. Real results vary with hardware, service protections, hash algorithm and work factor. This checker does not query live breach databases and cannot guarantee that a password is safe.</p>
          </footer>
        </>
      )}
    </section>
  )
}
