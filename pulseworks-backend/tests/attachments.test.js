import { jest } from '@jest/globals'
import mongoose from 'mongoose'
import request from 'supertest'
import app from '../src/app.js'
import DocumentChunk from '../src/models/documentChunk.js'
import { clearTestDb, setupTestDb, teardownTestDb } from './setup.js'

function buildTestPdfBuffer(text = '') {
  const escaped = text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
  const streamBody = text
    ? `BT\n/F1 12 Tf\n72 720 Td\n(${escaped}) Tj\nET`
    : 'BT\nET'

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamBody, 'utf8')} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ]

  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'))
    pdf += obj
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8')
  pdf += `xref\n0 ${objects.length + 1}\n`
  pdf += '0000000000 65535 f \n'
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
  return Buffer.from(pdf, 'utf8')
}

const TEST_DIMENSIONS = 8

function configureTestAiEnv() {
  process.env.AI_API_KEY = 'test-chat-key'
  process.env.AI_BASE_URL = 'https://openrouter.ai/api/v1'
  process.env.AI_MODEL = 'openai/gpt-4o-mini'
  process.env.EMBEDDING_API_KEY = 'test-embedding-key'
  process.env.EMBEDDING_BASE_URL = 'https://openrouter.ai/api/v1'
  process.env.EMBEDDING_MODEL = 'openai/text-embedding-3-small'
  process.env.EMBEDDING_DIMENSIONS = String(TEST_DIMENSIONS)
}

function clearTestAiEnv() {
  delete process.env.AI_API_KEY
  delete process.env.AI_BASE_URL
  delete process.env.AI_MODEL
  delete process.env.EMBEDDING_API_KEY
  delete process.env.EMBEDDING_BASE_URL
  delete process.env.EMBEDDING_MODEL
  delete process.env.EMBEDDING_DIMENSIONS
}

async function createAuthenticatedAgent(user) {
  const agent = request.agent(app)
  const res = await agent.post('/api/users/register').send(user).expect(201)
  return { agent, user: res.body.user }
}

beforeAll(async () => {
  await setupTestDb()
})

beforeEach(() => {
  configureTestAiEnv()
})

afterEach(async () => {
  jest.restoreAllMocks()
  clearTestAiEnv()
  await clearTestDb()
})

afterAll(async () => {
  await teardownTestDb()
})

describe('Task document attachments & vector Q&A', () => {
  const userA = {
    name: 'Alice Owner',
    email: 'alice.docs@example.com',
    password: 'Password123!',
  }
  const userB = {
    name: 'Bob Member',
    email: 'bob.docs@example.com',
    password: 'Password123!',
  }

  test('enforces authentication on attachment upload, delete, and ask routes', async () => {
    const fakeTaskId = new mongoose.Types.ObjectId().toString()
    const fakeAttachmentId = new mongoose.Types.ObjectId().toString()

    await request(app).post(`/api/tasks/${fakeTaskId}/attachments`).expect(401)
    await request(app).post(`/api/tasks/${fakeTaskId}/attachments/ask`).send({ question: 'What is the deadline?' }).expect(401)
    await request(app).delete(`/api/tasks/${fakeTaskId}/attachments/${fakeAttachmentId}`).expect(401)
  })

  test('enforces task ownership isolation across upload, ask, and delete', async () => {
    const { agent: agentA } = await createAuthenticatedAgent(userA)
    const { agent: agentB } = await createAuthenticatedAgent(userB)

    const created = await agentA
      .post('/api/tasks')
      .send({ title: 'Confidential Specs', priority: 'High' })
      .expect(201)
    const taskId = created.body.task.id

    await agentB
      .post(`/api/tasks/${taskId}/attachments`)
      .attach('file', Buffer.from('Secret specs content', 'utf8'), { filename: 'specs.txt', contentType: 'text/plain' })
      .expect(403)

    await agentB
      .post(`/api/tasks/${taskId}/attachments/ask`)
      .send({ question: 'What are the specs?' })
      .expect(403)

    await agentB
      .delete(`/api/tasks/${taskId}/attachments/${new mongoose.Types.ObjectId().toString()}`)
      .expect(403)
  })

  test('rejects missing, unsupported, empty, scanned PDF, and oversized uploads with 400', async () => {
    const { agent } = await createAuthenticatedAgent(userA)
    const created = await agent.post('/api/tasks').send({ title: 'Upload validation', priority: 'Medium' }).expect(201)
    const taskId = created.body.task.id

    await agent.post(`/api/tasks/${taskId}/attachments`).expect(400)

    const unsupportedRes = await agent
      .post(`/api/tasks/${taskId}/attachments`)
      .attach('file', Buffer.from('PNGDATA', 'utf8'), { filename: 'diagram.png', contentType: 'image/png' })
      .expect(400)
    expect(unsupportedRes.body.error).toMatch(/unsupported file type/i)

    const emptyTextRes = await agent
      .post(`/api/tasks/${taskId}/attachments`)
      .attach('file', Buffer.from('   \n  ', 'utf8'), { filename: 'empty.txt', contentType: 'text/plain' })
      .expect(400)
    expect(emptyTextRes.body.error).toMatch(/empty|no extractable text/i)

    const scannedPdfRes = await agent
      .post(`/api/tasks/${taskId}/attachments`)
      .attach('file', buildTestPdfBuffer(''), { filename: 'scanned.pdf', contentType: 'application/pdf' })
      .expect(400)
    expect(scannedPdfRes.body.error).toMatch(/no extractable text/i)

    const oversizedBuffer = Buffer.alloc(5 * 1024 * 1024 + 1024, 'a')
    const oversizedRes = await agent
      .post(`/api/tasks/${taskId}/attachments`)
      .attach('file', oversizedBuffer, { filename: 'huge.txt', contentType: 'text/plain' })
      .expect(400)
    expect(oversizedRes.body.error).toMatch(/limit/i)
  })

  test('fails cleanly with 503 JSON when embedding or chat credentials are missing', async () => {
    const { agent } = await createAuthenticatedAgent(userA)
    const created = await agent.post('/api/tasks').send({ title: 'Config check', priority: 'Low' }).expect(201)
    const taskId = created.body.task.id

    delete process.env.EMBEDDING_API_KEY
    const embedMissingRes = await agent
      .post(`/api/tasks/${taskId}/attachments`)
      .attach('file', Buffer.from('Document text for config check.', 'utf8'), { filename: 'notes.md', contentType: 'text/markdown' })
      .expect(503)
    expect(embedMissingRes.body.error).toMatch(/embedding service is not configured/i)
    expect(await DocumentChunk.countDocuments({ taskId })).toBe(0)

    process.env.EMBEDDING_API_KEY = 'test-embedding-key'
    delete process.env.AI_API_KEY
    const chatMissingRes = await agent
      .post(`/api/tasks/${taskId}/attachments/ask`)
      .send({ question: 'What does notes.md say?' })
      .expect(503)
    expect(chatMissingRes.body.error).toMatch(/ai chat service is not configured/i)
  })

  test('chunks and embeds .md and .pdf uploads, and cleans up chunks on attachment and task deletion', async () => {
    const { agent, user } = await createAuthenticatedAgent(userA)
    const created = await agent.post('/api/tasks').send({ title: 'Release docs', priority: 'High' }).expect(201)
    const taskId = created.body.task.id

    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).endsWith('/embeddings')) {
        const body = JSON.parse(init.body)
        return new Response(JSON.stringify({
          data: body.input.map((_text, index) => ({
            index,
            embedding: Array.from({ length: TEST_DIMENSIONS }, (_, d) => (index + 1) * 0.01 + d * 0.001),
          })),
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      throw new Error(`Unexpected fetch URL: ${url}`)
    })

    const longMarkdown = Array.from({ length: 40 }, (_, idx) => `Section ${idx + 1}: PulseWorks deployment requires verifying environment variables and Atlas vector indexes.`).join('\n')
    const mdRes = await agent
      .post(`/api/tasks/${taskId}/attachments`)
      .attach('file', Buffer.from(longMarkdown, 'utf8'), { filename: 'runbook.md', contentType: 'text/markdown' })
      .expect(201)

    expect(mdRes.body.chunkCount).toBeGreaterThan(1)
    expect(mdRes.body.task.id).toBe(taskId)
    expect(mdRes.body.task._id).toBeUndefined()
    expect(mdRes.body.task.attachments).toHaveLength(1)
    expect(mdRes.body.attachment.id).toBe(mdRes.body.task.attachments[0].id)
    expect(mdRes.body.attachment.filename).toBe('runbook.md')
    expect(fetchSpy).toHaveBeenCalledTimes(1)

    const mdChunks = await DocumentChunk.find({ taskId, attachmentId: mdRes.body.attachment.id }).sort({ chunkIndex: 1 }).lean()
    expect(mdChunks).toHaveLength(mdRes.body.chunkCount)
    expect(mdChunks[0].userId.toString()).toBe(user.id)
    expect(mdChunks[0].taskId.toString()).toBe(taskId)
    expect(mdChunks[0].embedding).toHaveLength(TEST_DIMENSIONS)

    const pdfRes = await agent
      .post(`/api/tasks/${taskId}/attachments`)
      .attach('file', buildTestPdfBuffer('Quarterly target is December 15 for v2 launch.'), { filename: 'roadmap.pdf', contentType: 'application/pdf' })
      .expect(201)

    expect(pdfRes.body.chunkCount).toBe(1)
    expect(pdfRes.body.task.attachments).toHaveLength(2)

    await agent.delete(`/api/tasks/${taskId}/attachments/${mdRes.body.attachment.id}`).expect(204)
    expect(await DocumentChunk.countDocuments({ taskId, attachmentId: mdRes.body.attachment.id })).toBe(0)
    expect(await DocumentChunk.countDocuments({ taskId, attachmentId: pdfRes.body.attachment.id })).toBe(1)

    await agent.delete(`/api/tasks/${taskId}`).expect(204)
    expect(await DocumentChunk.countDocuments({ taskId })).toBe(0)
  })

  test('executes $vectorSearch with ObjectId filters and returns grounded citations', async () => {
    const { agent, user } = await createAuthenticatedAgent(userA)
    const created = await agent.post('/api/tasks').send({ title: 'Architecture review', priority: 'High' }).expect(201)
    const taskId = created.body.task.id
    const attachmentId = new mongoose.Types.ObjectId().toString()

    // Seed attachment metadata on the task
    const fetchSpy = jest.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).endsWith('/embeddings')) {
        const body = JSON.parse(init.body)
        return new Response(JSON.stringify({
          data: body.input.map((_text, index) => ({
            index,
            embedding: Array.from({ length: TEST_DIMENSIONS }, () => 0.25),
          })),
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      if (String(url).endsWith('/chat/completions')) {
        const body = JSON.parse(init.body)
        expect(body.messages[1].content).toContain('MongoDB Atlas Vector Search')
        return new Response(JSON.stringify({
          choices: [{ message: { content: 'The system uses MongoDB Atlas Vector Search with index vector_index [design.md, chunk 1].' } }],
        }), { status: 200, headers: { 'Content-Type': 'application/json' } })
      }
      throw new Error(`Unexpected fetch URL: ${url}`)
    })

    const uploadRes = await agent
      .post(`/api/tasks/${taskId}/attachments`)
      .attach('file', Buffer.from('PulseWorks uses MongoDB Atlas Vector Search on index vector_index.', 'utf8'), { filename: 'design.md', contentType: 'text/markdown' })
      .expect(201)
    const uploadedAttachmentId = uploadRes.body.attachment.id

    await agent.post(`/api/tasks/${taskId}/attachments/ask`).send({ question: '' }).expect(400)
    await agent.post(`/api/tasks/${taskId}/attachments/ask`).send({ question: 'Valid?', attachmentId: 'not-an-id' }).expect(400)
    await agent.post(`/api/tasks/${taskId}/attachments/ask`).send({ question: 'Valid?', attachmentId }).expect(404)

    const aggregateSpy = jest.spyOn(DocumentChunk, 'aggregate').mockResolvedValueOnce([
      {
        attachmentId: uploadedAttachmentId,
        filename: 'design.md',
        chunkIndex: 0,
        text: 'PulseWorks uses MongoDB Atlas Vector Search on index vector_index.',
        score: 0.93456,
      },
    ])

    const askRes = await agent
      .post(`/api/tasks/${taskId}/attachments/ask`)
      .send({ question: 'Which search engine does PulseWorks use?', attachmentId: uploadedAttachmentId })
      .expect(200)

    expect(aggregateSpy).toHaveBeenCalledTimes(1)
    const pipeline = aggregateSpy.mock.calls[0][0]
    expect(pipeline[0].$vectorSearch.index).toBe('vector_index')
    expect(pipeline[0].$vectorSearch.path).toBe('embedding')
    expect(pipeline[0].$vectorSearch.filter.userId).toBeInstanceOf(mongoose.Types.ObjectId)
    expect(pipeline[0].$vectorSearch.filter.taskId).toBeInstanceOf(mongoose.Types.ObjectId)
    expect(pipeline[0].$vectorSearch.filter.userId.toString()).toBe(user.id)
    expect(pipeline[0].$vectorSearch.filter.taskId.toString()).toBe(taskId)
    expect(pipeline[0].$vectorSearch.filter.attachmentId).toBe(uploadedAttachmentId)

    expect(askRes.body.answer).toContain('MongoDB Atlas Vector Search')
    expect(askRes.body.citations).toEqual([
      {
        filename: 'design.md',
        chunkIndex: 0,
        snippet: 'PulseWorks uses MongoDB Atlas Vector Search on index vector_index.',
        score: 0.9346,
      },
    ])

    aggregateSpy.mockResolvedValueOnce([])
    const emptyAskRes = await agent
      .post(`/api/tasks/${taskId}/attachments/ask`)
      .send({ question: 'What is the secret launch budget?' })
      .expect(200)

    expect(emptyAskRes.body.answer).toMatch(/does not contain/i)
    expect(emptyAskRes.body.citations).toEqual([])
    expect(fetchSpy).toHaveBeenCalledTimes(4)
  })
})
