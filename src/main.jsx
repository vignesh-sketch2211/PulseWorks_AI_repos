import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleAlert, ClipboardList } from 'lucide-react'
import { BrowserRouter, matchPath, Navigate, Route, Routes, useLocation } from 'react-router'
import { Navbar, Sidebar, SystemBanner, TaskCard } from './dashboard.jsx'
import { TaskCreationForm } from './task-creation-form.jsx'
import { addTask, allTasksFilter, readTasks, sampleTasks, statuses } from './tasks.js'
import { AnalyticsPage, NotFoundPage, SettingsPage } from './workspace-pages.jsx'
import { AuthPage, useAuth } from './auth.jsx'
import '@fontsource-variable/ibm-plex-sans'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './styles.css'

const appName = import.meta.env.VITE_APP_NAME?.trim() || 'PulseWorks AI'
const mode = import.meta.env.MODE
const samplePreferenceKey = 'pulseworks-ai.show-sample-tasks'
const pageTitles = {
  '/tasks': 'Task dashboard',
  '/analytics': 'Analytics',
  '/settings': 'Settings',
}

function readSamplePreference() {
  try {
    return window.localStorage.getItem(samplePreferenceKey) !== 'false'
  } catch {
    return true
  }
}

function App() {
  const auth = useAuth()
  const [authMode, setAuthMode] = useState('login')
  const { pathname } = useLocation()
  const currentPage = Object.keys(pageTitles).find((path) => matchPath(path, pathname))
  const isTasksPage = currentPage === '/tasks'
  const [workspace, setWorkspace] = useState(readTasks)
  const [showSamples, setShowSamples] = useState(readSamplePreference)
  const [preferenceSaved, setPreferenceSaved] = useState(true)
  const [activeFilter, setActiveFilter] = useState(allTasksFilter)
  const [menuOpen, setMenuOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const newTaskRef = useRef(null)
  const menuButtonRef = useRef(null)
  const mainRef = useRef(null)
  const previousPath = useRef(pathname)

  useEffect(() => {
    document.title = `${pageTitles[currentPage] ?? (pathname === '/' ? 'Task dashboard' : 'Page not found')} | ${appName}`
    if (previousPath.current !== pathname) {
      if (previousPath.current !== '/') mainRef.current.querySelector('h1')?.focus()
      previousPath.current = pathname
      setMenuOpen(false)
      setFormOpen(false)
    }
  }, [currentPage, pathname])

  const tasks = showSamples ? [...workspace.tasks, ...sampleTasks] : workspace.tasks
  const visibleTasks = activeFilter === allTasksFilter ? tasks : tasks.filter((task) => task.status === activeFilter)
  const counts = Object.fromEntries(statuses.map((status) => [status, tasks.filter((task) => task.status === status).length]))
  counts[allTasksFilter] = tasks.length

  function closeMobileMenu() {
    if (menuOpen && menuButtonRef.current.getClientRects().length) {
      menuButtonRef.current.focus()
    }
    setMenuOpen(false)
  }

  function changeFilter(filter) {
    setActiveFilter(filter)
    closeMobileMenu()
  }

  function changeSamplePreference(enabled) {
    setShowSamples(enabled)
    try {
      window.localStorage.setItem(samplePreferenceKey, String(enabled))
      setPreferenceSaved(true)
    } catch {
      setPreferenceSaved(false)
    }
  }

  function createTask(fields) {
    const task = { ...fields, id: crypto.randomUUID(), createdAt: new Date().toISOString(), status: 'To Do' }
    const updatedWorkspace = addTask(workspace, task)
    setWorkspace(updatedWorkspace)
    setActiveFilter(allTasksFilter)
    const total = updatedWorkspace.tasks.length + (showSamples ? sampleTasks.length : 0)
    setAnnouncement(`Task created: ${task.title}. ${total} ${total === 1 ? 'task' : 'tasks'} in the workspace.`)
    closeForm()
  }

  function closeForm() {
    setFormOpen(false)
    newTaskRef.current.focus()
  }

  if (auth.loading) {
    return <main className="auth-page"><p className="auth-loading">Loading workspace…</p></main>
  }

  if (!auth.user) {
    return <AuthPage mode={authMode} onModeChange={setAuthMode} onLogin={auth.login} onRegister={auth.register} appName={appName} />
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Navbar
        appName={appName}
        currentPage={currentPage}
        menuOpen={menuOpen}
        onToggleMenu={() => setMenuOpen(!menuOpen)}
        onNavigate={closeMobileMenu}
        onNewTask={isTasksPage && auth.user.role === 'Admin' ? () => setFormOpen(true) : undefined}
        newTaskRef={newTaskRef}
        menuButtonRef={menuButtonRef}
        user={auth.user}
        onLogout={auth.logout}
      />
      <div className="workspace-layout">
        <Sidebar menuOpen={menuOpen} currentPage={currentPage} activeFilter={activeFilter} counts={counts} onFilterChange={isTasksPage ? changeFilter : undefined} onNavigate={closeMobileMenu} />
        <main id="main-content" tabIndex={-1} ref={mainRef}>
          <div className="workspace-content" key={currentPage ?? pathname}>
            <Routes>
              <Route path="/" element={<Navigate to="/tasks" replace />} />
              <Route path="/tasks" element={(
                <>
                  <h1 tabIndex={-1}>Task dashboard</h1>
                  <SystemBanner appName={appName} mode={mode} />
                  {!workspace.storageAvailable && (
                    <p className="storage-notice" role="status">
                      <CircleAlert size={19} aria-hidden="true" /> Browser storage is unavailable. Changes made now may be lost on reload.
                    </p>
                  )}
                  <section className="task-section" aria-labelledby="task-section-title">
                    <div className="section-heading">
                      <h2 id="task-section-title">{activeFilter}</h2>
                      <span>{visibleTasks.length} {visibleTasks.length === 1 ? 'task' : 'tasks'}</span>
                    </div>
                    {visibleTasks.length ? (
                      <div className="task-grid" key={activeFilter}>
                        {visibleTasks.map((task) => <TaskCard key={task.id} task={task} />)}
                      </div>
                    ) : (
                      <div className="empty-state">
                        <ClipboardList size={27} aria-hidden="true" />
                        <p>No tasks in this view.</p>
                      </div>
                    )}
                  </section>
                  <p className="visually-hidden" role="status">{announcement}</p>
                </>
              )} />
              <Route path="/analytics" element={<AnalyticsPage taskCount={tasks.length} counts={counts} showSamples={showSamples} />} />
              <Route path="/settings" element={<SettingsPage showSamples={showSamples} onSamplePreferenceChange={changeSamplePreference} preferenceSaved={preferenceSaved} />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </div>
        </main>
      </div>
      {isTasksPage && formOpen && <TaskCreationForm onCreate={createTask} onClose={closeForm} />}
    </>
  )
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter><App /></BrowserRouter>
  </StrictMode>,
)
