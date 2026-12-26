'use client'

import { useState, type FormEvent } from 'react'
import { ArrowUpRight, Check, Eye, EyeOff, LockKeyhole, Webhook } from 'lucide-react'

type AuthScreenProps = { onAuthenticated: () => void }
type ApiEnvelope = {
  success?: boolean
  message?: string
  errors?: Record<string, string[]>
}

export function AuthScreen({ onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setFieldError('')
    const normalizedEmail = email.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setFieldError('Enter a valid email address.')
      return
    }
    if (password.length < 8 || password.length > 128) {
      setFieldError('Password must be between 8 and 128 characters.')
      return
    }
    if (mode === 'register' && displayName.trim().length > 100) {
      setFieldError('Name must be 100 characters or fewer.')
      return
    }

    setPending(true)
    try {
      const response = await fetch(`/api/backend/auth/${mode}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          email: normalizedEmail,
          password,
          ...(mode === 'register' && displayName.trim() ? { display_name: displayName.trim() } : {}),
        }),
      })
      const payload = await response.json() as ApiEnvelope
      if (!response.ok || !payload.success) {
        const serverValidation = Object.values(payload.errors ?? {}).flat()[0]
        setError(serverValidation ?? payload.message ?? 'We could not complete that request. Please try again.')
        return
      }
      setPassword('')
      onAuthenticated()
    } catch {
      setError('Could not connect to HookPilot. Check the API server and try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <main className="auth-layout">
      <section className="auth-story" aria-label="About HookPilot">
        <a className="brand-lockup" href="#home" aria-label="HookPilot home">
          <span className="brand-mark"><Webhook aria-hidden="true" /></span>
          <span>hookpilot</span>
        </a>
        <div className="story-copy">
          <p className="eyebrow light-eyebrow">WEBHOOK DELIVERY, UNDER CONTROL</p>
          <h1>Every event.<br /><span>Right on time.</span></h1>
          <p className="story-intro">A clear view of the connections that keep your product moving. Built for the people who ship.</p>
          <div className="story-proof">
            <div className="proof-icon"><Check aria-hidden="true" /></div>
            <div><strong>Designed for dependable delivery</strong><span>One workspace for the infrastructure behind every integration.</span></div>
          </div>
        </div>
        <div className="story-footer"><span>HookPilot dashboard</span><span>Reliable delivery. Resilient systems.</span></div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-mobile-brand"><span className="brand-mark"><Webhook aria-hidden="true" /></span><span>hookpilot</span></div>
          <div className="auth-heading">
            <p className="eyebrow">YOUR WORKSPACE</p>
            <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
            <p>{mode === 'login' ? 'Sign in to manage your webhook infrastructure.' : 'Start building a more reliable event pipeline.'}</p>
          </div>

          <div className="auth-tabs" role="tablist" aria-label="Authentication">
            <button id="login-tab" type="button" role="tab" aria-controls="auth-panel" aria-selected={mode === 'login'} className={mode === 'login' ? 'auth-tab active' : 'auth-tab'} onClick={() => { setMode('login'); setError(''); setFieldError('') }}>Sign in</button>
            <button id="register-tab" type="button" role="tab" aria-controls="auth-panel" aria-selected={mode === 'register'} className={mode === 'register' ? 'auth-tab active' : 'auth-tab'} onClick={() => { setMode('register'); setError(''); setFieldError('') }}>Create account</button>
          </div>

          <div id="auth-panel" role="tabpanel" aria-labelledby={mode === 'login' ? 'login-tab' : 'register-tab'}>
          <form className="auth-form" onSubmit={submit} noValidate>
            {mode === 'register' && <label className="field-label" htmlFor="display-name"><span className="field-label-line">Your name <span className="optional-label">Optional</span></span><input id="display-name" autoComplete="name" maxLength={100} value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Alex Morgan" aria-invalid={fieldError.toLowerCase().includes('name')} /></label>}
            <label className="field-label" htmlFor="email">Work email<input id="email" type="email" autoComplete="email" inputMode="email" maxLength={320} required value={email} onChange={(event) => { setEmail(event.target.value); setFieldError('') }} placeholder="you@company.com" aria-invalid={fieldError.toLowerCase().includes('email')} /></label>
            <label className="field-label" htmlFor="password">Password<span className="password-input"><input id="password" type={showPassword ? 'text' : 'password'} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} maxLength={128} required value={password} onChange={(event) => { setPassword(event.target.value); setFieldError('') }} placeholder="At least 8 characters" aria-invalid={fieldError.toLowerCase().includes('password')} /><button className="icon-button password-toggle" type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? <EyeOff /> : <Eye />}</button></span></label>
            {fieldError && <p className="field-error" role="alert">{fieldError}</p>}
            {error && <div className="error-callout" role="alert"><span className="error-dot" />{error}</div>}
            <button className="button button-primary auth-submit" type="submit" disabled={pending}>{pending ? 'Connecting…' : mode === 'login' ? 'Sign in' : 'Create account'}<ArrowUpRight aria-hidden="true" /></button>
          </form>
          </div>

          <div className="auth-security"><LockKeyhole aria-hidden="true" /><span>Your session is secured with an HttpOnly cookie. Credentials are never saved in browser storage.</span></div>
          <p className="auth-legal">By continuing, you agree to use HookPilot in accordance with your organization&apos;s policies.</p>
        </div>
        <p className="auth-bottom">Need access? <span>Ask your workspace owner.</span></p>
      </section>
    </main>
  )
}
