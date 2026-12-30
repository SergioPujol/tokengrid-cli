const http=require('node:http')
const {randomBytes,randomUUID}=require('node:crypto')
const {readFileSync}=require('node:fs')
const {calendar}=require('../public/usage')
const {bounded}=require('./collect')
const secret=()=>randomBytes(32).toString('base64url')
const assets={'/private':'index.html','/usage.js':'usage.js','/card.js':'card.js','/app.js':'app.js','/style.css':'style.css'}

// Only the trusted HTTPS page can redeem this fragment. No report or key in HTTP URLs.
async function handoff(report,origin=require('./origin'),lifetime=120000){
  if(!origin.startsWith('https://')||new URL(origin).origin!==origin)throw Error('Missing trusted website')
  let key=secret(),host
  const server=http.createServer((req,res)=>{
    res.setHeader('Cache-Control','no-store')
    const deny=()=>{res.writeHead(403);res.end()}
    if(req.headers.host!==host||req.headers.origin!==origin||req.url!=='/tokengrid/v1'||!key)return deny()
    res.setHeader('Access-Control-Allow-Origin',origin)
    if(req.method==='OPTIONS'&&req.headers['access-control-request-method']==='POST'){
      res.writeHead(204,{'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Authorization',
        'Access-Control-Allow-Private-Network':'true'})
      return res.end()
    }
    if(req.method!=='POST'||req.headers.authorization!=='Bearer '+key)return deny()
    key=null
    clearTimeout(timer)
    server.close()
    res.writeHead(200,{'Content-Type':'application/json','Connection':'close','X-Content-Type-Options':'nosniff'})
    res.end(JSON.stringify({days:report.days,warning:report.warning}),()=>server.closeAllConnections())
  })
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(0,'127.0.0.1',resolve)
  })
  const port=server.address().port
  host='127.0.0.1:'+port
  const timer=setTimeout(()=>{console.error('Import expired. Run the command again.');close()},lifetime)
  function close(){
    key=null
    clearTimeout(timer)
    server.close()
    server.closeAllConnections()
  }
  return {url:origin+'/import#'+port+'.'+key,close}
}

async function viewer(report,origin='',lifetime=30*60*1000){
  let bootstrap=secret(), token, pair, local
  async function remote(path,credential,body={}){
    const headers={'Content-Type':'application/json'}
    if(credential)headers.Authorization='Bearer '+credential
    const response=await fetch(origin+'/api/pair/'+path,{
      method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(12000)
    })
    const result=await response.json()
    if(!response.ok)throw Error(result.error||'Publication unavailable. Try again.')
    return result
  }
  function cancel(){
    const old=pair
    pair=null
    if(old?.secret)remote('cancel',old.secret).catch(()=>{})
  }
  async function pairing(path,body){
    if(path==='cancel'){cancel();return {}}
    if(!origin)throw Error('Hosting is not configured in this build. You can still save the PNG.')
    if(path==='start'){
      cancel()
      const current=pair={expires:Date.now()+300000,key:randomUUID()}
      const result=await remote('start')
      if(current!==pair){await remote('cancel',result.secret);throw Error('Cancelled.')}
      current.secret=result.secret
      return {url:origin+'/pair/'+result.id,code:result.code}
    }
    const current=pair
    if(!current?.secret||Date.now()>current.expires)throw Error('Link expired. Close and reconnect.')
    if(path==='status'){
      if(!current.owner){
        const {grant,...owner}=await remote('status',current.secret)
        if(!grant)return {}
        Object.assign(current,{grant,owner})
      }
      const {username,handle,previous}=current.owner
      return {username,handle,previous,origin}
    }
    if(path!=='publish'||!current.grant)throw Error('Connect and review your grid first.')
    const {year,cache,headline,palette,days,handle}=body
    const map=new Map(report.days)
    if(![...map.keys()].some(date=>date.slice(0,4)===String(year))||!Number.isInteger(year))throw Error('Unknown year.')
    const counts=calendar(map,year,cache).values.map(d=>[d.date,d.count])
    if(JSON.stringify(counts)!==JSON.stringify(days))throw Error('The review changed. Reconnect and review again.')
    const result=await remote('publish',current.grant,{
      key:current.key,version:current.owner.version,grid:{year,cache,headline,palette,days,handle}
    })
    if(result.url!==origin+'/u/'+handle)throw Error('Invalid publication response.')
    return {url:result.url}
  }
  const server=http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src data: 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    function json(data,status=200){
      res.writeHead(status,{'Content-Type':'application/json'})
      res.end(JSON.stringify(data))
    }
    const deny=()=>json({error:'Private access expired or invalid. Run the command again.'},403)
    if('http://'+req.headers.host!==local||req.headers.origin&&req.headers.origin!==local)return deny()
    const path=req.url
    if(req.method==='GET'&&Object.hasOwn(assets,path)){
      const type=path==='/private'?'text/html':path.endsWith('.css')?'text/css':'text/javascript'
      res.writeHead(200,{'Content-Type':type+'; charset=utf-8'})
      return res.end(readFileSync(__dirname+'/../public/'+assets[path]))
    }
    if(path==='/favicon.ico'){res.writeHead(204);return res.end()}
    const authorized=token&&req.headers.authorization==='Bearer '+token
    if(authorized&&req.method==='GET'&&path==='/local/report')return json(origin?report:{...report,offline:true})
    if(req.method!=='POST'||req.headers.origin!==local||req.headers['content-type']!=='application/json')return deny()
    try{
      const data=await bounded(req,32768)
      if(path==='/local/exchange'&&bootstrap&&data.bootstrap===bootstrap){
        bootstrap=null
        token=secret()
        return json({token})
      }
      if(!authorized||!path.startsWith('/local/'))return deny()
      json(await pairing(path.slice(7),data))
    }catch(err){json({error:!origin?'Invalid offline request.':err instanceof TypeError?'Service unavailable. Check your connection.':err.message},400)}
  })
  await new Promise((resolve,reject)=>{
    server.once('error',reject)
    server.listen(0,'127.0.0.1',resolve)
  })
  local='http://127.0.0.1:'+server.address().port
  const timer=setTimeout(()=>{console.error('Viewer expired. Run the command again.');close()},lifetime)
  function close(){
    clearTimeout(timer)
    cancel()
    server.close()
    server.closeAllConnections()
  }
  return {url:local+'/private#'+bootstrap,close}
}
module.exports={viewer,handoff}
