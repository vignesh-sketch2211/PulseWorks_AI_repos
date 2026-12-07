import request from 'supertest'
import app from '../src/app.js'
import { clearTestDb, setupTestDb, teardownTestDb } from './setup.js'

beforeAll(async () => {
  await setupTestDb()
})

afterEach(async () => {
  await clearTestDb()
})

afterAll(async () => {
  await teardownTestDb()
})

async function createAuthenticatedAgent(user) {
  const agent = request.agent(app)
  const res = await agent.post('/api/users/register').send(user).expect(201)
  return { agent, user: res.body.user }
}

describe('Task CRUD routes (/api/tasks)', () => {
  const userA = {
    name: 'Alice Owner',
    email: 'alice.tasks@example.com',
    password: 'Password123!',
  }
  const userB = {
    name: 'Bob Member',
    email: 'bob.tasks@example.com',
    password: 'Password123!',
  }

  test('rejects unauthenticated task requests with 401', async () => {
    await request(app).get('/api/tasks').expect(401)
    await request(app).post('/api/tasks').send({ title: 'Unauthorized task' }).expect(401)
    await request(app).patch('/api/tasks/507f1f77bcf86cd799439011').send({ status: 'Done' }).expect(401)
    await request(app).delete('/api/tasks/507f1f77bcf86cd799439011').expect(401)
  })

  test('POST /api/tasks creates a task and returns normalized id', async () => {
    const { agent, user } = await createAuthenticatedAgent(userA)

    const createRes = await agent
      .post('/api/tasks')
      .send({
        title: "Ship Q4 release & notes",
        description: 'Verify tests and build before release',
        priority: 'High',
        status: 'To Do',
        dueDate: '2026-12-20',
      })
      .expect(201)

    const { task } = createRes.body
    expect(task).toBeDefined()
    expect(typeof task.id).toBe('string')
    expect(task._id).toBeUndefined()
    expect(task.__v).toBeUndefined()
    expect(task.title).toBe("Ship Q4 release & notes")
    expect(task.priority).toBe('High')
    expect(task.status).toBe('To Do')
    expect(task.owner.id).toBe(user.id)
  })

  test('GET /api/tasks returns created tasks for authenticated user', async () => {
    const { agent } = await createAuthenticatedAgent(userA)

    await agent.post('/api/tasks').send({ title: 'First task', priority: 'Low', status: 'To Do' }).expect(201)
    await agent.post('/api/tasks').send({ title: 'Second task', priority: 'High', status: 'In Progress' }).expect(201)

    const listRes = await agent.get('/api/tasks').expect(200)
    expect(listRes.body.tasks).toHaveLength(2)
    expect(listRes.body.pagination.total).toBe(2)
    expect(listRes.body.tasks.every((t) => typeof t.id === 'string' && t._id === undefined)).toBe(true)

    const filteredRes = await agent.get('/api/tasks?status=In%20Progress').expect(200)
    expect(filteredRes.body.tasks).toHaveLength(1)
    expect(filteredRes.body.tasks[0].title).toBe('Second task')
  })

  test('PATCH /api/tasks/:id updates status, title, and priority', async () => {
    const { agent } = await createAuthenticatedAgent(userA)

    const created = await agent
      .post('/api/tasks')
      .send({ title: 'Initial title', priority: 'Low', status: 'To Do' })
      .expect(201)

    const taskId = created.body.task.id
    const updateRes = await agent
      .patch(`/api/tasks/${taskId}`)
      .send({ title: 'Updated title', priority: 'High', status: 'Done' })
      .expect(200)

    expect(updateRes.body.task).toMatchObject({
      id: taskId,
      title: 'Updated title',
      priority: 'High',
      status: 'Done',
    })
  })

  test('DELETE /api/tasks/:id removes task and subsequent fetch returns 404', async () => {
    const { agent } = await createAuthenticatedAgent(userA)

    const created = await agent
      .post('/api/tasks')
      .send({ title: 'Temporary task', priority: 'Medium' })
      .expect(201)

    const taskId = created.body.task.id
    await agent.delete(`/api/tasks/${taskId}`).expect(204)
    await agent.get(`/api/tasks/${taskId}`).expect(404)
  })

  test('enforces ownership isolation so User B cannot update or delete User A task', async () => {
    const { agent: agentA } = await createAuthenticatedAgent(userA)
    const { agent: agentB } = await createAuthenticatedAgent(userB)

    const created = await agentA
      .post('/api/tasks')
      .send({ title: 'Alice private task', priority: 'High' })
      .expect(201)

    const taskId = created.body.task.id

    await agentB
      .patch(`/api/tasks/${taskId}`)
      .send({ status: 'Done', title: 'Hijacked' })
      .expect(403)

    await agentB
      .delete(`/api/tasks/${taskId}`)
      .expect(403)

    const fetchRes = await agentA.get(`/api/tasks/${taskId}`).expect(200)
    expect(fetchRes.body.task.title).toBe('Alice private task')
    expect(fetchRes.body.task.status).toBe('To Do')
  })
})
