const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, status, details) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

async function request(path, options = {}) {
  const { body, headers = {}, ...rest } = options
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData

  const response = await fetch(`${apiBase}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body === undefined || isFormData || typeof body === 'string' ? body : JSON.stringify(body),
  })

  if (response.status === 204) return null

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const message = data?.details?.[0]?.message || data?.error || `Request failed (${response.status})`
    throw new ApiError(message, response.status, data?.details)
  }

  return data
}

export function getCurrentUser() {
  return request('/api/users/me')
}

export function registerUser({ name, email, password }) {
  return request('/api/users/register', {
    method: 'POST',
    body: { name, email, password },
  })
}

export function loginUser({ email, password }) {
  return request('/api/users/login', {
    method: 'POST',
    body: { email, password },
  })
}

export function logoutUser() {
  return request('/api/users/logout', { method: 'POST' })
}

export function fetchTasks(params = {}) {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value))
    }
  }
  const query = search.toString()
  return request(`/api/tasks${query ? `?${query}` : ''}`)
}

export function createTask(payload) {
  return request('/api/tasks', {
    method: 'POST',
    body: payload,
  })
}

export function updateTask(id, payload) {
  return request(`/api/tasks/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: payload,
  })
}

export function deleteTask(id) {
  return request(`/api/tasks/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export function uploadTaskAttachment(id, file) {
  const formData = new FormData()
  formData.append('file', file)
  return request(`/api/tasks/${encodeURIComponent(id)}/attachments`, {
    method: 'POST',
    body: formData,
  })
}

export function deleteTaskAttachment(id, attachmentId) {
  return request(`/api/tasks/${encodeURIComponent(id)}/attachments/${encodeURIComponent(attachmentId)}`, {
    method: 'DELETE',
  })
}

export function askTaskAttachments(id, { question, attachmentId } = {}) {
  return request(`/api/tasks/${encodeURIComponent(id)}/attachments/ask`, {
    method: 'POST',
    body: attachmentId ? { question, attachmentId } : { question },
  })
}

export function summarizeTask(payload) {
  return request('/api/ai/summarize', {
    method: 'POST',
    body: payload,
  })
}

export function fetchActivity(limit = 30) {
  return request(`/api/activity?limit=${encodeURIComponent(limit)}`)
}

export function fetchChatMessages(limit = 50) {
  return request(`/api/chat?limit=${encodeURIComponent(limit)}`)
}
