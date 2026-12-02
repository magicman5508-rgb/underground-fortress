import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'vite'
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {runInNewContext} from 'node:vm'

const current={version:'0.5.0',commit:'1'.repeat(40)}
const latest={version:current.version,commit:'2'.repeat(40)}
const code=readFileSync(new URL('../src/update.js',import.meta.url),'utf8')

test('production build stamps the Actions SHA in the HTML and manifest and keeps hashed assets',async()=>{
  const output=mkdtempSync(join(tmpdir(),'fortress-release-'))
  const original=process.env.GITHUB_SHA
  try{
    process.env.GITHUB_SHA=latest.commit
    await build({build:{outDir:output,emptyOutDir:true},logLevel:'silent'})
    const html=readFileSync(join(output,'index.html'),'utf8')
    const version=JSON.parse(readFileSync('package.json','utf8')).version
    assert.deepEqual(JSON.parse(readFileSync(join(output,'version.json'),'utf8')),{version,commit:latest.commit})
    assert.ok(html.includes('name="fortress-version" content="'+version+'"'))
    assert.ok(html.includes('name="fortress-commit" content="'+latest.commit+'"'))
    assert.match(html,/const running =/)
    for(const ext of ['js','css']){
      const asset=readdirSync(join(output,'assets')).find(file=>new RegExp('^index-[\\w-]+\\.'+ext+'$').test(file))
      assert.ok(asset)
      assert.ok(html.includes('./assets/'+asset))
    }
  }finally{
    if(original===undefined)delete process.env.GITHUB_SHA
    else process.env.GITHUB_SHA=original
    rmSync(output,{recursive:true,force:true})
  }
})

function client({release=latest,served=latest,canSave=true}={}){
  const requests:{url:URL;cache:string}[]=[]
  const navigations:string[]=[]
  let saveAttempts=0
  const label={textContent:'',title:''}
  const status={textContent:''}
  const info=(data:typeof current,selector:string)=>({
    content: selector.includes('-version')?data.version:selector.includes('-commit')?data.commit:'enabled',
  })
  let press:()=>Promise<void>=async()=>{}
  const button={disabled:false,addEventListener:(_:string,callback:()=>Promise<void>)=>{press=callback}}
  const notice={hidden:true,querySelector:(selector:string)=>selector==='button'?button:status}
  runInNewContext(code,{
    URL,Event,
    location:{href:'https://example.org/underground-fortress/',replace:(url:string)=>navigations.push(url)},
    document:{
      querySelector:(selector:string)=>info(current,selector),
      querySelectorAll:()=>[notice],
      getElementById:()=>label,
      addEventListener:()=>{},
    },
    window:{addEventListener:()=>{},dispatchEvent:()=>{saveAttempts++;return canSave}},
    DOMParser:class {parseFromString(){return {querySelector:(selector:string)=>info(served,selector)}}},
    fetch:async(url:URL,options:{cache:string})=>{
      requests.push({url,cache:options.cache})
      return {ok:true,json:async()=>release,text:async()=>''}
    },
  })
  return {notice,label,status,requests,navigations,press:()=>press(),saveAttempts:()=>saveAttempts}
}
const flush=()=>new Promise<void>(resolve=>setImmediate(resolve))

test('a new commit is detected even when the package version is unchanged',async()=>{
  const game=client()
  await flush()
  assert.equal(game.label.textContent,'v0.5.0 · 1111111')
  assert.equal(game.notice.hidden,false)
  await game.press()
  assert.equal(game.saveAttempts(),1)
  assert.equal(game.requests.length,3)
  assert.ok(game.requests.every(({url,cache})=>cache==='no-store'&&url.searchParams.has('_fresh')))
  assert.notEqual(game.requests[0].url.href,game.requests[1].url.href)
  assert.equal(game.requests[0].url.pathname,'/underground-fortress/version.json')
  const next=new URL(game.navigations[0])
  assert.equal(next.origin,'https://example.org')
  assert.equal(next.pathname,'/underground-fortress/index.html')
  assert.equal(next.searchParams.get('build'),latest.commit)
})

test('unchanged, stale HTML, and failed saves avoid a reload',async()=>{
  const same=client({release:current})
  const stale=client({served:current})
  const unsaved=client({canSave:false})
  const missing=client({release:{version:'',commit:''}})
  await flush()
  assert.equal(same.notice.hidden,true)
  assert.equal(missing.notice.hidden,true)
  await stale.press()
  assert.equal(stale.saveAttempts(),0)
  assert.equal(stale.navigations.length,0)
  assert.match(stale.status.textContent,/최신 파일/)
  await unsaved.press()
  assert.equal(unsaved.saveAttempts(),1)
  assert.equal(unsaved.navigations.length,0)
  assert.match(unsaved.status.textContent,/저장할 수 없어/)
})
