import test from 'node:test'
import assert from 'node:assert/strict'
import { EditHistory } from '../public/history.js'

const original = { look: null, amount: 100 }
const roma = { look: 'Roma', amount: 40 }
const apricot = { look: 'Apricot', amount: 40 }

test('stores only independent, serializable edit values', () => {
  const source = { ...roma, bitmap: new Uint8Array(128) }
  const history = new EditHistory(source)
  source.amount = 0
  assert.deepEqual(history.current, roma)
  assert.deepEqual(JSON.parse(JSON.stringify(history.current)), roma)
  assert.throws(() => { history.current.amount = 12 }, TypeError)
})

test('undo and redo stop at the boundaries, including a reset', () => {
  const history = new EditHistory(original)
  assert.equal(history.canUndo, false)
  assert.equal(history.canRedo, false)
  history.undo()
  history.record(roma)
  history.record(apricot)
  history.record(original)
  for (const expected of [apricot, roma, original, original]) {
    history.undo()
    assert.deepEqual(history.current, expected)
  }
  assert.equal(history.canUndo, false)
  for (const expected of [roma, apricot, original, original]) {
    history.redo()
    assert.deepEqual(history.current, expected)
  }
  assert.equal(history.canRedo, false)
})

test('an identical edit keeps redo, a real change starts a new branch', () => {
  const history = new EditHistory(roma)
  history.record(apricot)
  history.undo()
  history.record({ ...roma })
  assert.equal(history.canRedo, true)
  assert.equal(history.canUndo, false)
  history.record({ ...roma, amount: 0 })
  assert.equal(history.canRedo, false)
  history.redo()
  assert.equal(history.current.amount, 0)
  history.undo()
  assert.deepEqual(history.current, roma)
})

test('the most recent 80 transitions survive the same limit as the iPhone editor', () => {
  const history = new EditHistory({ ...roma, amount: 0 })
  for (let amount=1; amount<=100; amount++) history.record({ ...roma, amount })
  for (let i=0; i<80; i++) {
    assert.equal(history.canUndo,true)
    history.undo()
  }
  assert.equal(history.canUndo,false)
  assert.equal(history.current.amount,20)
  for (let i=0; i<80; i++) history.redo()
  assert.equal(history.current.amount,100)
  assert.equal(history.canRedo,false)
})
