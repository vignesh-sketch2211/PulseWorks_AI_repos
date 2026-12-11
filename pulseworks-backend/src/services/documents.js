import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const pdfParse = require('pdf-parse/lib/pdf-parse.js')

export const MAX_DOCUMENT_SIZE = 5 * 1024 * 1024

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.txt', '.md'])
const ALLOWED_MIME_BY_EXT = {
  '.pdf': new Set(['application/pdf', 'application/x-pdf']),
  '.txt': new Set(['text/plain', 'application/octet-stream']),
  '.md': new Set(['text/markdown', 'text/x-markdown', 'text/plain', 'application/octet-stream']),
}

export function isSupportedDocumentFile(file) {
  if (!file) return false
  const ext = path.extname(file.originalname || '').toLowerCase()
  if (!ALLOWED_EXTENSIONS.has(ext)) return false
  const mime = (file.mimetype || '').toLowerCase().split(';')[0].trim()
  return ALLOWED_MIME_BY_EXT[ext].has(mime)
}

export async function extractTextFromDocument(file) {
  if (!file || !isSupportedDocumentFile(file)) {
    throw Object.assign(
      new Error('Unsupported file type. Only PDF (.pdf), plain text (.txt), and Markdown (.md) documents are allowed.'),
      { status: 400 },
    )
  }

  if (!file.buffer || file.buffer.length === 0) {
    throw Object.assign(new Error('Uploaded document is empty.'), { status: 400 })
  }

  const ext = path.extname(file.originalname || '').toLowerCase()
  let extractedText = ''

  if (ext === '.pdf') {
    let parsed
    try {
      // Copy into an unpooled Uint8Array (byteOffset === 0) because pdf-parse/pdf.js reads .buffer directly.
      parsed = await pdfParse(Uint8Array.from(file.buffer))
    } catch {
      throw Object.assign(
        new Error('Unable to parse PDF file. Ensure it is a valid, unencrypted PDF.'),
        { status: 400 },
      )
    }
    extractedText = (parsed?.text || '').replace(/\r\n/g, '\n').trim()
    if (!extractedText) {
      throw Object.assign(
        new Error('No extractable text found in PDF. Empty or scanned image-only PDFs are not supported.'),
        { status: 400 },
      )
    }
    return extractedText
  }

  extractedText = file.buffer.toString('utf8').replace(/\r\n/g, '\n').trim()
  if (!extractedText) {
    throw Object.assign(new Error('Uploaded document contains no extractable text.'), { status: 400 })
  }

  return extractedText
}

export function chunkText(text, { chunkSize = 900, overlap = 150 } = {}) {
  const normalized = (text || '').replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  if (!normalized) return []
  if (normalized.length <= chunkSize) return [normalized]

  const chunks = []
  let start = 0

  while (start < normalized.length) {
    const hardEnd = Math.min(start + chunkSize, normalized.length)
    let splitEnd = hardEnd

    if (hardEnd < normalized.length) {
      const lookbackStart = Math.max(start + Math.floor(chunkSize * 0.5), start + 1)
      const windowText = normalized.slice(lookbackStart, hardEnd)
      const breakCandidates = [
        windowText.lastIndexOf('\n\n'),
        windowText.lastIndexOf('\n'),
        windowText.lastIndexOf('. '),
        windowText.lastIndexOf(' '),
      ]
      const bestBreak = breakCandidates.find((idx) => idx > 0)
      if (bestBreak !== undefined) {
        splitEnd = lookbackStart + bestBreak + 1
      }
    }

    const slice = normalized.slice(start, splitEnd).trim()
    if (slice) chunks.push(slice)

    if (splitEnd >= normalized.length) break
    start = Math.max(splitEnd - overlap, start + 1)
  }

  return chunks
}

export function buildSnippet(text, maxLength = 220) {
  const compact = (text || '').replace(/\s+/g, ' ').trim()
  if (compact.length <= maxLength) return compact
  return `${compact.slice(0, maxLength - 3).trimEnd()}...`
}
