import { useEffect, useState } from 'react'
import { Activity, Bell, CalendarDays, CheckCircle2, Circle, CircleDot, LayoutGrid, LogOut, Menu, Plus, Sparkles, Trash2, X } from 'lucide-react'
import { summarizeTask } from './api.js'
import { TaskAttachmentsPanel } from './task-attachments.jsx'
import { allTasksFilter, loginInputSchema, registerInputSchema, statuses } from './tasks.js'

const icons = {
  [allTasksFilter]: LayoutGrid,
  'To Do': Circle,
  'In Progress': CircleDot,
  Done: CheckCircle2,
}

const appearance = {
  'To Do': 'todo',
  'In Progress': 'progress',
  Done: 'done',
}

const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const dueDateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })

export function Navbar({ appName, user, unreadCount = 0, menuOpen, onToggleMenu, onNewTask, onLogout, onJumpToLive, newTaskRef, menuButtonRef }) {
  const MenuIcon = menuOpen ? X : Menu

  return (
    <header className="navbar">
      <div className="navbar-brand">
        {user && (
          <button className="icon-button menu-toggle" type="button" ref={menuButtonRef} aria-label={menuOpen ? 'Close task views' : 'Open task views'} aria-expanded={menuOpen} aria-controls="task-views" onClick={onToggleMenu}>
            <MenuIcon size={21} aria-hidden="true" />
          </button>
        )}
        <span className="brand-mark"><Activity size={21} strokeWidth={2.5} aria-hidden="true" /></span>
        <span className="brand-name">{appName}</span>
      </div>
      {user && (
        <div className="navbar-actions">
          <button type="button" className="button secondary live-jump-btn" onClick={onJumpToLive} aria-label={`Workspace live feed and chat (${unreadCount} unread)`}>
            <Bell size={16} aria-hidden="true" />
            <span>Live</span>
            {unreadCount > 0 && <span className="nav-badge">{unreadCount}</span>}
          </button>
          <span className="user-pill" title={user.email}>{user.name}</span>
          <button className="button secondary" type="button" onClick={onLogout}>
            <LogOut size={16} aria-hidden="true" /> Sign out
          </button>
          <button className="button primary" type="button" ref={newTaskRef} onClick={onNewTask}>
            <Plus size={18} aria-hidden="true" /> New task
          </button>
        </div>
      )}
    </header>
  )
}

export function Sidebar({ menuOpen, activeFilter, counts, onFilterChange }) {
  return (
    <aside className={`sidebar${menuOpen ? ' is-open' : ''}`} id="task-views">
      <nav aria-labelledby="task-views-label">
        <h2 id="task-views-label">Task views</h2>
        <ul className="task-views">
          {[allTasksFilter, ...statuses].map((filter) => {
            const Icon = icons[filter]

            return (
              <li key={filter}>
                <button type="button" className="view-button" aria-pressed={filter === activeFilter} onClick={() => onFilterChange(filter)}>
                  <Icon size={18} aria-hidden="true" />
                  <span>{filter}</span>
                  <span className="view-count" aria-label={`${counts[filter]} tasks`}>{counts[filter]}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </nav>
    </aside>
  )
}

export function SystemBanner({ appName, mode }) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <section className="system-banner" aria-label="Workspace system information">
      <span className="banner-icon"><Activity size={24} aria-hidden="true" /></span>
      <div className="banner-content">
        <h2>{appName}</h2>
        <div className="banner-details">
          <span className="mode-label"><span className="mode-dot" aria-hidden="true" />{mode} mode</span>
          <time dateTime={now.toISOString()}>{dateTimeFormat.format(now)}</time>
        </div>
      </div>
    </section>
  )
}

export function AuthPanel({ onLogin, onRegister, initialError }) {
  const [mode, setMode] = useState('login')
  const [errors, setErrors] = useState(() => (initialError ? { form: initialError } : {}))
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (initialError) setErrors({ form: initialError })
  }, [initialError])

  function switchMode(nextMode) {
    setMode(nextMode)
    setErrors({})
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    const data = Object.fromEntries(new FormData(event.currentTarget))
    const schema = mode === 'register' ? registerInputSchema : loginInputSchema
    const result = schema.safeParse(data)

    if (!result.success) {
      const nextErrors = {}
      for (const issue of result.error.issues) {
        const field = issue.path[0] ?? 'form'
        nextErrors[field] ??= issue.message
      }
      setErrors(nextErrors)
      return
    }

    setErrors({})
    setSubmitting(true)
    try {
      if (mode === 'register') {
        await onRegister(result.data)
      } else {
        await onLogin(result.data)
      }
    } catch (error) {
      setErrors({ form: error.message || 'Authentication failed.' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="auth-card" aria-labelledby="auth-heading">
      <div className="auth-tabs" role="tablist" aria-label="Account access">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          className={`button ${mode === 'login' ? 'primary' : 'secondary'}`}
          onClick={() => switchMode('login')}
        >
          Sign in
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          className={`button ${mode === 'register' ? 'primary' : 'secondary'}`}
          onClick={() => switchMode('register')}
        >
          Create account
        </button>
      </div>
      <h2 id="auth-heading">{mode === 'login' ? 'Sign in to your workspace' : 'Create a workspace account'}</h2>
      <form noValidate onSubmit={handleSubmit}>
        {mode === 'register' && (
          <div className="form-field">
            <label htmlFor="auth-name">Name</label>
            <input id="auth-name" name="name" type="text" autoComplete="name" disabled={submitting} aria-invalid={errors.name ? true : undefined} />
            {errors.name && <p className="field-error">{errors.name}</p>}
          </div>
        )}
        <div className="form-field">
          <label htmlFor="auth-email">Email</label>
          <input id="auth-email" name="email" type="email" autoComplete="email" disabled={submitting} aria-invalid={errors.email ? true : undefined} />
          {errors.email && <p className="field-error">{errors.email}</p>}
        </div>
        <div className="form-field">
          <label htmlFor="auth-password">Password</label>
          <input
            id="auth-password"
            name="password"
            type="password"
            autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            disabled={submitting}
            aria-invalid={errors.password ? true : undefined}
          />
          {errors.password && <p className="field-error">{errors.password}</p>}
        </div>
        {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
        <button className="button primary" type="submit" disabled={submitting}>
          {submitting ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
        </button>
      </form>
    </section>
  )
}

export function TaskCard({ task, currentUser, onStatusChange, onDelete, onTaskUpdated }) {
  const StatusIcon = icons[task.status] || Circle
  const [updating, setUpdating] = useState(false)
  const [summary, setSummary] = useState('')
  const [summaryError, setSummaryError] = useState('')
  const [summarizing, setSummarizing] = useState(false)

  const parsedDueDate = task.dueDate ? new Date(task.dueDate) : null
  const hasValidDueDate = Boolean(parsedDueDate && !Number.isNaN(parsedDueDate.getTime()))
  const ownerId = task.owner?.id ?? task.owner?._id ?? task.owner
  const canManage = Boolean(currentUser && (currentUser.role === 'Admin' || ownerId === currentUser.id))

  async function handleStatusSelect(event) {
    const nextStatus = event.target.value
    if (nextStatus === task.status || updating) return
    setUpdating(true)
    try {
      await onStatusChange(task.id, nextStatus)
    } finally {
      setUpdating(false)
    }
  }

  async function handleDeleteClick() {
    if (updating) return
    setUpdating(true)
    try {
      await onDelete(task.id)
    } catch {
      setUpdating(false)
    }
  }

  async function handleSummarize() {
    if (summarizing) return
    setSummarizing(true)
    setSummaryError('')
    try {
      const result = await summarizeTask({
        title: task.title,
        description: task.description || undefined,
        priority: task.priority,
        status: task.status,
        dueDate: hasValidDueDate ? parsedDueDate.toISOString().slice(0, 10) : undefined,
      })
      setSummary(result.summary)
    } catch (error) {
      setSummaryError(error.message || 'Unable to generate AI summary.')
    } finally {
      setSummarizing(false)
    }
  }

  return (
    <article className="task-card">
      <div className="task-card-labels">
        <span className={`status-badge ${appearance[task.status] ?? 'todo'}`}>
          <StatusIcon size={14} aria-hidden="true" /> {task.status}
        </span>
        {task.owner?.name && <span className="sample-label">{task.owner.name}</span>}
      </div>
      <h3>{task.title}</h3>
      {task.description && <p>{task.description}</p>}
      {summary && (
        <div className="task-summary" aria-label="AI task summary">
          <strong>AI summary</strong>
          <p>{summary}</p>
        </div>
      )}
      {summaryError && <p className="field-error" role="alert">{summaryError}</p>}
      <TaskAttachmentsPanel task={task} canManage={canManage} onTaskUpdated={onTaskUpdated} />
      <footer className="task-card-footer">
        <span className={`priority-label ${task.priority.toLowerCase()}`}>
          <span className="priority-dot" aria-hidden="true" /> {task.priority} priority
        </span>
        {hasValidDueDate && (
          <span className="task-due">
            <CalendarDays size={15} aria-hidden="true" />
            <time dateTime={task.dueDate}>Due {dueDateFormat.format(parsedDueDate)}</time>
          </span>
        )}
      </footer>
      <div className="task-actions">
        {canManage && (
          <select
            className="task-status-select"
            aria-label={`Status for ${task.title}`}
            value={task.status}
            disabled={updating}
            onChange={handleStatusSelect}
          >
            {statuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        )}
        <button className="button secondary task-action-btn" type="button" disabled={summarizing} onClick={handleSummarize}>
          <Sparkles size={15} aria-hidden="true" /> {summarizing ? 'Summarizing...' : 'Summarize'}
        </button>
        {canManage && (
          <button className="icon-button" type="button" aria-label={`Delete ${task.title}`} disabled={updating} onClick={handleDeleteClick}>
            <Trash2 size={16} aria-hidden="true" />
          </button>
        )}
      </div>
    </article>
  )
}
