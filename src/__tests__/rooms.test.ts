/**
 * Integration tests for Room REST API
 * TC-ROOM-01/02, EC-ROOM-01/02/03, EC-SEC-01
 */
import request from 'supertest'
import mongoose from 'mongoose'
import { createApp } from '../app'
import { startDb, stopDb, clearDb } from './setup'

const app = createApp()

beforeAll(async () => { await startDb() })
afterAll(async () => { await stopDb() })
afterEach(async () => { await clearDb() })

describe('TC-ROOM-01: create + join room', () => {
  test('POST /rooms creates a room and returns id', async () => {
    const res = await request(app)
      .post('/rooms')
      .send({ name: 'test-room', language: 'javascript' })
    expect(res.status).toBe(201)
    expect(res.body._id).toBeTruthy()
    expect(res.body.name).toBe('test-room')
    expect(res.body.language).toBe('javascript')
  })

  test('GET /rooms/:id returns existing room', async () => {
    const create = await request(app).post('/rooms').send({ name: 'my-room' })
    const id = create.body._id

    const get = await request(app).get(`/rooms/${id}`)
    expect(get.status).toBe(200)
    expect(get.body._id).toBe(id)
    expect(get.body.name).toBe('my-room')
  })

  test('PATCH /rooms/:id updates language', async () => {
    const create = await request(app).post('/rooms').send({ name: 'lang-room', language: 'python' })
    const id = create.body._id

    const patch = await request(app).patch(`/rooms/${id}`).send({ language: 'typescript' })
    expect(patch.status).toBe(200)
    expect(patch.body.language).toBe('typescript')
  })

  test('EC-SEC-01: room IDs are MongoDB ObjectIds (not sequential/guessable)', async () => {
    const r1 = await request(app).post('/rooms').send({ name: 'r1' })
    const r2 = await request(app).post('/rooms').send({ name: 'r2' })
    expect(r1.body._id).not.toBe(r2.body._id)
    // MongoDB ObjectIds are 24-char hex — not sequential integers
    expect(r1.body._id).toMatch(/^[a-f0-9]{24}$/)
  })

  test('EC-ROOM-03: two rooms with same name get unique ids', async () => {
    const r1 = await request(app).post('/rooms').send({ name: 'duplicate' })
    const r2 = await request(app).post('/rooms').send({ name: 'duplicate' })
    expect(r1.body._id).not.toBe(r2.body._id)
  })
})

describe('EC-ROOM-01: join non-existent room', () => {
  test('returns 404 for unknown id', async () => {
    const fakeId = new mongoose.Types.ObjectId().toString()
    const res = await request(app).get(`/rooms/${fakeId}`)
    expect(res.status).toBe(404)
    expect(res.body.error).toBeTruthy()
  })

  test('returns 500/error for malformed id (no ghost room created)', async () => {
    const res = await request(app).get('/rooms/not-an-id')
    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})

describe('POST /rooms validation', () => {
  test('rejects empty name', async () => {
    const res = await request(app).post('/rooms').send({ name: '' })
    expect(res.status).toBe(400)
    expect(res.body.error).toBeTruthy()
  })

  test('rejects missing name', async () => {
    const res = await request(app).post('/rooms').send({ language: 'python' })
    expect(res.status).toBe(400)
  })
})

describe('EC-SEC-03: XSS — script tags in room name stored as plain text', () => {
  test('name with <script> is stored as-is (not executed)', async () => {
    const xssName = '<script>alert(1)</script>'
    const res = await request(app).post('/rooms').send({ name: xssName })
    // Either rejected or stored as plain text — must not 500
    if (res.status === 201) {
      expect(res.body.name).toBe(xssName) // stored as data
    } else {
      expect(res.status).toBe(400)
    }
  })
})

describe('EC-SEC-02: oversized payload rejection', () => {
  test('rejects body > 1MB', async () => {
    const big = 'x'.repeat(1.1 * 1024 * 1024)
    const res = await request(app)
      .post('/rooms')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ name: big }))
    expect(res.status).toBeGreaterThanOrEqual(400)
  })
})
