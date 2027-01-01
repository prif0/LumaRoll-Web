const encoder = new TextEncoder()
const crcTable = Uint32Array.from({length: 256}, (_, index) => {
  for (let bit = 0; bit < 8; bit++) index = (index >>> 1) ^ (index & 1 ? 0xedb88320 : 0)
  return index >>> 0
})

function header(length, signature) {
  const bytes = new DataView(new ArrayBuffer(length))
  bytes.setUint32(0, signature, true)
  return bytes
}

export class PhotoZip {
  #files = []
  #names = new Set()
  #size = 0

  async add(filename, png, signal) {
    const stem = filename.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} ._-]/gu, '_').slice(0, 120).trim() || 'Photo'
    let name = stem + '-LumaRoll.png'
    for (let index = 2; this.#names.has(name.toLowerCase()); index++) {
      name = stem + '-LumaRoll-' + index + '.png'
    }
    const encoded = encoder.encode(name)
    if (this.#size + png.size > 256 * 1024 * 1024) {
      throw new RangeError('ZIP exceeds 256 MB. Export fewer photos at a time.')
    }

    let crc = 0xffffffff
    for (let start = 0; start < png.size; start += 1024 * 1024) {
      signal.throwIfAborted()
      const bytes = new Uint8Array(await png.slice(start, start + 1024 * 1024).arrayBuffer())
      for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 255]
      await new Promise(resolve => setTimeout(resolve, 0))
    }
    signal.throwIfAborted()
    crc = (crc ^ 0xffffffff) >>> 0
    const local = header(30, 0x04034b50)
    local.setUint16(4, 20, true)
    local.setUint16(6, 0x800, true)
    local.setUint16(12, 33, true)
    local.setUint32(14, crc, true)
    local.setUint32(18, png.size, true)
    local.setUint32(22, png.size, true)
    local.setUint16(26, encoded.length, true)

    const central = header(46, 0x02014b50)
    central.setUint16(4, 20, true)
    new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4, 26))
    central.setUint32(42, this.#size, true)
    this.#files.push({local, central, encoded, png})
    this.#names.add(name.toLowerCase())
    this.#size += 30 + encoded.length + png.size
  }

  finish() {
    const photos = this.#files.flatMap(({local, encoded, png}) => [local, encoded, png])
    const directory = this.#files.flatMap(({central, encoded}) => [central, encoded])
    const end = header(22, 0x06054b50)
    end.setUint16(8, this.#files.length, true)
    end.setUint16(10, this.#files.length, true)
    end.setUint32(12, directory.reduce((size, item) => size + item.byteLength, 0), true)
    end.setUint32(16, this.#size, true)
    return new Blob([...photos, ...directory, end], {type: 'application/zip'})
  }
}
