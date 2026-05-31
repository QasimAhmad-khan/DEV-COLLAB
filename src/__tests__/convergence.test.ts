/**
 * Yjs CRDT convergence tests — pure in-memory, no server needed.
 * Covers: TC-COLLAB-01/02, EC-COLLAB-01/02/03/04/07
 */
import * as Y from 'yjs'

function syncDocs(a: Y.Doc, b: Y.Doc) {
  const stateA = Y.encodeStateVector(a)
  const stateB = Y.encodeStateVector(b)
  Y.applyUpdate(a, Y.encodeStateAsUpdate(b, stateA))
  Y.applyUpdate(b, Y.encodeStateAsUpdate(a, stateB))
}

function getText(doc: Y.Doc) {
  return doc.getText('content').toString()
}

describe('Yjs CRDT — convergence invariant', () => {
  test('TC-COLLAB-01: non-overlapping concurrent inserts converge', () => {
    const doc1 = new Y.Doc()
    const doc2 = new Y.Doc()
    syncDocs(doc1, doc2)

    doc1.getText('content').insert(0, 'AAAA')
    doc2.getText('content').insert(0, 'BBBB')

    syncDocs(doc1, doc2)

    expect(getText(doc1)).toBe(getText(doc2))
    expect(getText(doc1)).toContain('AAAA')
    expect(getText(doc1)).toContain('BBBB')
  })

  test('TC-COLLAB-02: concurrent insert at same position — deterministic tie-break, no char loss', () => {
    const doc1 = new Y.Doc()
    const doc2 = new Y.Doc()
    doc1.getText('content').insert(0, 'base')
    syncDocs(doc1, doc2)

    // Both insert at index 2 simultaneously (no prior sync)
    doc1.getText('content').insert(2, 'XX')
    doc2.getText('content').insert(2, 'YY')

    syncDocs(doc1, doc2)

    const result1 = getText(doc1)
    const result2 = getText(doc2)
    expect(result1).toBe(result2)
    expect(result1).toContain('XX')
    expect(result1).toContain('YY')
    // Total length: 4 (base) + 2 (XX) + 2 (YY) = 8
    expect(result1).toHaveLength(8)
  })

  test('EC-COLLAB-01: concurrent insert into range being deleted — convergent, no exception', () => {
    const doc1 = new Y.Doc()
    const doc2 = new Y.Doc()
    doc1.getText('content').insert(0, 'Hello World')
    syncDocs(doc1, doc2)

    // doc1 deletes "World", doc2 inserts inside that range
    doc1.getText('content').delete(6, 5)   // delete "World"
    doc2.getText('content').insert(7, 'XYZ') // insert into the range being deleted

    syncDocs(doc1, doc2)

    const result1 = getText(doc1)
    const result2 = getText(doc2)
    // Must converge; exact content depends on CRDT rules (XYZ may survive or not)
    expect(result1).toBe(result2)
    expect(result1).not.toBeNull()
  })

  test('EC-COLLAB-02: rapid-fire 3-user typing storm — all content present, all converge', () => {
    const docs = [new Y.Doc(), new Y.Doc(), new Y.Doc()]

    syncDocs(docs[0], docs[1])
    syncDocs(docs[1], docs[2])
    syncDocs(docs[0], docs[2])

    // Each user appends unique bracketed tokens — brackets prevent CRDT interleaving from
    // splitting a token across characters (e.g. "[A-7]" can't become "[A" + other + "7]")
    for (let i = 0; i < 20; i++) {
      const t0 = docs[0].getText('content')
      const t1 = docs[1].getText('content')
      const t2 = docs[2].getText('content')
      t0.insert(t0.length, `[A-${i}]`)
      t1.insert(0, `[B-${i}]`)  // prepend — distinct from A appends
      t2.insert(t2.length, `[C-${i}]`)
    }

    // Full convergence round
    syncDocs(docs[0], docs[1])
    syncDocs(docs[1], docs[2])
    syncDocs(docs[0], docs[2])

    const results = docs.map(getText)
    // All three docs must be identical
    expect(results[0]).toBe(results[1])
    expect(results[1]).toBe(results[2])
    // Every token from every user must be present — zero edit loss
    for (let i = 0; i < 20; i++) {
      expect(results[0]).toContain(`[A-${i}]`)
      expect(results[0]).toContain(`[B-${i}]`)
      expect(results[0]).toContain(`[C-${i}]`)
    }
  })

  test('EC-COLLAB-03: out-of-order update delivery — still converges', () => {
    const doc1 = new Y.Doc()
    const doc2 = new Y.Doc()

    doc1.getText('content').insert(0, 'first')
    const update1 = Y.encodeStateAsUpdate(doc1)

    doc1.getText('content').insert(5, 'second')
    const update2 = Y.encodeStateAsUpdate(doc1, Y.encodeStateVector(new Y.Doc()))

    // Apply in reverse order
    Y.applyUpdate(doc2, update2)
    Y.applyUpdate(doc2, update1)

    expect(getText(doc2)).toBe(getText(doc1))
  })

  test('EC-COLLAB-04: duplicate update delivery is idempotent', () => {
    const doc1 = new Y.Doc()
    const doc2 = new Y.Doc()

    doc1.getText('content').insert(0, 'hello')
    const update = Y.encodeStateAsUpdate(doc1)

    // Apply same update twice
    Y.applyUpdate(doc2, update)
    Y.applyUpdate(doc2, update)

    expect(getText(doc2)).toBe('hello')
  })

  test('EC-COLLAB-05: late joiner receives full state', () => {
    const doc1 = new Y.Doc()
    const doc2 = new Y.Doc()

    // doc1 has edits before doc2 ever connects
    doc1.getText('content').insert(0, 'existing content')

    // Late join: doc2 gets everything
    Y.applyUpdate(doc2, Y.encodeStateAsUpdate(doc1))

    expect(getText(doc2)).toBe('existing content')
  })

  test('EC-COLLAB-07: unicode / emoji / CJK concurrent edits — no corruption', () => {
    const doc1 = new Y.Doc()
    const doc2 = new Y.Doc()
    doc1.getText('content').insert(0, 'base')
    syncDocs(doc1, doc2)

    doc1.getText('content').insert(2, '🔥')   // emoji
    doc2.getText('content').insert(2, '中文')  // CJK

    syncDocs(doc1, doc2)

    const result = getText(doc1)
    expect(result).toBe(getText(doc2))
    expect(result).toContain('🔥')
    expect(result).toContain('中文')
  })

  test('server snapshot round-trip: encode → apply reproduces identical doc', () => {
    const doc1 = new Y.Doc()
    doc1.getText('content').insert(0, 'snapshot test content')

    const snapshot = Y.encodeStateAsUpdate(doc1)

    const doc2 = new Y.Doc()
    Y.applyUpdate(doc2, snapshot)

    expect(getText(doc2)).toBe(getText(doc1))
  })
})
