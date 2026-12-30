const test=require('node:test')
const assert=require('node:assert/strict')
const {bounded,collect}=require('../cli/collect')
const {synthetic}=require('./synthetic')
const {viewer,handoff}=require('../cli/viewer')
const {calendar,parseUsage}=require('../public/usage')

test('help and mistyped offline flags stop before collection or browser launch',()=>{
  const run=flag=>require('node:child_process').spawnSync(process.execPath,[require.resolve('../cli/index'),flag],{
    env:{HOME:synthetic([])},encoding:'utf8',timeout:3000
  })
  const help=run('--help')
  assert.equal(help.status,0)
  assert.match(help.stdout,/--offline/)
  const typo=run('--offine')
  assert.equal(typo.status,1)
  assert.match(typo.stderr,/Unknown option/)
})

test('fatal decoding and bounded stream',async()=>{
  for(const input of [Buffer.of(34,255,34),Buffer.from('{'),Buffer.alloc(0),Buffer.alloc(16777217)]){
    await assert.rejects(bounded([input],16777216))
  }
  const bytes=Buffer.from('"✓"')
  assert.equal(await bounded([bytes.subarray(0,2),bytes.subarray(2)],5),'✓')
})

test('real isolated collector, mixed and empty homes',async()=>{
  const read=agents=>collect({HOME:synthetic(agents),TZ:'UTC'})
  const result=await read()
  assert.deepEqual(result,{days:[['2026-03-01',{providers:[135,120,0],reads:[5,30,0]}],
    ['2026-03-02',{providers:[135,0,0],reads:[5,0,0]}]]})
  const mixed=await read(['claude','codex','gemini'])
  assert.deepEqual(calendar(new Map(mixed.days),2026,false).totals,[260,90,110])
  assert.deepEqual((await read(['gemini'])).days[0][1],{providers:[0,0,120],reads:[0,0,10]})
  const empty=synthetic([])
  await assert.rejects(collect({HOME:synthetic(),CLAUDE_CONFIG_DIR:empty,CODEX_HOME:empty}),/Collection failed/)
  await assert.rejects(read([]),/No local records/)
})

test('zero leap year, 54 columns, ties, max safe and overflow',()=>{
  const days=new Map()
  const stats=calendar(days,2012,true)
  assert.equal(Math.ceil((stats.values.length+6)/7),54)
  assert.equal(stats.peak,0)
  for(const date of ['2012-01-03','2012-01-01'])days.set(date,{providers:[5,0,0],reads:[0,0,0]})
  assert.equal(calendar(days,2012,true).values.find(v=>v.count===5).date,'2012-01-01')
  const n=Number.MAX_SAFE_INTEGER
  const row={agents:[{agent:"claude",totalTokens:n,cacheReadTokens:0}],inputTokens:n,outputTokens:0,cacheReadTokens:0,cacheCreationTokens:0,totalTokens:n,period:'2000-02-29'}
  const report={daily:[row],totals:{totalTokens:n}}
  assert.equal(parseUsage(report).size,1)
  assert.throws(()=>parseUsage({...report,daily:[row,{...row,period:'2000-03-01'}],totals:{totalTokens:n+n}}))
  for(const period of ['1999-12-31','2001-02-29','2000-2-29','2100-01-01'])assert.throws(()=>parseUsage({...report,daily:[{...row,period}]}))
})

test('hosted import accepts only the trusted origin and one authorized redemption',async t=>{
  const report=await collect({HOME:synthetic(),TZ:'UTC'})
  const site='https://tokengrid.social'
  const transfer=await handoff(report)
  t.after(transfer.close)
  const url=new URL(transfer.url)
  assert.equal(url.origin+url.pathname,site+'/import')
  assert.equal(url.search,'')
  assert.match(url.hash,/^#\d{4,5}\.[\w-]{43}$/)
  const [port,key]=url.hash.slice(1).split('.')
  const address='http://127.0.0.1:'+port+'/tokengrid/v1'
  const request=(origin,token=key,method='POST')=>fetch(address,{method,headers:{origin,authorization:'Bearer '+token}})
  for(const origin of ['null',site+'.evil.test','https://www.tokengrid.social']){
    const r=await request(origin)
    assert.equal(r.status,403)
    assert(!r.headers.has('access-control-allow-origin'))
  }
  assert.equal((await request(site,'wrong')).status,403)
  assert.equal((await request(site,key,'GET')).status,403)
  const pre=await fetch(address,{method:'OPTIONS',headers:{origin:site,'access-control-request-method':'POST'}})
  assert.equal(pre.status,204)
  assert.equal(pre.headers.get('access-control-allow-origin'),site)
  assert(!pre.headers.has('access-control-allow-credentials'))
  const results=await Promise.all([request(site).catch(()=>null),request(site).catch(()=>null)])
  assert.equal(results.filter(r=>r?.ok).length,1)
  const winner=results.find(r=>r?.ok)
  assert.equal(winner.headers.get('cache-control'),'no-store')
  assert.deepEqual(await winner.json(),report)
  await assert.rejects(request(site))
})

test('hosted handoff closes without a connection at expiry',async()=>{
  const transfer=await handoff({days:[]},'https://tokengrid.social',20)
  const port=new URL(transfer.url).hash.slice(1).split('.')[0]
  await new Promise(resolve=>setTimeout(resolve,80))
  await assert.rejects(fetch('http://127.0.0.1:'+port+'/tokengrid/v1'))
})

test('one-use bootstrap, host and origin enforcement, expiration',async t=>{
  const report=await collect({HOME:synthetic(),TZ:'UTC'})
  const {url,close}=await viewer(report,'',1000)
  t.after(close)
  const {origin,hash}=new URL(url)
  const post=(path,body,from=origin,token='')=>fetch(origin+'/local/'+path,{method:'POST',
    headers:{origin:from,'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify(body)})
  const body={bootstrap:hash.slice(1)}
  assert.equal((await post('exchange',body,'https://foreign.test')).status,403)
  const badHost=await new Promise(resolve=>require('node:http').get(origin+'/private',{headers:{host:'foreign.test'}},res=>resolve(res.statusCode)))
  assert.equal(badHost,403)
  assert.equal((await fetch(origin+'/local/report')).status,403)
  const {token}=await (await post('exchange',body)).json()
  assert.equal((await post('exchange',body)).status,403)
  const res=await fetch(origin+'/local/report',{headers:{authorization:'Bearer '+token}})
  assert.equal(res.headers.get('cache-control'),'no-store')
  assert.equal(res.headers.has('access-control-allow-origin'),false)
  assert.deepEqual(await res.json(),{...report,offline:true})
  assert.equal((await post('start',{},origin,token)).status,400)
  await new Promise(resolve=>setTimeout(resolve,1100))
  await assert.rejects(fetch(origin+'/private'))
})
