import { z } from 'zod'

export const priorities = ['Low', 'Medium', 'High']
export const statuses = ['To Do', 'In Progress', 'Done']
export const allTasksFilter = 'All Tasks'
export const storageKey = 'pulseworks-ai.tasks.v1'

const title = z.string().trim().min(1, 'Enter a title.').max(120, 'Use 120 characters or fewer.')
const description = z.string().trim().max(1000, 'Use 1,000 characters or fewer.')
const priority = z.enum(priorities, { error: 'Choose a priority.' })
const dueDate = z.iso.date({ error: 'Enter a valid due date.' })

function optionalFormValue(schema) {
  return z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    schema.optional(),
  )
}

export const taskInputSchema = z.strictObject({
  title,
  description: optionalFormValue(description),
  priority,
  dueDate: optionalFormValue(dueDate),
})

const storedTasksSchema = z.array(z.strictObject({
  id: z.uuid(),
  createdAt: z.iso.datetime(),
  title,
  description: description.optional(),
  priority,
  dueDate: dueDate.optional(),
  status: z.enum(statuses),
  attachment: z.object({
    url: z.string().regex(/^https:\/\//),
    publicId: z.string(),
    originalName: z.string(),
    mimeType: z.string(),
    size: z.number().max(5 * 1024 * 1024),
  }).optional(),
})).refine((tasks) => new Set(tasks.map((task) => task.id)).size === tasks.length)

export const sampleTasks = [
  {
    id: 'sample-onboarding',
    title: 'Draft the onboarding checklist',
    description: 'List the accounts, tools, and workspace access a new teammate needs in their first week.',
    priority: 'High',
    status: 'To Do',
    sample: true,
  },
  {
    id: 'sample-feedback',
    title: 'Review dashboard feedback',
    description: 'Group feedback from the first walkthrough and identify the changes to make next.',
    priority: 'Medium',
    status: 'In Progress',
    sample: true,
  },
  {
    id: 'sample-kickoff',
    title: 'Publish the kickoff notes',
    description: 'Capture the decisions from kickoff and share the next steps with the workspace team.',
    priority: 'Low',
    status: 'Done',
    sample: true,
  },
]

export function readTasks() {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (raw === null) return { tasks: [], storageAvailable: true }

    const result = storedTasksSchema.safeParse(JSON.parse(raw))
    if (result.success) return { tasks: result.data, storageAvailable: true }
  } catch {
    // The dashboard can still accept tasks when browser storage is inaccessible.
  }

  return { tasks: [], storageAvailable: false }
}

export function addTask(workspace, task) {
  if (workspace.storageAvailable) {
    const latest = readTasks()
    if (latest.storageAvailable) {
      const tasks = [task, ...latest.tasks]
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(tasks))
        return { tasks, storageAvailable: true }
      } catch {
        return { tasks, storageAvailable: false }
      }
    }
  }

  return { tasks: [task, ...workspace.tasks], storageAvailable: false }
}
