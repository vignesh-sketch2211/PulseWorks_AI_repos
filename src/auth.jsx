import { useEffect, useState } from 'react'
import { Activity } from 'lucide-react'

const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '')

export function useAuth() {
  const [auth, setAuth] = useState({ loading: true, user: null })

  async function refresh() {
    try {
      const response = await fetch(`${apiUrl}/api/users/me`, { credentials: 'include' })
      const data = await response.json()
      setAuth({ loading: false, user: response.ok ? data.user : null })
    } catch {
      setAuth({ loading: false, user: null })
    }
  }

  useEffect(() => { refresh() }, [])

  async function register(fields) {
    const response = await fetch(`${apiUrl}/api/users/register`, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Could not create account')
    setAuth({ loading: false, user: data.user })
  }

  async function login(fields) {
    const response = await fetch(`${apiUrl}/api/users/login`, {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(fields),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Could not sign in')
    setAuth({ loading: false, user: data.user })
  }

  async function logout() {
    await fetch(`${apiUrl}/api/users/logout`, { method: 'POST', credentials: 'include' })
    setAuth({ loading: false, user: null })
  }

  return { ...auth, login, register, logout }
}

export function AuthPage({ mode, onModeChange, onLogin, onRegister, appName }) {
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setError('')
    setSubmitting(true)
    const fields = Object.fromEntries(new FormData(event.currentTarget).entries())
    try {
      if (mode === 'register') await onRegister(fields)
      else await onLogin(fields)
    } catch (caught) {
      setError(caught.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand"><span className="brand-mark"><Activity size={21} aria-hidden="true" /></span><strong>{appName}</strong></div>
        <h1 id="auth-title">{mode === 'register' ? 'Create account' : 'Welcome back'}</h1>
        <p className="page-description">{mode === 'register' ? 'Join your PulseWork workspace.' : 'Sign in to continue.'}</p>
        <form className="auth-form" onSubmit={submit}>
          {mode === 'register' && <div className="form-field"><label htmlFor="auth-name">Name</label><input id="auth-name" name="name" required minLength="1" maxLength="100" /></div>}
          <div className="form-field"><label htmlFor="auth-email">Email</label><input id="auth-email" name="email" type="email" required /></div>
          <div className="form-field"><label htmlFor="auth-password">Password</label><input id="auth-password" name="password" type="password" required minLength="8" maxLength="72" /></div>
          {error && <p className="field-error" role="alert">{error}</p>}
          <button className="button primary auth-submit" type="submit" disabled={submitting}>{submitting ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}</button>
        </form>
        <button className="auth-switch" type="button" onClick={() => onModeChange(mode === 'register' ? 'login' : 'register')}>
          {mode === 'register' ? 'Already have an account? Sign in' : 'New to PulseWork? Create an account'}
        </button>
      </section>
    </main>
  )
}
