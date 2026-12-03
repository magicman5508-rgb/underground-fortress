import test from 'node:test'
import assert from 'node:assert/strict'
import {apartmentArtKey,apartmentArtUrl,apartmentWidths} from '../src/apartment-art.ts'

test('apartment artwork has unique cached foundation, middle and rooftop variants for all sizes',()=>{
  const keys=new Set<string>(),urls=new Set<string>()
  for(const width of apartmentWidths)for(const atGround of [true,false])for(const rooftop of [true,false]){
    const key=apartmentArtKey(width,atGround,rooftop)
    const url=apartmentArtUrl(width,atGround,rooftop)
    keys.add(key);urls.add(url)
    assert.equal(apartmentArtUrl(width,atGround,rooftop),url)
    assert.match(decodeURIComponent(url),/<svg .*viewBox="/)
  }
  assert.equal(keys.size,12)
  assert.equal(urls.size,12)
})
