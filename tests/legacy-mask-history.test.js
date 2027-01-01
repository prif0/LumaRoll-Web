import test from 'node:test'
import assert from 'node:assert/strict'
import { EditHistory } from '../public/history.js'

test('history retains legacy array strokes across undo and redo', () => {
    const points = [{ x: .25, y: .3 }, { x: .35, y: .3 }]
    const edit = { amount: 50, masks: [{ kind: 'brush', strokes: [points] }] }
    const history = new EditHistory(edit)
    assert.deepEqual(history.current.masks[0].strokes[0], points)
    history.record({ ...edit, crop: { turns: 1 } })
    history.undo()
    assert.deepEqual(history.current.masks[0].strokes[0], points)
    history.redo()
    assert.deepEqual(history.current.masks[0].strokes[0], points)
})