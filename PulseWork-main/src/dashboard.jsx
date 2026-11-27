import { useEffect, useState } from 'react'
import { Activity, CalendarDays, CheckCircle2, Circle, CircleDot, LayoutGrid, Menu, Plus, X } from 'lucide-react'
import { allTasksFilter, statuses } from './tasks.js'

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

export function Navbar({ appName, menuOpen, onToggleMenu, onNewTask, newTaskRef, menuButtonRef }) {
  const MenuIcon = menuOpen ? X : Menu

  return (
    <header className="navbar">
      <div className="navbar-brand">
        <button className="icon-button menu-toggle" type="button" ref={menuButtonRef} aria-label={menuOpen ? 'Close task views' : 'Open task views'} aria-expanded={menuOpen} aria-controls="task-views" onClick={onToggleMenu}>
          <MenuIcon size={21} aria-hidden="true" />
        </button>
        <span className="brand-mark"><Activity size={21} strokeWidth={2.5} aria-hidden="true" /></span>
        <span className="brand-name">{appName}</span>
      </div>
      <button className="button primary" type="button" ref={newTaskRef} onClick={onNewTask}>
        <Plus size={18} aria-hidden="true" /> New task
      </button>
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

export function TaskCard({ task }) {
  const StatusIcon = icons[task.status]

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
    </article>
  )
}
