import { cp, mkdir, rm } from 'node:fs/promises'

await rm('release', {recursive:true, force:true})
await mkdir('release/public', {recursive:true})
await cp('index.html', 'release/index.html')
await cp('public', 'release/public', {recursive:true})
console.log('Static release prepared in release/')
