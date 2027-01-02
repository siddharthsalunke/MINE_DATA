import { useEffect, useState } from 'react'
import { Lock, UserPlus } from 'lucide-react'
import { api, setAuthToken } from '../api/client'
import brandLogo from '../assets/o2bizz-mine-data-logo.png'
import { AlertBanner } from '../components/AlertBanner'
import './loginFx'
import './LoginPage.css'

export function LoginPage({ onAuthenticated }) {
  const [needsSetup, setNeedsSetup] = useState(null)
  const [serverOnline, setServerOnline] = useState(null)
  const [form, setForm] = useState({
    username: '',
    full_name: '',
    password: '',
    confirm_password: '',
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([api.health(), api.setupStatus()])
      .then(([health, status]) => {
        if (!active) return
        setServerOnline(health?.status === 'ok')
        setNeedsSetup(Boolean(status?.needs_setup))
      })
      .catch(() => {
        if (!active) return
        setServerOnline(false)
        setNeedsSetup(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (needsSetup && form.password !== form.confirm_password) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    try {
      const res = needsSetup
        ? await api.setupAdmin({
            username: form.username,
            full_name: form.full_name,
            password: form.password,
          })
        : await api.login({
            username: form.username,
            password: form.password,
          })
      setAuthToken(res.access_token)
      await window.mdLoginFx?.success()
      onAuthenticated(res.user)
    } catch (err) {
      setError(err.message)
      window.mdLoginFx?.reject(err.message)
      if (!needsSetup && /invalid|incorrect|credential|password/i.test(err.message)) {
        setForm((f) => ({ ...f, password: '' }))
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="md-login">
      <div className="md-card">
        <div className="md-brand">
          <img src={brandLogo} alt="O2BIZZ Mine Data" className="md-logo" />
        </div>
        <h1>{needsSetup ? 'Create administrator account' : 'Sign in to Mine Data'}</h1>
        <p className="md-sub">Quarry &amp; Crusher Management System</p>
        <svg className="md-done" viewBox="0 0 96 96" aria-hidden="true">
          <circle cx="48" cy="48" r="44" />
          <path d="M28 50l14 14 27-30" />
        </svg>
        <form className="md-form" onSubmit={handleSubmit}>
          {error && (
            <div className="md-alert">
              <AlertBanner type="error" message={error} onClose={() => setError('')} />
            </div>
          )}

          {needsSetup === null ? (
            <div className="empty-state">Connecting to server...</div>
          ) : (
            <>
              {needsSetup && (
                <AlertBanner
                  type="info"
                  message="No staff accounts exist yet. Create the main Admin account to secure your site data."
                />
              )}

              <div className="field">
                <label>Username *</label>
                <input
                  required
                  autoFocus
                  autoComplete="username"
                  placeholder="e.g. admin or ravi.k"
                  value={form.username}
                  onChange={(e) => setForm({ ...form, username: e.target.value })}
                />
              </div>

              {needsSetup && (
                <div className="field">
                  <label>Full Name *</label>
                  <input
                    required
                    placeholder="Your full name"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  />
                </div>
              )}

              <div className="field">
                <label>Password *</label>
                <div className="md-pass-wrap">
                <div className="md-pass">
                <input
                  type="password"
                  required
                  minLength={needsSetup ? 6 : 1}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  placeholder={needsSetup ? 'Minimum 6 characters' : 'Enter your password'}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
                  <button
                    type="button"
                    className="md-eye"
                    aria-label="Show or hide password"
                    onClick={(e) => {
                      const input = e.currentTarget.previousSibling
                      const hidden = input.type === 'password'
                      input.type = hidden ? 'text' : 'password'
                      e.currentTarget.textContent = hidden ? 'Hide' : 'Show'
                    }}
                  >
                    Show
                  </button>
                  <svg className="md-string" viewBox="0 0 300 32" preserveAspectRatio="none" aria-hidden="true">
                    <path d="M2 20 Q150 20 298 20" />
                  </svg>
                </div>
                <div className="md-hint" role="status" />
                </div>
              </div>

              {needsSetup && (
                <div className="field">
                  <label>Confirm Password *</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={form.confirm_password}
                    onChange={(e) => setForm({ ...form, confirm_password: e.target.value })}
                  />
                </div>
              )}

              <button type="submit" className="btn md-submit" disabled={busy || serverOnline === false}>
                {needsSetup ? <UserPlus size={16} /> : <Lock size={16} />}
                {busy
                  ? 'Please wait...'
                  : needsSetup
                    ? 'Create Admin Account & Sign In'
                    : 'Sign In'}
              </button>

              <div className="md-status">
                <span className={`status-dot ${serverOnline ? 'online' : 'offline'}`} />
                {serverOnline ? 'Server online' : 'Server offline. Check your internet.'}
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  )
}
