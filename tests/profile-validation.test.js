import test from 'node:test'
import assert from 'node:assert/strict'
import { validEditingProfile } from '../public/batch.js'

test('editing profiles reject malformed mask strokes', () => {
    const profile = { name: 'broken', edit: { amount: 50, masks: [{ kind: 'brush', exposure: 0, opacity: 100, strokes: [null] }] } }
    assert.equal(validEditingProfile(profile), false)
})

test('editing profiles reject out-of-range mask points', () => {
    const mask = { kind: 'brush', exposure: 0, opacity: 100, strokes: [{ points: [{ x: 1.1, y: 0.5 }] }] }
    assert.equal(validEditingProfile({ name: 'bad point', edit: { amount: 50, masks: [mask] } }), false)
})

test('editing profiles accept valid mask points', () => {
    const mask = { kind: 'brush', exposure: 0, opacity: 100, strokes: [{ points: [{ x: 0, y: 1 }, { x: 0.7, y: 0.3 }] }] }
    assert.equal(validEditingProfile({ name: 'valid', edit: { amount: 50, masks: [mask] } }), true)
})

test('editing profiles validate legacy strokes and mask metadata', () => {
    const mask = { kind: 'brush', exposure: 0, opacity: 100, coordinateSpace: 'source', diameter: 10, feather: 25, strokes: [[{ x: .2, y: .3 }]] }
    const profile = { name: 'legacy', edit: { amount: 50, masks: [mask] } }
    assert.equal(validEditingProfile(profile), true)
    for (const bad of [{ strokes: [[{ x: -.1, y: .3 }]] }, { strokes: [{ points: 'bad' }] }, { coordinateSpace: 'view' }, { diameter: 101 }, { feather: -1 }]) {
        assert.equal(validEditingProfile({ ...profile, edit: { ...profile.edit, masks: [{ ...mask, ...bad }] } }), false)
    }
})
test('editing profiles reject a null points array', () => {
    const mask = { kind: 'brush', exposure: 0, opacity: 100, strokes: [{ points: null }] }
    assert.equal(validEditingProfile({ name: 'bad', edit: { amount: 50, masks: [mask] } }), false)
})