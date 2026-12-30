// A closed registry serves the inspected build and pinned, integrity-checked npm cache entries only.
const {execFileSync,spawn}=require('node:child_process')
const fs=require('node:fs')
const {join}=require('node:path')
const {createHash}=require('node:crypto')
const assert=require('node:assert/strict')
const http=require('node:http')
const {synthetic}=require('./synthetic')
const pkg=require('../package.json')
const lock=require('../package-lock.json')
const cache=execFileSync('npm',['config','get','cache'],{encoding:'utf8'}).trim()
const [tar]=JSON.parse(execFileSync('npm',['pack','--json','--offline']))
const artifact=fs.readFileSync(tar.filename)
const sha=(data,algo)=>createHash(algo).update(data)
console.log(tar.filename,sha(artifact,'sha256').digest('hex'))
const listing=execFileSync('tar',['-tzf',tar.filename],{encoding:'utf8'}).trim().split('\n')
for(const file of listing)assert.match(file,/^package\/(README.md|LICENSE|package.json|cli\/(collect|origin|viewer|index)\.js|public\/(index.html|style.css|app.js|card.js|usage.js))$/)
const packages=new Map([[pkg.name,{manifest:pkg,bytes:artifact}]])
for(const name of ['ccusage','@ccusage/ccusage-'+process.platform+'-'+process.arch]){
  const manifest=require(name+'/package.json')
  const expected=lock.packages['node_modules/'+name].integrity
  const digest=Buffer.from(expected.split('-')[1],'base64').toString('hex')
  const bytes=fs.readFileSync(join(cache,'_cacache/content-v2/sha512',digest.slice(0,2),digest.slice(2,4),digest.slice(4)))
  assert.equal('sha512-'+sha(bytes,'sha512').digest('base64'),expected)
  packages.set(name,{manifest,bytes})
}
let origin
const server=http.createServer((req,res)=>{
  const path=decodeURIComponent(req.url.slice(1))
  const name=path.replace(/\.tgz$/,'')
  const data=packages.get(name)
  const optional=lock.packages['node_modules/'+name]
  if(!data&&optional?.optional&&name.startsWith('@ccusage/')&&path===name){
    const {version,os,cpu,integrity}=optional
    res.setHeader('content-type','application/json')
    return res.end(JSON.stringify({name,'dist-tags':{latest:version},versions:{[version]:{name,version,os,cpu,
      dist:{integrity,tarball:origin+'/'+name+'.tgz'}}}}))
  }
  if(!data){res.writeHead(404);res.end('{}');return}
  if(path.endsWith('.tgz')){res.end(data.bytes);return}
  const {manifest,bytes}=data
  const dist={tarball:origin+'/'+name+'.tgz',shasum:sha(bytes,'sha1').digest('hex'),integrity:'sha512-'+sha(bytes,'sha512').digest('base64')}
  res.setHeader('content-type','application/json')
  res.end(JSON.stringify({name,'dist-tags':{latest:manifest.version},versions:{[manifest.version]:{...manifest,dist}}}))
})
async function run(runner){
  const home=synthetic()
  const cwd=join(home,'clean folder')
  fs.mkdirSync(cwd)
  const open=join(home,process.platform==='darwin'?'open':'xdg-open')
  fs.writeFileSync(open,'#!/bin/sh\ntouch "$HOME/opened"\nexit 1\n',{mode:0o755})
  const env={HOME:home,PATH:home+':'+process.env.PATH,TZ:'UTC',npm_config_cache:join(home,'npm'),
    npm_config_registry:origin+'/',npm_config_fetch_retries:'0',npm_config_audit:'false',npm_config_yes:'true',
    BUN_INSTALL:join(home,'bun'),BUN_INSTALL_CACHE_DIR:join(home,'bun/cache'),BUN_CONFIG_REGISTRY:origin+'/',
    TMPDIR:home}
  const prompt=process.platform==='darwin'&&runner==='npx'
  if(prompt)delete env.npm_config_yes
  const command=[runner,pkg.name+'@'+pkg.version]
  if(prompt)command.unshift('python3','-c','import pty,sys; pty.spawn(sys.argv[1:])')
  const proc=spawn(command[0],command.slice(1),{env,cwd,detached:true})
  let output=''
  let answered=false
  try{
    const url=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('runner timeout')),30000)
      function read(text){
        output+=text
        if(prompt&&!answered&&/Ok to proceed\?/i.test(output)){
          answered=true
          proc.stdin.write('y\n')
        }
        const url=output.match(/https:\/\/tokengrid\.social\/import#\d+\.[\w-]{43}/)?.[0]
        if(url&&output.includes('Browser did not open')){clearTimeout(timer);resolve(url)}
      }
      proc.stdout.on('data',read)
      proc.stderr.on('data',read)
      proc.once('exit',()=>{clearTimeout(timer);reject(Error('early exit'))})
    })
    if(prompt)assert(answered,'Expected an interactive npm confirmation')
    assert(fs.existsSync(join(home,'opened')))
    const {origin,hash}=new URL(url)
    const [port,token]=hash.slice(1).split('.')
    const {days}=await (await fetch('http://127.0.0.1:'+port+'/tokengrid/v1',{method:'POST',headers:{origin,authorization:'Bearer '+token}})).json()
    assert.equal(days.reduce((n,[,d])=>n+d.providers.reduce((sum,v)=>sum+v,0),0),390)
    console.log(runner,'real packed CLI, auto-open attempt, fallback, private report passed')
  }catch(err){
    console.error(output.replace(/https?:\/\/\S+#\S+/g,'[private]').slice(-1000))
    throw err
  }finally{
    if(proc.exitCode===null){
      if(prompt)proc.stdin.write('\x03')
      else process.kill(-proc.pid,'SIGTERM')
    }
  }
}
server.listen(0,'127.0.0.1',async()=>{
  origin='http://127.0.0.1:'+server.address().port
  try{for(const runner of ['npx','bunx'])await run(runner)}
  finally{server.close();server.closeAllConnections()}
})
