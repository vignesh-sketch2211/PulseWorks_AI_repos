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

describe('Auth routes (/api/users)', () => {
  const validUser = {
    name: 'Alice Johnson',
    email: 'alice@example.com',
    password: 'StrongPassword123',
  }

  test('POST /api/users/register registers a new user, sets cookie, and returns 201', async () => {
    const res = await request(app)
      .post('/api/users/register')
      .send(validUser)
      .expect(201)

    expect(res.body.user).toMatchObject({
      name: validUser.name,
      email: validUser.email,
      role: 'Member',
      isActive: true,
    })
    expect(res.body.user.id).toBeDefined()
    expect(res.body.user.passwordHash).toBeUndefined()

    const cookies = res.headers['set-cookie']
    expect(cookies).toBeDefined()
    expect(cookies.some((cookie) => cookie.startsWith('access_token='))).toBe(true)
  })

  test('POST /api/users/register rejects duplicate email (409) and invalid inputs (400)', async () => {
    await request(app).post('/api/users/register').send(validUser).expect(201)

    const dupRes = await request(app)
      .post('/api/users/register')
      .send(validUser)
      .expect(409)
    expect(dupRes.body.error).toMatch(/already exists/i)

    const invalidRes = await request(app)
      .post('/api/users/register')
      .send({ name: '', email: 'not-an-email', password: 'short' })
      .expect(400)
    expect(invalidRes.body.error).toBe('Validation failed')
    expect(Array.isArray(invalidRes.body.details)).toBe(true)
  })

  test('POST /api/users/login authenticates valid credentials and rejects wrong password (401)', async () => {
    await request(app).post('/api/users/register').send(validUser).expect(201)

    const loginRes = await request(app)
      .post('/api/users/login')
      .send({ email: validUser.email, password: validUser.password })
      .expect(200)

    expect(loginRes.body.user.email).toBe(validUser.email)
    expect(loginRes.headers['set-cookie']?.some((c) => c.startsWith('access_token='))).toBe(true)

    const badPasswordRes = await request(app)
      .post('/api/users/login')
      .send({ email: validUser.email, password: 'WrongPassword!' })
      .expect(401)
    expect(badPasswordRes.body.error).toBe('Invalid email or password')
  })

  test('GET /api/users/me returns current user with valid cookie and rejects unauthenticated requests', async () => {
    await request(app).get('/api/users/me').expect(401)

    const agent = request.agent(app)
    await agent.post('/api/users/register').send(validUser).expect(201)

    const meRes = await agent.get('/api/users/me').expect(200)
    expect(meRes.body.user).toMatchObject({
      name: validUser.name,
      email: validUser.email,
      role: 'Member',
    })
  })

  test('POST /api/users/logout clears the session cookie', async () => {
    const agent = request.agent(app)
    await agent.post('/api/users/register').send(validUser).expect(201)
    await agent.get('/api/users/me').expect(200)

    const logoutRes = await agent.post('/api/users/logout').expect(204)
    const clearedCookie = logoutRes.headers['set-cookie']?.find((c) => c.startsWith('access_token='))
    expect(clearedCookie).toBeDefined()
    expect(clearedCookie).toMatch(/access_token=;/i)

    await agent.get('/api/users/me').expect(401)
  })
})
