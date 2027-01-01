import test from 'node:test'
import assert from 'node:assert/strict'
import { applyMasks } from '../public/masks.js'

test('erase removes a painted adjustment without affecting another painted spot', () => {
    const pixels = new Uint8ClampedArray(20 * 20 * 4).fill(100)
    const brush = { kind: 'brush', visible: true, exposure: 100, opacity: 100, diameter: 10, feather: 0, strokes: [{ points: [{ x: 0.25, y: 0.5 }, { x: 0.75, y: 0.5 }] }] }
    const erase = { ...brush, kind: 'erase', strokes: [{ points: [{ x: 0.25, y: 0.5 }] }] }
    const out = applyMasks(pixels, 20, 20, [brush, erase])
    assert.equal(out[(10 * 20 + 5) * 4], 100)
    assert.ok(out[(10 * 20 + 15) * 4] > 100)
})