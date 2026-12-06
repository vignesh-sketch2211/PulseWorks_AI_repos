import { useEffect, useRef, useState } from 'react'
import { Activity, Bell, MessageSquare, Send, X } from 'lucide-react'
import { sendChatMessage } from './socket.js'

const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' })
const dateTimeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' })

function formatTimestamp(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const sameDay = date.toDateString() === now.toDateString()
  return sameDay ? timeFormat.format(date) : dateTimeFormat.format(date)
}

export function ActivityToasts({ toasts, onDismiss }) {
  if (!toasts.length) return null

  return (
    <div className="toast-stack" aria-live="polite" aria-label="Workspace notifications">
      {toasts.map((toast) => (
        <div key={toast.toastId} className="toast-item" role="status">
          <Bell size={16} aria-hidden="true" />
          <div className="toast-body">
            <strong>{toast.actorName}</strong> {toast.action} <span>{toast.taskTitle}</span>
            {toast.details && <small>{toast.details}</small>}
          </div>
          <button
            type="button"
            className="icon-button toast-close"
            aria-label="Dismiss notification"
            onClick={() => onDismiss(toast.toastId)}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  )
}

export function WorkspaceLivePanel({
  currentUser,
  socketConnected,
  activities,
  messages,
  loading,
  unreadCount,
  onClearUnread,
}) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [chatError, setChatError] = useState('')
  const chatEndRef = useRef(null)

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [messages.length])

  async function handleSend(event) {
    event.preventDefault()
    const trimmed = text.trim()
    if (!trimmed || sending) return

    setChatError('')
    setSending(true)
    try {
      await sendChatMessage(trimmed)
      setText('')
      onClearUnread?.()
    } catch (error) {
      setChatError(error.message || 'Unable to send message.')
    } finally {
      setSending(false)
    }
  }

  return (
    <section id="workspace-live" className="live-section" aria-label="Live workspace activity and chat" onFocus={onClearUnread}>
      <div className="live-header">
        <div className="live-title-group">
          <h2>Live workspace</h2>
          <span className={`connection-pill ${socketConnected ? 'is-online' : 'is-offline'}`}>
            <span className="connection-dot" aria-hidden="true" />
            {socketConnected ? 'Live' : 'Connecting...'}
          </span>
          {unreadCount > 0 && (
            <button type="button" className="unread-pill" onClick={onClearUnread}>
              {unreadCount} new {unreadCount === 1 ? 'update' : 'updates'}
            </button>
          )}
        </div>
      </div>

      <div className="live-grid">
        <div className="live-panel" aria-labelledby="activity-feed-heading">
          <div className="live-panel-header">
            <Activity size={17} aria-hidden="true" />
            <h3 id="activity-feed-heading">Activity feed</h3>
          </div>
          {loading ? (
            <p className="live-empty">Loading recent activity...</p>
          ) : activities.length === 0 ? (
            <p className="live-empty">No workspace activity yet. Create or update a task to see live updates.</p>
          ) : (
            <ul className="activity-list">
              {activities.map((item) => (
                <li key={item.id} className="activity-item">
                  <div className="activity-line">
                    <span className={`activity-badge action-${item.action}`}>{item.action}</span>
                    <span className="activity-summary">
                      <strong>{item.actorName}</strong> {item.action} <strong>{item.taskTitle}</strong>
                    </span>
                  </div>
                  <div className="activity-meta">
                    {item.details && <span>{item.details}</span>}
                    <time dateTime={item.timestamp}>{formatTimestamp(item.timestamp)}</time>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="live-panel" aria-labelledby="workspace-chat-heading">
          <div className="live-panel-header">
            <MessageSquare size={17} aria-hidden="true" />
            <h3 id="workspace-chat-heading">Workspace chat</h3>
          </div>
          <div className="chat-messages" role="log" aria-live="polite" aria-label="Workspace chat messages">
            {loading ? (
              <p className="live-empty">Loading messages...</p>
            ) : messages.length === 0 ? (
              <p className="live-empty">No messages yet. Start the conversation below.</p>
            ) : (
              messages.map((msg) => {
                const isOwn = msg.senderId === currentUser?.id
                return (
                  <div key={msg.id} className={`chat-bubble ${isOwn ? 'is-own' : ''}`}>
                    <div className="chat-bubble-header">
                      <strong>{isOwn ? 'You' : msg.senderName}</strong>
                      <time dateTime={msg.timestamp}>{formatTimestamp(msg.timestamp)}</time>
                    </div>
                    <p>{msg.text}</p>
                  </div>
                )
              })
            )}
            <div ref={chatEndRef} />
          </div>
          <form className="chat-form" onSubmit={handleSend}>
            <label className="visually-hidden" htmlFor="workspace-chat-input">Message workspace</label>
            <input
              id="workspace-chat-input"
              type="text"
              maxLength={1000}
              placeholder={socketConnected ? 'Send a message to the workspace...' : 'Connecting to live chat...'}
              value={text}
              disabled={sending || !socketConnected}
              onChange={(event) => setText(event.target.value)}
            />
            <button className="button primary chat-send-btn" type="submit" disabled={sending || !socketConnected || !text.trim()}>
              <Send size={15} aria-hidden="true" /> Send
            </button>
          </form>
          {chatError && <p className="field-error" role="alert">{chatError}</p>}
        </div>
      </div>
    </section>
  )
}
