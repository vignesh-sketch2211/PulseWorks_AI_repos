import { useRef, useState } from 'react'
import { ChevronDown, ChevronRight, FileText, Paperclip, Send, Trash2, Upload } from 'lucide-react'
import { askTaskAttachments, deleteTaskAttachment, uploadTaskAttachment } from './api.js'

export function TaskAttachmentsPanel({ task, canManage, onTaskUpdated }) {
  const attachments = task.attachments ?? []
  const fileInputRef = useRef(null)
  const [open, setOpen] = useState(() => attachments.length > 0)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [deletingId, setDeletingId] = useState('')
  const [question, setQuestion] = useState('')
  const [selectedAttachmentId, setSelectedAttachmentId] = useState('')
  const [asking, setAsking] = useState(false)
  const [askError, setAskError] = useState('')
  const [qaResult, setQaResult] = useState(null)
  const [citationsOpen, setCitationsOpen] = useState(true)

  if (!canManage && attachments.length === 0) return null

  async function handleFileChange(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || uploading) return

    setUploading(true)
    setUploadError('')
    setOpen(true)
    try {
      const data = await uploadTaskAttachment(task.id, file)
      onTaskUpdated?.(data.task)
    } catch (error) {
      setUploadError(error.message || 'Unable to upload document.')
    } finally {
      setUploading(false)
    }
  }

  async function handleDeleteAttachment(attachmentId) {
    if (deletingId) return
    setDeletingId(attachmentId)
    setUploadError('')
    try {
      await deleteTaskAttachment(task.id, attachmentId)
      const nextAttachments = attachments.filter((item) => item.id !== attachmentId)
      if (selectedAttachmentId === attachmentId) setSelectedAttachmentId('')
      if (nextAttachments.length === 0) setQaResult(null)
      onTaskUpdated?.({ ...task, attachments: nextAttachments })
    } catch (error) {
      setUploadError(error.message || 'Unable to remove document.')
    } finally {
      setDeletingId('')
    }
  }

  async function handleAskSubmit(event) {
    event.preventDefault()
    const trimmed = question.trim()
    if (!trimmed || asking) return

    setAsking(true)
    setAskError('')
    try {
      const result = await askTaskAttachments(task.id, {
        question: trimmed,
        attachmentId: selectedAttachmentId || undefined,
      })
      setQaResult(result)
      setCitationsOpen(true)
    } catch (error) {
      setAskError(error.message || 'Unable to answer question from documents.')
    } finally {
      setAsking(false)
    }
  }

  return (
    <section className="task-docs" aria-label={`Documents and Q&A for ${task.title}`}>
      <div className="task-docs-header">
        <button
          type="button"
          className="task-docs-toggle"
          aria-expanded={open}
          onClick={() => setOpen((prev) => !prev)}
        >
          {open ? <ChevronDown size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
          <Paperclip size={14} aria-hidden="true" />
          <span>Documents ({attachments.length})</span>
        </button>
        {canManage && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              className="visually-hidden"
              accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
              aria-label={`Upload PDF, TXT, or Markdown document to ${task.title}`}
              onChange={handleFileChange}
            />
            <button
              type="button"
              className="button secondary task-docs-upload-btn"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={13} aria-hidden="true" />
              {uploading ? 'Indexing...' : 'Attach doc'}
            </button>
          </>
        )}
      </div>

      {uploadError && <p className="field-error" role="alert">{uploadError}</p>}

      {open && (
        <div className="task-docs-body">
          {attachments.length === 0 ? (
            <p className="task-docs-empty">Attach a `.pdf`, `.txt`, or `.md` file to ask grounded questions.</p>
          ) : (
            <>
              <ul className="task-docs-list">
                {attachments.map((doc) => (
                  <li key={doc.id} className="task-doc-item">
                    <span className="task-doc-name" title={doc.filename || doc.originalName}>
                      <FileText size={14} aria-hidden="true" />
                      <span>{doc.filename || doc.originalName}</span>
                    </span>
                    <span className="task-doc-meta">
                      <span className="task-doc-chunks">{doc.chunkCount} chunks</span>
                      {canManage && (
                        <button
                          type="button"
                          className="icon-button task-doc-delete"
                          aria-label={`Remove ${doc.filename || doc.originalName}`}
                          disabled={deletingId === doc.id}
                          onClick={() => handleDeleteAttachment(doc.id)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>

              {canManage && (
                <form className="task-ask-form" onSubmit={handleAskSubmit}>
                  {attachments.length > 1 && (
                    <select
                      className="task-ask-scope"
                      aria-label="Document scope"
                      value={selectedAttachmentId}
                      disabled={asking}
                      onChange={(event) => setSelectedAttachmentId(event.target.value)}
                    >
                      <option value="">All attached documents</option>
                      {attachments.map((doc) => (
                        <option key={doc.id} value={doc.id}>{doc.filename || doc.originalName}</option>
                      ))}
                    </select>
                  )}
                  <div className="task-ask-row">
                    <input
                      type="text"
                      value={question}
                      maxLength={1000}
                      disabled={asking}
                      placeholder="Ask a question about attached docs..."
                      aria-label={`Ask a question about documents for ${task.title}`}
                      onChange={(event) => setQuestion(event.target.value)}
                    />
                    <button
                      type="submit"
                      className="button primary task-ask-btn"
                      disabled={asking || !question.trim()}
                    >
                      <Send size={13} aria-hidden="true" />
                      {asking ? 'Asking...' : 'Ask'}
                    </button>
                  </div>
                </form>
              )}

              {askError && <p className="field-error" role="alert">{askError}</p>}

              {qaResult && (
                <div className="task-qa-answer" aria-label="Document answer">
                  <strong>Answer</strong>
                  <p>{qaResult.answer}</p>
                  {Array.isArray(qaResult.citations) && qaResult.citations.length > 0 && (
                    <div className="task-qa-citations">
                      <button
                        type="button"
                        className="task-citations-toggle"
                        aria-expanded={citationsOpen}
                        onClick={() => setCitationsOpen((prev) => !prev)}
                      >
                        {citationsOpen ? <ChevronDown size={13} aria-hidden="true" /> : <ChevronRight size={13} aria-hidden="true" />}
                        <span>Citations ({qaResult.citations.length})</span>
                      </button>
                      {citationsOpen && (
                        <ul className="task-citations-list">
                          {qaResult.citations.map((citation, index) => (
                            <li key={`${citation.filename}-${citation.chunkIndex}-${index}`} className="task-citation-item">
                              <div className="task-citation-meta">
                                <span>{citation.filename}</span>
                                <span>Chunk #{citation.chunkIndex + 1}</span>
                                {typeof citation.score === 'number' && <span>Score {citation.score.toFixed(2)}</span>}
                              </div>
                              <p className="task-citation-snippet">{citation.snippet}</p>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  )
}
