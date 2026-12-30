import { useEffect, useState } from 'react'
import { Lock, ShieldCheck, UserPlus } from 'lucide-react'
import { api, setAuthToken } from '../api/client'
import brandLogo from '../assets/o2bizz-mine-data-logo.png'
import { AlertBanner } from '../components/AlertBanner'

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
      onAuthenticated(res.user)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        background: 'linear-gradient(135deg, #F4F7FF 0%, #EAF1FF 55%, #DCE8FF 100%)',
      }}
    >
      <div className="card" style={{ width: '100%', maxWidth: '440px', overflow: 'hidden' }}>
        <div
          style={{
            background: 'linear-gradient(180deg, #FFFFFF 0%, #F4F7FF 100%)',
            color: 'var(--text-primary)',
            padding: '24px 24px 18px',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div
            style={{
              background: '#ffffff',
              border: '1px solid var(--border)',
              borderRadius: '12px',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 10px rgba(23, 43, 77, 0.04)',
            }}
          >
            <img
              src={brandLogo}
              alt="O2BIZZ Mine Data"
              style={{ width: '100%', maxHeight: '92px', objectFit: 'contain', display: 'block' }}
            />
          </div>
          <div className="brand-subtitle" style={{ marginTop: '12px', color: 'var(--text-secondary)', textAlign: 'center', fontSize: '12.5px' }}>
            {needsSetup
              ? 'First-Time Setup: Create Administrator Account'
              : 'Staff Sign In — Quarry & Crusher Management'}
          </div>
        </div>

        <form className="card-body" onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {error && <AlertBanner type="error" message={error} onClose={() => setError('')} />}

          {needsSetup === null ? (
            <div className="empty-state">Connecting to local server...</div>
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
                <input
                  type="password"
                  required
                  minLength={needsSetup ? 6 : 1}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  placeholder={needsSetup ? 'Minimum 6 characters' : 'Enter your password'}
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                />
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

              <button type="submit" className="btn btn-primary" disabled={busy || serverOnline === false}>
                {needsSetup ? <UserPlus size={16} /> : <Lock size={16} />}
                {busy
                  ? 'Please wait...'
                  : needsSetup
                    ? 'Create Admin Account & Sign In'
                    : 'Sign In'}
              </button>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '12px',
                  color: 'var(--text-muted)',
                  paddingTop: '6px',
                  borderTop: '1px solid var(--border)',
                }}
              >
                <span>
                  <span className={`status-dot ${serverOnline ? 'online' : 'offline'}`} />
                  {serverOnline ? 'Local Server Online' : 'Server Offline (Port 8000)'}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <ShieldCheck size={13} /> Local Auth
                </span>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  )
}
