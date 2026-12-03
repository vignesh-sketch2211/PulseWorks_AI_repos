import { useEffect, useRef, useState } from 'react'
import { Activity, CalendarDays, ChartNoAxesColumnIncreasing, CheckCircle2, ChevronRight, Circle, CircleDot, LayoutGrid, ListTodo, LoaderCircle, Menu, Plus, Settings, Sparkles, X } from 'lucide-react'
import { Link } from 'react-router'
import { allTasksFilter, statuses } from './tasks.js'

const workspaceLinks = [
  { path: '/tasks', label: 'Tasks', Icon: ListTodo },
  { path: '/analytics', label: 'Analytics', Icon: ChartNoAxesColumnIncreasing },
  { path: '/settings', label: 'Settings', Icon: Settings },
]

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
const traceHeights = [4, 7, 5, 11, 16, 25, 11, 4, 9, 17, 30, 49, 74, 39, 18, 8, 6, 16, 23, 12, 6, 11, 19, 35, 23, 13, 8, 4]

export function Navbar({ appName, currentPage, menuOpen, onToggleMenu, onNavigate, onNewTask, newTaskRef, menuButtonRef, user, onLogout }) {
  const MenuIcon = menuOpen ? X : Menu
  const currentLabel = workspaceLinks.find(({ path }) => path === currentPage)?.label

  return (
    <header className="navbar">
      <div className="navbar-brand">
        <button className="icon-button menu-toggle" type="button" ref={menuButtonRef} aria-label={menuOpen ? 'Close workspace navigation' : 'Open workspace navigation'} aria-expanded={menuOpen} aria-controls="workspace-sidebar" onClick={onToggleMenu}>
          <MenuIcon size={21} aria-hidden="true" />
        </button>
        <Link className="brand-link" to="/tasks" onClick={onNavigate}>
          <span className="brand-mark"><Activity size={21} strokeWidth={2.3} aria-hidden="true" /></span>
          <span className="brand-name">{appName}</span>
        </Link>
      </div>
      <div className="navbar-content">
        {currentLabel && (
          <p className="page-location"><span>Workspace</span><ChevronRight size={14} aria-hidden="true" /><strong>{currentLabel}</strong></p>
        )}
        {onNewTask && (
          <button className="button primary" type="button" ref={newTaskRef} onClick={onNewTask}>
            <Plus size={17} aria-hidden="true" /> New task
          </button>
        )}
        {user && (
          <div className="account-control">
            <span className="account-name">{user.name}<small>{user.role}</small></span>
            <button className="button secondary" type="button" onClick={onLogout}>Log out</button>
          </div>
        )}
      </div>
    </header>
  )
}

export function Sidebar({ menuOpen, currentPage, activeFilter, counts, onFilterChange, onNavigate }) {
  return (
    <aside className={`sidebar${menuOpen ? ' is-open' : ''}`} id="workspace-sidebar">
      <div className="sidebar-content">
        <nav aria-labelledby="workspace-nav-label">
          <h2 id="workspace-nav-label">Workspace</h2>
          <ul className="sidebar-list">
            {workspaceLinks.map(({ path, label, Icon }) => (
              <li key={path}>
                <Link className="view-button" to={path} aria-current={path === currentPage ? 'page' : undefined} onClick={onNavigate}>
                  <Icon size={18} aria-hidden="true" />
                  <span>{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {onFilterChange && (
          <section aria-labelledby="task-views-label">
            <h2 id="task-views-label">Task views</h2>
            <ul className="sidebar-list">
              {[allTasksFilter, ...statuses].map((filter) => {
                const Icon = icons[filter]

                return (
                  <li key={filter}>
                    <button type="button" className="view-button" aria-pressed={filter === activeFilter} onClick={() => onFilterChange(filter)}>
                      <Icon size={18} aria-hidden="true" />
                      <span>{filter}</span>
                      <span className="view-count">{counts[filter]}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )}
      </div>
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
      <div className="pulse-trace" aria-hidden="true">
        {traceHeights.map((height, index) => (
          <span key={index} style={{ '--amplitude': `${height}%`, '--delay': `${index * 18}ms` }} />
        ))}
      </div>
    </section>
  )
}

export function TaskCard({ task }) {
  const StatusIcon = icons[task.status]
  const apiUrl = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/$/, '')
  const [summary, setSummary] = useState(task.aiSummary || '')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(null)

  useEffect(() => () => pending.current?.abort(), [])

  async function summarize() {
    if (pending.current) return
    const controller = new AbortController()
    pending.current = controller
    setLoading(true)
    setError('')

    try {
      const response = await fetch(`${apiUrl}/api/ai/summarize`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: task.title,
          description: task.description,
          priority: task.priority,
          status: task.status,
          dueDate: task.dueDate,
        }),
        signal: controller.signal,
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not summarize this task.')
      setSummary(data.summary)
    } catch (caught) {
      if (!controller.signal.aborted) setError(caught.message)
    } finally {
      pending.current = null
      setLoading(false)
    }
  }

  return (
    <article className="task-card">
      <div className="task-card-labels">
        <span className={`status-badge ${appearance[task.status]}`}>
          <StatusIcon size={14} aria-hidden="true" /> {task.status}
        </span>
        {task.sample && <span className="sample-label">Sample task</span>}
      </div>
      <h3>{task.title}</h3>
      {task.description && <p>{task.description}</p>}
      {task.attachment?.url?.startsWith('https://') && (
        <a className="task-attachment" href={task.attachment.url} target="_blank" rel="noopener noreferrer">
          <img src={task.attachment.url} alt="" loading="lazy" />
          <span>View attachment</span>
        </a>
      )}
      <footer className="task-card-footer">
        <span className={`priority-label ${task.priority.toLowerCase()}`}>
          <span className="priority-dot" aria-hidden="true" /> {task.priority} priority
        </span>
        {task.dueDate && (
          <span className="task-due">
            <CalendarDays size={15} aria-hidden="true" />
            <time dateTime={task.dueDate}>Due {dueDateFormat.format(new Date(task.dueDate))}</time>
          </span>
        )}
      </footer>
      <div className="task-ai">
        <button className="task-ai-button" type="button" onClick={summarize} aria-disabled={loading}>
          {loading ? <LoaderCircle className="spin" size={15} aria-hidden="true" /> : <Sparkles size={15} aria-hidden="true" />}
          {loading ? 'Summarizing…' : summary ? 'Refresh summary' : 'AI summarize'}
        </button>
        {error && <p className="task-ai-error" role="alert">{error}</p>}
        {summary && <p className="task-ai-summary"><strong>AI summary</strong><span>{summary}</span></p>}
      </div>
    </article>
  )
}
