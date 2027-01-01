import test from 'node:test'
import assert from 'node:assert/strict'
import { grade } from '../public/grade.js'
import looks from '../public/looks.json' with {type:'json'}

const photo = new Uint8ClampedArray([232,72,100,255, 9,96,204,128, 240,249,230,0])
test('54 unique current recipes and preferred order', () => {
  assert.equal(looks.length, 54)
  assert.equal(new Set(looks.map(x => x.name)).size,54)
  assert.deepEqual(looks.slice(0,3).map(x => x.name), ['Riviera','Roma','Apricot'])
})
test('zero amount and reset are pixel identities', () => {
  assert.deepEqual(grade(photo,null,100),photo)
  for (const recipe of looks) assert.deepEqual(grade(photo,recipe,0),photo)
})
test('every look changes color while preserving alpha and input', () => {
  const snapshot = photo.slice()
  const outputs = new Set()
  for (const look of looks) {
    const result = grade(photo,look,100)
    assert.notDeepEqual(result,photo)
    for (const p of [3,7,11]) assert.equal(result[p],photo[p])
    outputs.add(result.toString())
  }
  assert.equal(outputs.size,54)
  assert.deepEqual(photo,snapshot)
})
test('Ink is neutral gray at 100% and preserves some color at 50%', () => {
  const ink = looks.find(recipe => recipe.name === 'Ink')
  const mono = grade(photo,ink,100)
  // Ink print value is (luma - 0.45) * 1.42 + 0.45 - 0.019 = 100.373392 / 255.
  assert.deepEqual([...mono.slice(0,3)],[100,100,100])
  const blend = grade(photo,ink,50)
  assert.ok(blend[0] > mono[0] && blend[0] < photo[0])
})
test('amount is bounded and rejects invalid input', () => {
  assert.deepEqual(grade(photo,looks[0],-5),photo)
  assert.deepEqual(grade(photo,looks[1],120),grade(photo,looks[1],100))
  assert.throws(() => grade(photo,looks[1],NaN), TypeError)
})

