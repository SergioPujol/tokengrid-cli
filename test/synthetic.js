const {mkdirSync,writeFileSync,mkdtempSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join}=require('node:path')
function synthetic(agents=['claude','codex']){
  const home=mkdtempSync(join(tmpdir(),'TokenGrid test '))
  const timestamp='2026-03-01T10:00:00Z'
  const usage={input_tokens:100,cached_input_tokens:30,output_tokens:20,reasoning_output_tokens:5,total_tokens:120}
  function log(path,name,lines){
    mkdirSync(join(home,path),{recursive:true})
    writeFileSync(join(home,path,name),lines.map(v=>JSON.stringify(v)).join('\n')+'\n')
  }
  if(agents.includes('claude'))log('.claude/projects/demo','test.jsonl',[1,2].map(n=>({
    type:'assistant',timestamp:timestamp.replace('01T','0'+n+'T'),requestId:'req'+n,
    cwd:'/private/synthetic-project',message:{id:'a'+n,model:'claude-sonnet-4-5',
      content:[{type:'text',text:'PRIVATE_PROMPT_MARKER fake-key-DO-NOT-SEND'}],
      usage:{input_tokens:100,output_tokens:20,cache_creation_input_tokens:10,cache_read_input_tokens:5}}
  })))
  if(agents.includes('codex'))log('.codex/sessions','rollout-demo.jsonl',[{
    type:'event_msg',timestamp,payload:{type:'token_count',info:{total_token_usage:usage,last_token_usage:usage}}
  }])
  if(agents.includes('gemini'))log('.gemini/tmp/demo/chats','session-2026-03-01T10-00-abc12345.json',[{
    sessionId:'abc12345',projectHash:'demo',startTime:timestamp,messages:[
      {id:'one',timestamp,type:'gemini',model:'gemini-2.5-pro',tokens:{input:100,output:20,cached:10,thoughts:0,tool:0,total:120}}
    ]
  }])
  return home
}
module.exports={synthetic}
