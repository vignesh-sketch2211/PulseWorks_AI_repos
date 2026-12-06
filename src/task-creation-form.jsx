import { useEffect, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { priorities, taskInputSchema } from './tasks.js'

function Field({ name, label, optional, error, children }) {
  const id = `task-${name}`

  return (
    <div className="form-field">
      <label htmlFor={id}>{label} {optional && <span>(optional)</span>}</label>
      {children({
        id,
        name,
        required: !optional,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error ? `${id}-error` : undefined,
      })}
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    </div>
  )
}

export function TaskCreationForm({ onCreate, onClose }) {
  const dialogRef = useRef(null)
  const titleRef = useRef(null)
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    titleRef.current?.focus()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  useEffect(() => {
    dialogRef.current?.querySelector('[aria-invalid="true"]')?.focus()
  }, [errors])

  function closeForm() {
    if (dialogRef.current?.open) dialogRef.current.close()
    onClose()
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    if (form.elements.dueDate.validity.badInput) data.dueDate = null

    const result = taskInputSchema.safeParse(data)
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
      await onCreate(result.data)
      if (dialogRef.current?.open) dialogRef.current.close()
    } catch (error) {
      setErrors({ form: error.message || 'Unable to create task.' })
    } finally {
      setSubmitting(false)
    }
  }

  function handleCancel(event) {
    event.preventDefault()
    if (!submitting) closeForm()
  }

  return (
    <dialog className="task-dialog" ref={dialogRef} aria-labelledby="task-dialog-title" onCancel={handleCancel}>
      <div className="dialog-header">
        <h2 id="task-dialog-title">New task</h2>
        <button className="icon-button" type="button" aria-label="Close new task" disabled={submitting} onClick={closeForm}>
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <form aria-label="Task details" noValidate onSubmit={handleSubmit}>
        <Field name="title" label="Title" error={errors.title}>
          {(props) => <input {...props} ref={titleRef} type="text" disabled={submitting} />}
        </Field>
        <Field name="description" label="Description" optional error={errors.description}>
          {(props) => <textarea {...props} rows={3} disabled={submitting} />}
        </Field>
        <div className="form-row">
          <Field name="priority" label="Priority" error={errors.priority}>
            {(props) => (
              <select {...props} defaultValue="" disabled={submitting}>
                <option value="" disabled>Select a priority</option>
                {priorities.map((priority) => <option key={priority}>{priority}</option>)}
              </select>
            )}
          </Field>
          <Field name="dueDate" label="Due date" optional error={errors.dueDate}>
            {(props) => <input {...props} type="date" disabled={submitting} />}
          </Field>
        </div>
        {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
        <div className="dialog-actions">
          <button className="button secondary" type="button" disabled={submitting} onClick={closeForm}>Cancel</button>
          <button className="button primary" type="submit" disabled={submitting}>
            <Plus size={18} aria-hidden="true" /> {submitting ? 'Creating...' : 'Create task'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
