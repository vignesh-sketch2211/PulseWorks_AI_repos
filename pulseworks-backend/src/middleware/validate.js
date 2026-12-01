import { validationResult } from 'express-validator'

export function handleValidation(req, res, next) {
  const result = validationResult(req)
  if (result.isEmpty()) return next()

  res.status(400).json({
    error: 'Validation failed',
    details: result.array().map((item) => ({
      field: item.path,
      message: item.msg,
    })),
  })
}
