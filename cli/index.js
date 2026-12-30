#!/usr/bin/env node
const {spawn}=require('node:child_process')
async function main(){
  if(parseInt(process.versions.node)<24||process.versions.bun)throw Error('Use Node.js 24 or newer, including with bunx.')
  const args=process.argv.slice(2)
  if(args.some(arg=>!['--offline','--no-open','--help'].includes(arg))){
    throw Error('Unknown option. Use tokengrid [--offline] [--no-open].')
  }
  if(args.includes('--help')){
    console.log('tokengrid [--offline] [--no-open]\n--offline  Use only the local viewer, without publishing.\n--no-open  Print the private link instead of opening a browser.')
    return
  }
  const offline=args.includes('--offline')
  const report=await require('./collect').collect()
  const {viewer,handoff}=require('./viewer')
  const {url,close}=offline?await viewer(report,''):await handoff(report)
  process.once('SIGINT',close)
  process.once('SIGTERM',close)
  if(report.warning)console.error(report.warning)
  if(process.argv.includes('--no-open')){
    console.log('Paste this one-use link into a browser on this computer. Keep it private.\n'+url)
    return
  }
  console.log(offline?'Opening the offline viewer for 30 minutes. Press Ctrl+C to stop.':
    'Opening tokengrid.social. Allow local access to load your grid on this device. The link expires in two minutes.')
  const cmd=process.platform==='darwin'?['open']:process.platform==='win32'?['rundll32','url.dll,FileProtocolHandler']:['xdg-open']
  const opener=spawn(cmd[0],[...cmd.slice(1),url],{stdio:'ignore'})
  const fallback=()=>console.error('Browser did not open. Keep this one-use link private.\n'+url)
  opener.once('error',fallback)
  opener.once('exit',code=>{if(code)fallback()})
}
main().catch(err=>{console.error(err.message);process.exitCode=1})
