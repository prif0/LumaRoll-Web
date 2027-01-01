import test from 'node:test'
import assert from 'node:assert/strict'
import { PhotoZip } from '../public/zip.js'

test('ZIP rejects files that would exceed the 256 MiB archive cap', async () => {
  const zip = new PhotoZip()
  await assert.rejects(
    zip.add('large.png', {size:256 * 1024 * 1024 + 1}, new AbortController().signal),
    /256 MB/
  )
})
