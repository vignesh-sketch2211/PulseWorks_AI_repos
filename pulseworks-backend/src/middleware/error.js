export function notFound(req, res) {
  res.status(404).json({ error: 'Route not found', path: req.originalUrl })
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error)

  if (error.name === 'ValidationError') {
    const details = Object.values(error.errors).map((item) => ({
      field: item.path,
      message: item.message,
    }))
    return res.status(400).json({ error: 'Validation failed', details })
  }

  if (error.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid identifier' })
  }

  if (error.code === 11000) {
    return res.status(409).json({ error: 'A record with that value already exists' })
  }

  if (error.name === 'MulterError') {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
    const message = error.code === 'LIMIT_FILE_SIZE'
      ? 'Uploaded file exceeds the 5 MB size limit'
      : error.message
    return res.status(status).json({ error: message })
  }

  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON payload' })
  }

  const status = error.status || error.statusCode || 500
  const message = status >= 500 && process.env.NODE_ENV === 'production'
    ? 'Internal server error'
    : error.message

  res.status(status).json({ error: message })
}
