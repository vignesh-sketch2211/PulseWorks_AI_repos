import { StrictMode, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleAlert, ClipboardList } from 'lucide-react'
import { Navbar, Sidebar, SystemBanner, TaskCard } from './dashboard.jsx'
import { TaskCreationForm } from './task-creation-form.jsx'
import { addTask, allTasksFilter, readTasks, sampleTasks, statuses } from './tasks.js'
import './styles.css'

const appName = import.meta.env.VITE_APP_NAME?.trim() || 'PulseWorks AI'
const mode = import.meta.env.MODE

function App() {
  const [workspace, setWorkspace] = useState(readTasks)
  const [activeFilter, setActiveFilter] = useState(allTasksFilter)
  const [menuOpen, setMenuOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const newTaskRef = useRef(null)
  const menuButtonRef = useRef(null)

  useEffect(() => {
    document.title = `Task dashboard | ${appName}`
  }, [])

  const tasks = [...workspace.tasks, ...sampleTasks]
  const visibleTasks = activeFilter === allTasksFilter ? tasks : tasks.filter((task) => task.status === activeFilter)
  const counts = Object.fromEntries(statuses.map((status) => [status, tasks.filter((task) => task.status === status).length]))
  counts[allTasksFilter] = tasks.length

  function changeFilter(filter) {
    setActiveFilter(filter)
    if (menuOpen && menuButtonRef.current.getClientRects().length) {
      menuButtonRef.current.focus()
    }
    setMenuOpen(false)
  }

  function createTask(fields) {
    const task = { ...fields, id: crypto.randomUUID(), createdAt: new Date().toISOString(), status: 'To Do' }
    const updatedWorkspace = addTask(workspace, task)
    setWorkspace(updatedWorkspace)
    setActiveFilter(allTasksFilter)
    setAnnouncement(`Task created: ${task.title}. ${updatedWorkspace.tasks.length + sampleTasks.length} tasks in the workspace.`)
    closeForm()
  }

  function closeForm() {
    setFormOpen(false)
    newTaskRef.current.focus()
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Navbar
        appName={appName}
        menuOpen={menuOpen}
        onToggleMenu={() => setMenuOpen(!menuOpen)}
        onNewTask={() => setFormOpen(true)}
        newTaskRef={newTaskRef}
        menuButtonRef={menuButtonRef}
      />
      <div className="workspace-layout">
        <Sidebar menuOpen={menuOpen} activeFilter={activeFilter} counts={counts} onFilterChange={changeFilter} />
        <main id="main-content" tabIndex={-1}>
          <div className="workspace-content">
            <h1>Task dashboard</h1>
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
                <div className="task-grid">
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
          </div>
        </main>
      </div>
      {formOpen && <TaskCreationForm onCreate={createTask} onClose={closeForm} />}
    </>
  )
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
