import test from 'node:test'
import assert from 'node:assert/strict'
import {backupKey,readBackup,readGame,saveKey,writeRound} from '../src/save.ts'
import {createWorld} from '../src/world.ts'
import {legacyKey} from '../src/expedition.ts'

test('active saves and round backups have separate storage and do not modify the legacy roster',()=>{
  const entries=new Map([[legacyKey,'historic worker']])
  const storage={
    getItem:(key:string)=>entries.get(key)??null,
    setItem:(key:string,value:string)=>{entries.set(key,value)},
  }
  const original=createWorld(()=>.23)
  original.coins=272
  writeRound(storage,original)
  writeRound(storage,original,backupKey)
  const next=createWorld(()=>.67)
  writeRound(storage,next)
  assert.deepEqual(readGame(storage).world,next)
  assert.deepEqual(readBackup(storage),original)
  const before=entries.get(backupKey)
  writeRound(storage,readBackup(storage)!)
  assert.deepEqual(readGame(storage).world,original)
  assert.equal(entries.get(saveKey),JSON.stringify(original))
  assert.equal(entries.get(backupKey),before)
  assert.equal(entries.get(legacyKey),'historic worker')
})
