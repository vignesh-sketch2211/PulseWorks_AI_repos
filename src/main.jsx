import { StrictMode, useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { CircleAlert, ClipboardList } from 'lucide-react'
import {
  createTask as createTaskRequest,
  deleteTask as deleteTaskRequest,
  fetchActivity,
  fetchChatMessages,
  fetchTasks,
  getCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  updateTask as updateTaskRequest,
} from './api.js'
import { AuthPanel, Navbar, Sidebar, SystemBanner, TaskCard } from './dashboard.jsx'
import { connectSocket, disconnectSocket } from './socket.js'
import { TaskCreationForm } from './task-creation-form.jsx'
import { allTasksFilter, statuses } from './tasks.js'
import { ActivityToasts, WorkspaceLivePanel } from './workspace-live.jsx'
import './styles.css'

const appName = import.meta.env.VITE_APP_NAME?.trim() || 'PulseWorks AI'
const mode = import.meta.env.MODE

function App() {
  const [user, setUser] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [authError, setAuthError] = useState('')
  const [tasks, setTasks] = useState([])
  const [tasksLoading, setTasksLoading] = useState(false)
  const [tasksError, setTasksError] = useState('')
  const [activities, setActivities] = useState([])
  const [messages, setMessages] = useState([])
  const [liveLoading, setLiveLoading] = useState(false)
  const [socketConnected, setSocketConnected] = useState(false)
  const [toasts, setToasts] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [activeFilter, setActiveFilter] = useState(allTasksFilter)
  const [menuOpen, setMenuOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [announcement, setAnnouncement] = useState('')
  const newTaskRef = useRef(null)
  const menuButtonRef = useRef(null)

  useEffect(() => {
    document.title = `Task dashboard | ${appName}`
  }, [])

  const loadTasks = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setTasksLoading(true)
    setTasksError('')
    try {
      const data = await fetchTasks({ limit: 100 })
      setTasks(data.tasks)
    } catch (error) {
      if (error.status === 401) {
        setUser(null)
        setTasks([])
      } else {
        setTasksError(error.message || 'Unable to load tasks from the server.')
      }
    } finally {
      if (!silent) setTasksLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    async function restoreSession() {
      try {
        const data = await getCurrentUser()
        if (!active) return
        setUser(data.user)
        await loadTasks()
      } catch (error) {
        if (!active) return
        if (error.status && error.status !== 401) {
          setAuthError(error.message || 'Unable to reach the PulseWorks API.')
        }
      } finally {
        if (active) setAuthLoading(false)
      }
    }
    restoreSession()
    return () => { active = false }
  }, [loadTasks])

  const dismissToast = useCallback((toastId) => {
    setToasts((prev) => prev.filter((item) => item.toastId !== toastId))
  }, [])

  useEffect(() => {
    if (!user) {
      disconnectSocket()
      setSocketConnected(false)
      setActivities([])
      setMessages([])
      setToasts([])
      setUnreadCount(0)
      return undefined
    }

    let active = true
    setLiveLoading(true)

    Promise.all([fetchActivity(30), fetchChatMessages(50)])
      .then(([activityData, chatData]) => {
        if (!active) return
        setActivities(activityData.activities ?? [])
        setMessages(chatData.messages ?? [])
      })
      .catch(() => {
        // Non-blocking: live socket updates will still stream in.
      })
      .finally(() => {
        if (active) setLiveLoading(false)
      })

    const socket = connectSocket()
    setSocketConnected(socket.connected)

    function onConnect() {
      setSocketConnected(true)
    }
    function onDisconnect() {
      setSocketConnected(false)
    }
    function onConnectError() {
      setSocketConnected(false)
    }
    function onActivityNew(activity) {
      setActivities((prev) => {
        if (prev.some((item) => item.id === activity.id)) return prev
        return [activity, ...prev].slice(0, 50)
      })

      if (activity.actorId !== user.id) {
        setUnreadCount((count) => count + 1)
        const toastId = `${activity.id}-${Date.now()}`
        setToasts((prev) => [{ ...activity, toastId }, ...prev].slice(0, 4))
        window.setTimeout(() => dismissToast(toastId), 5000)
        loadTasks({ silent: true })
      }
    }
    function onChatMessage(message) {
      setMessages((prev) => {
        if (prev.some((item) => item.id === message.id)) return prev
        return [...prev, message].slice(-100)
      })
      if (message.senderId !== user.id) {
        setUnreadCount((count) => count + 1)
      }
    }

    socket.on('connect', onConnect)
    socket.on('disconnect', onDisconnect)
    socket.on('connect_error', onConnectError)
    socket.on('activity:new', onActivityNew)
    socket.on('chat:message', onChatMessage)

    return () => {
      active = false
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onConnectError)
      socket.off('activity:new', onActivityNew)
      socket.off('chat:message', onChatMessage)
    }
  }, [user, dismissToast, loadTasks])

  const visibleTasks = activeFilter === allTasksFilter ? tasks : tasks.filter((task) => task.status === activeFilter)
  const counts = Object.fromEntries(statuses.map((status) => [status, tasks.filter((task) => task.status === status).length]))
  counts[allTasksFilter] = tasks.length

  function changeFilter(filter) {
    setActiveFilter(filter)
    if (menuOpen && menuButtonRef.current?.getClientRects().length) {
      menuButtonRef.current.focus()
    }
    setMenuOpen(false)
  }

  function jumpToLive() {
    setUnreadCount(0)
    document.getElementById('workspace-live')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function handleLogin(credentials) {
    const data = await loginUser(credentials)
    setAuthError('')
    setUser(data.user)
    await loadTasks()
  }

  async function handleRegister(details) {
    const data = await registerUser(details)
    setAuthError('')
    setUser(data.user)
    await loadTasks()
  }

  async function handleLogout() {
    disconnectSocket()
    try {
      await logoutUser()
    } catch {
      // Clear local session state even if cookie has already expired.
    }
    setUser(null)
    setTasks([])
    setFormOpen(false)
    setMenuOpen(false)
  }

  async function createTask(fields) {
    const data = await createTaskRequest({ ...fields, status: 'To Do' })
    const nextTasks = [data.task, ...tasks]
    setTasks(nextTasks)
    setActiveFilter(allTasksFilter)
    setAnnouncement(`Task created: ${data.task.title}. ${nextTasks.length} tasks in the workspace.`)
    closeForm()
  }

  async function handleStatusChange(taskId, status) {
    setTasksError('')
    try {
      const data = await updateTaskRequest(taskId, { status })
      setTasks((prev) => prev.map((item) => (item.id === taskId ? data.task : item)))
      setAnnouncement(`Updated ${data.task.title} to ${status}.`)
    } catch (error) {
      if (error.status === 401) {
        setUser(null)
        setTasks([])
      } else {
        setTasksError(error.message || 'Unable to update task.')
      }
    }
  }

  async function handleDeleteTask(taskId) {
    setTasksError('')
    try {
      await deleteTaskRequest(taskId)
      setTasks((prev) => prev.filter((item) => item.id !== taskId))
      setAnnouncement('Task deleted.')
    } catch (error) {
      if (error.status === 401) {
        setUser(null)
        setTasks([])
      } else {
        setTasksError(error.message || 'Unable to delete task.')
      }
      throw error
    }
  }

  function handleTaskUpdated(updatedTask) {
    setTasks((prev) => prev.map((item) => (item.id === updatedTask.id ? updatedTask : item)))
  }

  function closeForm() {
    setFormOpen(false)
    newTaskRef.current?.focus()
  }

  return (
    <>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Navbar
        appName={appName}
        user={user}
        unreadCount={unreadCount}
        menuOpen={menuOpen}
        onToggleMenu={() => setMenuOpen(!menuOpen)}
        onNewTask={() => setFormOpen(true)}
        onLogout={handleLogout}
        onJumpToLive={jumpToLive}
        newTaskRef={newTaskRef}
        menuButtonRef={menuButtonRef}
      />
      <div className={user ? 'workspace-layout' : 'workspace-layout workspace-layout--auth'}>
        {user && <Sidebar menuOpen={menuOpen} activeFilter={activeFilter} counts={counts} onFilterChange={changeFilter} />}
        <main id="main-content" tabIndex={-1}>
          <div className="workspace-content">
            <h1>Task dashboard</h1>
            <SystemBanner appName={appName} mode={mode} />
            {authLoading ? (
              <div className="empty-state" role="status">
                <p>Checking session...</p>
              </div>
            ) : !user ? (
              <AuthPanel onLogin={handleLogin} onRegister={handleRegister} initialError={authError} />
            ) : (
              <>
                {tasksError && (
                  <p className="storage-notice" role="alert">
                    <CircleAlert size={19} aria-hidden="true" /> {tasksError}
                  </p>
                )}
                <section className="task-section" aria-labelledby="task-section-title">
                  <div className="section-heading">
                    <h2 id="task-section-title">{activeFilter}</h2>
                    <span>{visibleTasks.length} {visibleTasks.length === 1 ? 'task' : 'tasks'}</span>
                  </div>
                  {tasksLoading ? (
                    <div className="empty-state" role="status">
                      <p>Loading tasks...</p>
                    </div>
                  ) : visibleTasks.length ? (
                    <div className="task-grid">
                      {visibleTasks.map((task) => (
                        <TaskCard
                          key={task.id}
                          task={task}
                          currentUser={user}
                          onStatusChange={handleStatusChange}
                          onDelete={handleDeleteTask}
                          onTaskUpdated={handleTaskUpdated}
                        />
                      ))}
                    </div>
                  ) : (
                    <div className="empty-state">
                      <ClipboardList size={27} aria-hidden="true" />
                      <p>No tasks in this view.</p>
                    </div>
                  )}
                </section>
                <WorkspaceLivePanel
                  currentUser={user}
                  socketConnected={socketConnected}
                  activities={activities}
                  messages={messages}
                  loading={liveLoading}
                  unreadCount={unreadCount}
                  onClearUnread={() => setUnreadCount(0)}
                />
              </>
            )}
            <p className="visually-hidden" role="status">{announcement}</p>
          </div>
        </main>
      </div>
      <ActivityToasts toasts={toasts} onDismiss={dismissToast} />
      {formOpen && <TaskCreationForm onCreate={createTask} onClose={closeForm} />}
    </>
  )
}

createRoot(document.getElementById('root')).render(<StrictMode><App /></StrictMode>)
