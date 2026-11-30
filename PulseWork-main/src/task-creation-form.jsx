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

  useEffect(() => {
    const dialog = dialogRef.current
    dialog.showModal()
    titleRef.current.focus()
    return () => dialog.close()
  }, [])

  useEffect(() => {
    dialogRef.current.querySelector('[aria-invalid="true"]')?.focus()
  }, [errors])

  function closeForm() {
    dialogRef.current.close()
    onClose()
  }

  function handleSubmit(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    if (form.elements.dueDate.validity.badInput) data.dueDate = null

    const result = taskInputSchema.safeParse(data)
    if (result.success) {
      dialogRef.current.close()
      onCreate(result.data)
      return
    }

    const nextErrors = {}
    for (const issue of result.error.issues) {
      const field = issue.path[0] ?? 'form'
      nextErrors[field] ??= issue.message
    }
    setErrors(nextErrors)
  }

  function handleCancel(event) {
    event.preventDefault()
    closeForm()
  }

  return (
    <dialog className="task-dialog" ref={dialogRef} aria-labelledby="task-dialog-title" onCancel={handleCancel}>
      <div className="dialog-header">
        <h2 id="task-dialog-title">New task</h2>
        <button className="icon-button" type="button" aria-label="Close new task" onClick={closeForm}>
          <X size={22} aria-hidden="true" />
        </button>
      </div>
      <form aria-label="Task details" noValidate onSubmit={handleSubmit}>
        <Field name="title" label="Title" error={errors.title}>
          {(props) => <input {...props} ref={titleRef} type="text" />}
        </Field>
        <Field name="description" label="Description" optional error={errors.description}>
          {(props) => <textarea {...props} rows={3} />}
        </Field>
        <div className="form-row">
          <Field name="priority" label="Priority" error={errors.priority}>
            {(props) => (
              <select {...props} defaultValue="">
                <option value="" disabled>Select a priority</option>
                {priorities.map((priority) => <option key={priority}>{priority}</option>)}
              </select>
            )}
          </Field>
          <Field name="dueDate" label="Due date" optional error={errors.dueDate}>
            {(props) => <input {...props} type="date" />}
          </Field>
        </div>
        {errors.form && <p className="field-error" role="alert">{errors.form}</p>}
        <div className="dialog-actions">
          <button className="button secondary" type="button" onClick={closeForm}>Cancel</button>
          <button className="button primary" type="submit"><Plus size={18} aria-hidden="true" /> Create task</button>
        </div>
      </form>
    </dialog>
  )
}
