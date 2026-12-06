import { z } from 'zod'

export const priorities = ['Low', 'Medium', 'High']
export const statuses = ['To Do', 'In Progress', 'Done']
export const allTasksFilter = 'All Tasks'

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

export const loginInputSchema = z.strictObject({
  email: z.string().trim().email('Enter a valid email address.').max(254, 'Email is too long.'),
  password: z.string().min(1, 'Enter your password.').max(72, 'Password is too long.'),
})

export const registerInputSchema = z.strictObject({
  name: z.string().trim().min(1, 'Enter your name.').max(100, 'Use 100 characters or fewer.'),
  email: z.string().trim().email('Enter a valid email address.').max(254, 'Email is too long.'),
  password: z.string().min(8, 'Password must be 8–72 characters.').max(72, 'Password must be 8–72 characters.'),
})
