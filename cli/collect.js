const {spawn}=require('node:child_process')
const {createRequire}=require('node:module')
const {mkdtempSync,rmSync,existsSync}=require('node:fs')
const {join,resolve: absolute}=require('node:path')
const {tmpdir,homedir}=require('node:os')
const {parseUsage}=require('../public/usage')

async function bounded(stream,limit){
  const chunks=[]
  let size=0
  for await(const chunk of stream){
    size+=chunk.length
    if(size>limit)throw Error('Report exceeds 16 MiB. Reduce the local log set and run again.')
    chunks.push(chunk)
  }
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)))}
  catch{throw Error('Invalid collector output. Check your installation and retry.')}
}

async function collect(env=process.env){
  const resolve=createRequire(require.resolve('ccusage/package.json'))
  const pkg='@ccusage/ccusage-'+process.platform+'-'+process.arch
  let binary
  try{
    if(resolve(pkg+'/package.json').version!=='20.1.7')throw Error()
    binary=resolve.resolve(pkg+'/bin/ccusage'+(process.platform==='win32'?'.exe':''))
  }catch{throw Error('Unsupported platform or missing ccusage 20.1.7. Reinstall with optional dependencies.')}
  // Unified daily auto-discovers other tools. Only expose the two supported roots.
  const home=env.HOME||env.USERPROFILE||homedir()
  const claude=join(home,'.claude')
  const empty=mkdtempSync(join(tmpdir(),'tokengrid-'))
  try{
    return await run(binary,{
      HOME:empty,USERPROFILE:empty,TZ:env.TZ,SystemRoot:env.SystemRoot,CCUSAGE_TELEMETRY_DISABLED:'1',
      CLAUDE_CONFIG_DIR:env.CLAUDE_CONFIG_DIR|| (existsSync(join(claude,'projects'))?claude:undefined),
      CODEX_HOME:absolute(env.CODEX_HOME||join(home,'.codex'))
    })
  }finally{rmSync(empty,{recursive:true,force:true})}
}

async function run(binary,env){
  const child=spawn(binary,['daily','--offline','--no-cost','-j'],{
    cwd:env.HOME,env,stdio:['ignore','pipe','ignore'],timeout:120000,killSignal:'SIGKILL'
  })
  const exit=new Promise(done=>{
    child.once('error',()=>done(false))
    child.once('close',code=>done(code===0))
  })
  let data
  try{data=await bounded(child.stdout,16*1024*1024)}
  catch(err){
    if(!child.stdout.readableEnded)child.kill('SIGKILL')
    if(!await exit&&!err.message.includes('16 MiB'))throw Error('Collection failed. Check log access and reinstall ccusage if needed.')
    throw err
  }
  if(!await exit)throw Error('Collection failed. Check permissions and rerun.')
  if(Array.isArray(data?.daily)&&!data.daily.length)throw Error('No local records found. Run on a machine with Claude Code or Codex sessions.')
  const days=parseUsage(data)
  const agents=new Set(data.daily.flatMap(d=>d.metadata?.agents||[d.agent]))
  if([...agents].some(name=>!['claude','codex'].includes(name)))throw Error('Unexpected collector source. Check the installed version.')
  const missing=['claude','codex'].filter(agent=>!agents.has(agent))
  const warning=missing.length?'Partial coverage. No confirmed '+missing.join(' or ')+' records. Check local log folders.':''
  return {days:[...days],warning}
}
module.exports={collect,bounded}
