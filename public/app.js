const $ = s => document.querySelector(s)
const canvas = $('canvas'), ctx = canvas.getContext('2d')
const offline=location.pathname==='/private'
const importing=location.pathname==='/import'
const privateView=offline||importing
let ticket=importing?location.hash.slice(1):''
if(importing)history.replaceState(null,'','/import')
const owner=location.pathname.match(/^\/u\/([\w-]+)$/)?.[1]?.toLowerCase()
const sample=!privateView&&!owner
const cache=$('#cache'), headline=$('#headline'), color=$('#color')
const statusLine=$('#status'), publish=$('#publish'), handle=$('#handle')
const source=sample?'SAMPLE DATA':'SELF-REPORTED'
let year=2026, days=new Map(), draftDay='', session, me, shared, localOnly=false
$('.resources').hidden=offline
let byProvider=false
let stats,offset,pitch,cursor,gridX,gridY,selected
const profileURL=()=>shared.url
const report=err=>statusLine.textContent=err.message

async function api(path,body){
  const headers={'Content-Type':'application/json'}
  if(session)headers.Authorization='Bearer '+session
  if(body&&me?.csrf)headers['X-CSRF']=me.csrf
  const response=await fetch(path,{headers,method:body?'POST':'GET',body:JSON.stringify(body),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(18000)})
  const data=await response.json().catch(()=>({error:'Service unavailable. Try again later.'}))
  if(response.status===403&&me?.username&&body)await restoreAccount()
  if(!response.ok||data.error)throw Error(data.error||'Please try again.')
  return data
}

function sampleDays(){
  let seed=54478, energy
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  calendar(days,year,true).values.forEach(({date},i)=>{
    if(i%13===0) energy=.36+random()*.64
    const active=random()<((i+4)%7%6 ? .59+.28*energy : .16+.25*energy)
    let total=active?Math.round((.09+random()**1.5)*energy*11901800):0
    if(date==='2026-10-14') total=16156800
    const main=i%11===0?2:(i<180?i%6===0:i%5!==0)?1:0
    const providers=[0,0,0]
    providers[main]=Math.round(total*.88)
    providers[(main+1)%3]=total-providers[main]
    days.set(date,{providers,reads:providers.map(n=>Math.floor(n*(.52+i%9*.03)))})
  })
}

function draw(event){
  $('#bars').replaceChildren()
  year=Number($('#year').value)
  stats=calendar(days,year,cache.checked)
  const lead=headline.selectedIndex
  $('#volume').setAttribute('aria-pressed',!byProvider)
  $('#byProvider').setAttribute('aria-pressed',byProvider)
  color.disabled=byProvider
  const layout=card(ctx,stats,year,cache.checked,byProvider?3:color.selectedIndex,lead,source)
  const {colors,peak,mode,active,streak,metrics}=layout
  ;({offset,pitch,cursor,gridX,gridY}=layout)
  $('#exact').textContent=number(stats.total)+' tokens · '+mode+' · '+source
  $('#tip').hidden=true
  $('#summary').innerHTML='<div class="summary-row"><span>'+source+' · '+year+'</span><span>'+number(stats.total)+' tokens</span></div>'+
    '<div class="summary-row">'+metrics.map(([value,label])=>'<span class="metric"><b>'+value+'</b>'+label+'</span>').join('')+'</div>'
  const split=shares(stats).map(s=>s.name+' '+s.label).join(' · ')
  if(split)$('#summary').insertAdjacentHTML('beforeend','<div class="summary-row">'+split+'</div>')
  $('.legend').innerHTML=byProvider?'Top tool per day · Brighter means more tokens':'Less '+colors.map(c=>'<i style="background:'+c+'"></i>').join('')+' More<span>'+mode+'</span>'
  canvas.setAttribute('aria-label',year+' · '+number(stats.total)+' tokens · '+active+' · '+streak+' · '+source+' · '+split+'. Use arrow keys to inspect dates and Enter to explore.')
  $('#day').min=stats.values[0].date
  $('#day').max=stats.values.at(-1).date
  $('#bars').style.setProperty('--bar',colors[4])
  $('#bars').style.setProperty('--highlight',colors[5])
  const recolor=event?.target===color||event?.target?.closest('#viewMode')
  if(recolor)cursor=selected
  else{
    selected=cursor
    draftDay=''
  }
  $('#marker').hidden=true
  if(!$('#explore').hidden)explore(selected)
  const highlight=[
    stats.peak?peak+' was the busiest day with '+number(stats.peak)+' tokens.':'No tokens recorded.',
    active+' in '+year+'.',
    'Longest streak in '+year+' · '+stats.longest+(stats.longest===1?' day.':' days.')
  ][lead]
  const details=(lead?'':year+' · ')+number(stats.total)+' tokens · cached reads '+(cache.checked?'included':'excluded')+' · '+source.toLowerCase()
  if(!recolor)$('#caption').value=highlight+'\n\n'+details+'\n\nMade with TokenGrid.'+(stats.peak?' What were you building on your busiest day?':'')
  $('#image').alt=canvas.getAttribute('aria-label').split('. Use')[0]+' · '+mode+(stats.peak?' · Peak '+peak:'')
}

const topLike=$('#like').cloneNode(true)
topLike.id='topLike'
$('#identity').after(topLike)
const likeButtons=[topLike,$('#like')]
$('#volume').onclick=$('#byProvider').onclick=event=>{
  byProvider=event.currentTarget===$('#byProvider')
  draw(event)
}
$('#color').onchange=draw
cache.onchange=headline.onchange=draw
$('#settings').onclick=()=>{
  $('#options').hidden=!$('#options').hidden
  $('#settings').setAttribute('aria-expanded',!$('#options').hidden)
  if(!$('#options').hidden) $('#options').scrollIntoView({block:'nearest'})
}

function markDay(i){
  const marker=$('#marker')
  marker.hidden=false
  marker.style.left=(gridX(i)-2)/16+'%'
  marker.style.top=(gridY(i)-2)/8.4+'%'
}
function explore(i){
  if(!stats.values[i])return
  selected=cursor=i
  markDay(i)
  const {date,count}=stats.values[i]
  const month=stats.values.filter(d=>d.date.slice(0,7)===date.slice(0,7))
  const total=month.reduce((sum,d)=>sum+d.count,0)
  const peak=Math.max(...month.map(d=>d.count))
  const name=new Date(date).toLocaleString('en-US',{month:'long',timeZone:'UTC'})
  $('#explore').hidden=false
  $('#day').value=date
  $('#previous').disabled=i===0
  $('#next').disabled=i===stats.values.length-1
  $('#dayTotal').textContent=dayLabel(date)+' · '+number(count)+(count===1?' token':' tokens')
  $('#dayContext').textContent=(stats.peak&&count===stats.peak?'Peak day · ':'')+name+' total · '+number(total)+(count?' · '+breakdown(stats.values[i].providers):'')
  $('#dayDraft').hidden=localOnly||!count||!!owner&&me?.handle!==owner
  const bars=$('#bars')
  if(bars.dataset.month!==date.slice(0,7)||!bars.children.length){
    bars.dataset.month=date.slice(0,7)
    bars.replaceChildren(...month.map(d=>{
      const button=document.createElement('button')
      button.title=dayLabel(d.date)+' · '+number(d.count)+' tokens'
      button.setAttribute('aria-label',button.title)
      const bar=document.createElement('i')
      bar.style.height=(peak?100*d.count/peak:0)+'%'
      if(!d.count)bar.style.background='var(--rule)'
      button.append(bar)
      button.onclick=()=>explore(stats.values.indexOf(d))
      return button
    }))
  }
  for(const [index,button] of [...bars.children].entries())button.setAttribute('aria-pressed',month[index].date===date)
  $('#monthLabels').innerHTML='<span>'+dayLabel(month[0].date)+'</span><span>'+dayLabel(month.at(-1).date)+'</span>'
}
$('#previous').onclick=()=>explore(selected-1)
$('#next').onclick=()=>explore(selected+1)
$('#day').onchange=e=>{
  const i=stats.values.findIndex(d=>d.date===e.target.value)
  if(i>=0)explore(i)
  else e.target.value=stats.values[selected].date
}
function hideTip(){
  $('#tip').hidden=true
  if($('#explore').hidden)$('#marker').hidden=true
  else markDay(selected)
}
function inspect(i){
  if(!stats.values[i])return
  cursor=i
  markDay(i)
  const tip=$('#tip'), {date,count}=stats.values[i]
  tip.textContent=dayLabel(date)+' · '+number(count)+' tokens'+(count?'\n'+breakdown(stats.values[i].providers):'')
  tip.hidden=false
  const limit=tip.offsetWidth/2
  tip.style.left=Math.max(limit,Math.min(canvas.clientWidth-limit,(gridX(i)+12)*canvas.clientWidth/1600))+'px'
  tip.style.top=gridY(i)/8.4+'%'
}
canvas.onpointermove=canvas.onclick=e=>{
  const x=Math.floor((e.offsetX*1600/canvas.clientWidth-80)/pitch)
  const y=Math.floor((e.offsetY*840/canvas.clientHeight-330)/27)
  const i=x*7+y-offset
  const onDay=y>=0&&y<7&&stats.values[i]
  canvas.style.cursor=onDay?'pointer':'default'
  if(onDay){
    inspect(i)
    if(e.type==='click'){
      explore(i)
      if(!owner)$('#explore').scrollIntoView({block:'nearest'})
    }
  }else hideTip()
}
canvas.onpointerleave=canvas.onblur=hideTip
canvas.onfocus=()=>inspect(selected)
canvas.onkeydown=e=>{
  const step={ArrowUp:-1,ArrowDown:1,ArrowLeft:-7,ArrowRight:7}[e.key]
  if(step){e.preventDefault();inspect(cursor+step)}
  if(e.key==='Enter'){
    explore(cursor)
    $('#explore').scrollIntoView({block:'nearest'})
  }
  if(e.key==='Escape')hideTip()
}

$('#how').onclick=()=>$('#help').showModal()
document.querySelectorAll('.close').forEach(b=>b.onclick=()=>b.closest('dialog').close())
$('#save').onclick=$('#download').onclick=()=>{
  const a=document.createElement('a')
  a.download='tokengrid-'+year+(sample?'-sample':'')+'.png'
  a.href=canvas.toDataURL()
  a.click()
}
$('#dayDraft').onclick=()=>{
  const {date,count}=stats.values[selected]
  const share=(count*100/stats.total).toFixed(1)
  const portion=share==='0.0'?'less than 0.1':share
  draftDay=date
  $('#caption').value=dayLabel(date)+' accounted for '+portion+'% of the recorded tokens in '+year+' ('+number(count)+').\n\n'+source+' · cached reads '+(cache.checked?'included':'excluded')+' · TokenGrid'
  openDraft()
}

function openDraft(){
  $('#post').classList.toggle('profile-draft',!!owner)
  $('#shareURL').hidden=$('#linkCard').hidden=!owner
  $('#previewTitle').textContent=owner?'Share on X':'Edit your X draft'
  $('#shareURL').textContent=owner?profileURL()+(draftDay?'?day='+draftDay:''):''
  $('#linkCard span').textContent='@'+owner+' on TokenGrid · '+short(stats.total)+' tokens in '+year
  $('#postHint').textContent=(owner?'Your caption and public link go to X. ':'Only your caption goes to X. ')+'Paste or attach the PNG and review before posting.'
  $('#image').src=canvas.toDataURL()
  $('#notice').textContent=''
  $('#post').showModal()
  const caption=$('#caption')
  caption.style.height='auto'
  caption.style.height=Math.min(275,caption.scrollHeight+2)+'px'
  $('#post').scrollTop=0
}
$('#preview').onclick=$('#share').onclick=openDraft
document.querySelectorAll('.create-post').forEach(button=>button.onclick=()=>{
  const text=$('#caption').value, notice=$('#notice')
  if(!$('#post').open)return openDraft()
  if(/localhost|127\.0\.0\.1|file:|\.example\b|--[^/]+\.netlify\.app/i.test(text)||
    (owner&&(!shared.shareable||text.includes(profileURL())))){
    notice.textContent='Remove private or duplicate links. Test profiles cannot be shared on X.'
    return
  }
  if(!text.trim()||[...text].length+(owner?24:0)>280){
    notice.textContent='Enter a caption within 280 characters including the link.'
    return
  }
  const intent=new URL('https://x.com/intent/tweet')
  intent.searchParams.set('text',text)
  if(owner)intent.searchParams.set('url',$('#shareURL').textContent)
  window.open(intent.href,'_blank','noopener,noreferrer')
  notice.textContent='If X did not open, allow pop-ups and try again. Review and confirm in X.'
})
$('#copyImage').onclick=async()=>{
  try{
    const png=new Promise(resolve=>canvas.toBlob(resolve))
    await navigator.clipboard.write([new ClipboardItem({'image/png':png})])
    $('#notice').textContent='Image copied. Paste it before copying anything else.'
  }catch{$('#notice').textContent='Clipboard unavailable. Save the PNG and attach it instead.'}

}

const runners=document.querySelectorAll('#runner button')
const releasedPackage=document.querySelector('meta[name=release]')?.content
const notices=!offline&&window.BroadcastChannel?new BroadcastChannel('tokengrid-import'):null
if(notices&&!importing)notices.onmessage=event=>{
  if(event.data==='ready'&&$('#loader').open)$('#hint').textContent='Your private grid opened in another TokenGrid tab. Review it there.'
}
for(const button of runners)button.onclick=()=>{
  for(const other of runners)other.setAttribute('aria-pressed',other===button)
  $('#runtime').textContent=button===runners[0]?'Node 24 + npm 11':'Node 24 + Bun'
  $('#copyCommand').hidden=!releasedPackage
  const local=$('#localOnly').checked
  const target=button===runners[0]?'tokengrid':releasedPackage
  $('code').textContent=releasedPackage?button.textContent+' '+target+(local?' --offline':importing?' --no-open':''):'Release pending'
  $('#modeHelp').textContent=local?'The viewer runs on this computer for 30 minutes. Save a PNG without signing in or publishing.':
    'Allow local access if prompted so the new tab can read daily totals from the command on this computer.'
  $('#commandHelp').textContent=importing&&!local?'Run this command again. Paste the new private link into Dia or Chrome on this computer within two minutes. Keep it private.':
    'Run this in your terminal where you code. The command reads local Claude Code, Codex and Gemini CLI logs and opens '+(local?'a local viewer.':'a private TokenGrid tab.')
  $('#hint').textContent='Downloads TokenGrid and ccusage from npm. Collection runs offline.'+(releasedPackage?'':' No verified command is available yet.')
}
$('#localOnly').onchange=()=>$('#runner button[aria-pressed=true]').click()
runners[0].click()
$('#copyCommand').onclick=async()=>{
  try{await navigator.clipboard.writeText($('code').textContent);$('#hint').textContent='Copied. Paste into your terminal and press Enter.'}
  catch{$('#hint').textContent='Select the command and copy manually.'}
}
$('#create').onclick=$('#restart').onclick=event=>{
  event.currentTarget.focus()
  $('#run').hidden=!sample
  if(importing)$('#createTitle').textContent='Try another browser or run offline'
  $('#loader').showModal()
}
$('#run').onclick=()=>{
  $('#loader').close()
  canvas.focus()
}

function showPage(){
  const visiting=!!owner
  $('.intro').hidden=!sample
  $('#sampleNote').hidden=!sample
  $('#settings').hidden=visiting
  $('#reviewInfo').hidden=!privateView
  $('#profileInfo').hidden=!visiting
  $('.brand').href=offline?'/private':'/'
  if(importing){$('.brand').target='_blank';$('.brand').rel='noopener noreferrer'}
  $('#options').hidden=true
  $('#settings').setAttribute('aria-expanded','false')
  $('#explore').hidden=$('#marker').hidden=!visiting
  $('#tip').hidden=true
  $('.tools .create-post').hidden=$('#preview').hidden=localOnly||!!owner
  $('#linkCopy').hidden=topLike.hidden=!owner
  if(owner){
    $('.tools').prepend($('.social'))
    $('#profileTitle').textContent='@'+owner
    $('#linkCopy span').textContent=profileURL().replace(/^https?:\/\//,'')
    $('#myGrid').className='mint'
    $('#share').after($('#myGrid'))
    $('#share').before($('#create'))
    $('.tools').before($('#explore'))
    explore(selected)
  }else{
    $('.intro').append($('#create'))
    $('#visitNote').before($('#explore'))
  }
  window.scrollTo(0,0)
}

function social(data){
  Object.assign(shared,data)
  for(const button of likeButtons){
    button.setAttribute('aria-pressed',shared.liked)
    button.querySelector('span').textContent=number(shared.likes)
    button.setAttribute('aria-label','Like profile, '+shared.likes+' likes')
  }
  $('#views').textContent='≈ '+number(shared.views)+' views'
}
for(const button of likeButtons)button.onclick=async()=>{
  if(!me?.username)return login()
  likeButtons.forEach(b=>b.disabled=true)
  try{
    social(await api('/api/like',{handle:owner,liked:!shared.liked,version:shared.version}))
    $('#socialStatus').textContent=''
  }catch(err){$('#socialStatus').textContent=err.message}
  finally{likeButtons.forEach(b=>b.disabled=false)}
}
$('#linkCopy').onclick=async()=>{
  try{await navigator.clipboard.writeText(profileURL());$('#socialStatus').textContent='Link copied'}
  catch{$('#socialStatus').textContent='Select the profile link to copy it.'}
}
const menu=$('#manage'),toggle=$('#accountToggle')
function menuOpen(open){
  menu.hidden=!open
  toggle.setAttribute('aria-expanded',String(open))
}
toggle.onclick=()=>menuOpen(menu.hidden)
document.addEventListener('click',e=>{if(!e.target.closest('#accountArea'))menuOpen(false)})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){menuOpen(false);toggle.focus()}})
function action(parent,label,fn){
  const button=document.createElement('button')
  button.textContent=label
  button.onclick=()=>{menuOpen(false);fn()}
  parent.append(button)
}
let refreshId=0
async function restoreAccount(){
  const request=++refreshId
  const previous=me
  const account=await api('/api/me')
  if(request!==refreshId)return
  me=account
  if(previous&&previous.csrf===me.csrf&&previous.version===me.version&&previous.fresh===me.fresh)return
  if(review&&previous&&previous.csrf!==me.csrf){
    publish.close()
    statusLine.textContent='Account changed. Review your grid again.'
  }
  menuOpen(false)
  menu.replaceChildren()
  $('#accountSettings').close()
  $('#accountActions').replaceChildren()
  $('#settingsIdentity').textContent=''
  $('#manageLogin').hidden=!!me.username
  $('#accountArea').hidden=!me.username
  const avatar=$('#avatar')
  avatar.textContent=me.username?.[0].toUpperCase()||''
  $('#username').textContent=me.username?'@'+me.username:''
  toggle.setAttribute('aria-label',me.username?'Account for @'+me.username:'Account')
  if(me.username&&/^data:image\/(png|jpeg|webp);base64,/.test(me.avatar)){
    const photo=new Image()
    photo.alt=''
    photo.onload=()=>{if(me.csrf===account.csrf&&me.avatar===account.avatar)avatar.replaceChildren(photo)}
    photo.src=me.avatar
  }
  $('#myGrid').hidden=!me.handle||importing||me.handle===owner
  $('#myGrid').href=me.handle?'/u/'+me.handle:'/'
  $('#publishButton span').textContent=me.handle?'Update profile':'Publish profile'
  $('#create').lastChild.textContent=me.handle?'Update grid':'Create your grid'
  if(owner){
    const mine=me.handle===owner
    $('#visibility').textContent=mine?'My grid · Public':'Public profile'
    $('#create').hidden=!!me.handle&&!mine
    $('#create').className=mine?'outline':'mint'
    $('#share').hidden=!mine
    $('#dayDraft').hidden=!mine||!stats.values[selected].count
    if(!mine)$('#post').close()
  }
  if(sample&&me.handle&&!new URLSearchParams(location.search).has('expired')&&!new URLSearchParams(location.search).has('denied')){
    location.replace('/u/'+me.handle)
    return
  }
  if(owner&&previous&&previous.csrf!==me.csrf){
    const updated=await api('/api/grid/'+owner)
    if(updated.version===shared.version)social(updated)
    else statusLine.textContent='Profile changed. Reload to see the latest grid.'
  }
  if(sample){
    $('.intro h1').textContent=me.username?'Create your first grid':'Your year in tokens'
    $('.intro p').textContent=me.username?'Run one command where you code. Review your grid privately before publishing.':'Turn your Claude Code, Codex and Gemini CLI logs into a shareable grid with one command.'
  }
  if(!me.username)return
  const identity=document.createElement('strong')
  identity.textContent='@'+me.username
  menu.append(identity)
  if(me.handle){
    const link=document.createElement('a')
    link.href='/u/'+me.handle
    link.textContent='My profile'
    if(importing){link.target='_blank';link.rel='noopener noreferrer'}
    menu.append(link)
  }
  if(!importing)action(menu,me.handle?'Update grid':'Create your grid',()=>$('#create').click())
  const settings=$('#accountSettings'),actions=$('#accountActions')
  action(menu,'Settings',()=>{
    $('#settingsIdentity').textContent='Signed in with X as @'+me.username
    $('#settingsError').textContent=''
    settings.showModal()
  })
  for(const [path,label] of [['logout','Sign out'],['unpublish','Unpublish'],['delete','Delete account']]){
    if(!me.fresh&&path!=='logout')continue
    if(path==='unpublish'&&!me.handle)continue
    action(path==='logout'?menu:actions,label,async()=>{
      if(path!=='logout'&&!confirm(label+'? This permanently removes your public grid and its reactions. Copies may remain in backups and third-party caches.'+(path==='delete'?' Your account, sessions and likes will be deleted.':'')))return
      try{
        await api('/api/'+path,{confirm:path,version:me.version})
        location.assign('/')
      }catch(err){if(settings.open)$('#settingsError').textContent=err.message;else report(err)}
    })
  }
  if(!me.fresh){
    action(actions,'Sign in again to manage data',()=>{settings.close();$('#manageLogin').click()})
  }
}
function login(){
  $('#publishTitle').textContent=privateView?'Sign in to publish':'Sign in'
  $('#signIn').hidden=false
  $('#approve').hidden=$('#pairLink').hidden=true
  $('#pairMessage').textContent=$('#problem').textContent=''
  publish.showModal()
}
let wantsReview=false
$('#manageLogin').onclick=()=>{
  wantsReview=false
  login()
  $('#publishTitle').textContent='Sign in'
}
$('#publishButton').onclick=()=>{
  wantsReview=true
  if(importing&&me?.fresh)reviewGrid()
  else login()
}

let pairing=0, review
function showReview(result){
  $('#signIn').hidden=true
  $('#pairLink').hidden=true
  $('#pairMessage').textContent=''
  $('#problem').textContent=''
  $('#publishTitle').textContent=result.previous?'Review update':'Review public profile'
  $('#account').textContent='Signed in with X as @'+result.username
  $('#address span').textContent=(result.origin||location.origin)+'/u/'
  handle.value=result.handle
  handle.readOnly=!!result.previous
  review={year,cache:cache.checked,headline:headline.selectedIndex,palette:byProvider?3:color.selectedIndex,
    days:stats.values.map(({date,providers})=>[date,...providers])}
  $('#daily').textContent=stats.values.map(({date,count,providers})=>date+'   '+number(count)+'   '+breakdown(providers)).join('\n')
  $('#publicData').textContent=(result.previous?'Replace '+result.previous+' with ':'Publish ')+year+' · '+number(stats.total)+' tokens · '+headline.value+' · '+(byProvider?'By provider':color.value)+' · '+breakdown(stats.totals)+' · cached reads '+(review.cache?'included':'excluded')+' · Self-reported'
  $('#confirm').textContent=result.previous?'Update':'Publish'
  $('#approve').hidden=false
  if(!publish.open)publish.showModal()
  handle.focus()
}
let approval,waiting=false
async function reviewGrid(){
  const attempt=++pairing
  $('#publishButton').disabled=true
  try{
    const csrf=me.csrf
    const result=await api('/api/review',{})
    if(attempt!==pairing||csrf!==me.csrf)return
    approval={grant:result.grant,version:result.version,key:crypto.randomUUID(),csrf}
    showReview(result)
  }catch(err){
    if(!me?.fresh)login()
    if(publish.open)$('#problem').textContent=err.message
    else report(err)
  }finally{$('#publishButton').disabled=false}
}
publish.onclose=()=>{
  pairing++
  review=approval=null
  waiting=false
  if(offline)api('/local/cancel',{}).catch(()=>{})
}
$('#connect').onclick=async()=>{
  if(!privateView)return location.assign('/auth/x'+(owner?'?profile='+owner:''))
  if(importing){
    waiting=true
    $('#pairMessage').textContent='Complete sign-in in the new tab. If it didn’t open, allow pop-ups and try again.'
    window.open('/auth/x?grid=1','_blank','noopener,noreferrer')
    return
  }
  const attempt=++pairing
  $('#signIn').hidden=true
  $('#problem').textContent=''
  $('#pairMessage').textContent='Starting private link…'
  try{
    const pair=await api('/local/start',{})
    if(attempt!==pairing)return
    $('#pairLink').href=pair.url
    $('#pairLink').hidden=false
    $('#pairMessage').textContent='Enter '+pair.code+' in the sign-in tab. Return here to review before publishing.'
    window.open(pair.url,'_blank','noopener,noreferrer')
    while(attempt===pairing){
      await new Promise(resolve=>setTimeout(resolve,2000))
      if(attempt!==pairing)return
      const result=await api('/local/status',{})
      if(attempt!==pairing)return
      if(result.username){
        showReview(result)
        return
      }
    }
  }catch(err){
    if(attempt===pairing){
      $('#problem').textContent=err.message
      $('#pairMessage').textContent=''
      $('#signIn').hidden=false
      $('#pairLink').hidden=true
    }
  }
}
$('#confirm').onclick=async()=>{
  if(!/^[a-z0-9_-]{1,24}$/i.test(handle.value)){
    $('#problem').textContent='Choose 1–24 letters, numbers, underscores or hyphens.'
    return
  }
  $('#confirm').disabled=true
  try{
    const grid={...review,handle:handle.value.toLowerCase()}
    if(importing){
      if(!approval||me?.csrf!==approval.csrf)throw Error('Account changed. Review again.')
      const {grant,key,version}=approval
      const result=await api('/api/publish',{grant,key,version,grid})
      if(result.url!==location.origin+'/u/'+grid.handle)throw Error('Invalid profile address.')
      location.replace(result.url)
      return
    }
    const result=await api('/local/publish',grid)
    publish.close()
    const link=document.createElement('a')
    link.id='result'
    link.href=result.url
    link.rel='noopener noreferrer'
    link.target='_blank'
    link.textContent=result.url
    statusLine.textContent='Published · '
    statusLine.append(link)
    window.open(result.url,'_blank','noopener,noreferrer')
  }catch(err){$('#problem').textContent=err.message}
  finally{$('#confirm').disabled=false}
}

// This is the only request outside the hosted origin. Never attach site credentials.
async function loadFromDevice(){
  const panel=$('#transfer')
  panel.hidden=false
  $('#retry').hidden=$('#restart').hidden=true
  const match=/^(\d{4,5})\.([\w-]{43})$/.exec(ticket)
  try{
    if(!match||+match[1]<1024||+match[1]>65535)throw Error()
    $('#transfer h1').textContent='Loading your grid'
    const r=await fetch('http://127.0.0.1:'+match[1]+'/tokengrid/v1',{
      method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
      headers:{Authorization:'Bearer '+match[2]},signal:AbortSignal.timeout(90000)
    })
    if(!r.ok||!r.headers.get('content-type')?.startsWith('application/json'))throw Error()
    ticket=''
    const data=await r.json()
    if(!Array.isArray(data.days)||data.days.length>36600)throw Error()
    days=new Map()
    let total=0
    for(const [date,{providers,reads}] of data.days){
      if(!validDate(date)||days.has(date)||!validCounts(providers)||!validCounts(reads)||reads.some((n,i)=>n>providers[i]))throw Error()
      total+=sumCounts(providers)
      days.set(date,{providers,reads})
    }
    if(!days.size||!Number.isSafeInteger(total))throw Error()
    panel.hidden=true
    document.title='My grid · TokenGrid'
    return true
  }catch{
    $('#transfer h1').textContent='Your grid is still private'
    $('#transfer p').textContent=match?'Allow local access for TokenGrid and try again within two minutes. If your browser blocks the connection, open a fresh link in Dia or Chrome.':'This link has expired or was already used. Run the command again to open a new private preview.'
    $('#retry').hidden=!ticket||!match
    $('#restart').hidden=false
    return false
  }
}
$('#retry').onclick=()=>start().catch(report)
async function refresh(){
  await restoreAccount()
  if(importing&&waiting&&publish.open&&me?.fresh){
    waiting=false
    if(wantsReview)await reviewGrid()
    else publish.close()
  }
}
async function start(){
  if(sample&&['#connected','#connected?denied=1'].includes(location.hash)){
    const denied=location.hash.includes('denied')||!(await api('/api/me')).fresh
    history.replaceState(null,'','/')
    statusLine.textContent=(denied?'Sign-in cancelled.':'Sign-in complete.')+' Return to your private grid tab.'
    if(window.BroadcastChannel){
      const channel=new BroadcastChannel('tokengrid-login')
      channel.postMessage(denied?'cancelled':'complete')
      channel.close()
    }
    window.close()
    return
  }
  if(importing){
    if(!await loadFromDevice())return
    if(window.BroadcastChannel){
      const channel=new BroadcastChannel('tokengrid-login')
      channel.onmessage=event=>{
        if(!waiting)return
        if(event.data==='complete')refresh().catch(report)
        if(event.data==='cancelled'){
          waiting=false
          $('#pairMessage').textContent='Sign-in cancelled. Your grid is still private.'
        }
      }
    }
  }else if(offline){
    const bootstrap=location.hash.slice(1)
    history.replaceState(null,'','/private')
    if(bootstrap)sessionStorage.setItem('session',(await api('/local/exchange',{bootstrap})).token)
    session=sessionStorage.getItem('session')
    const result=await api('/local/report')
    if(result.offline){
      localOnly=true
      $('#publishButton').hidden=true
      $('#privateNote').textContent='Offline · Save a PNG or run the command without --offline to publish.'
    }
    days=new Map(result.days)
  }else{
    if(sample){
      await restoreAccount().catch(report)
      if(me?.handle&&!location.search)return
      sampleDays()
    }
    else{
      shared=await api('/api/grid/'+owner)
      for(const [date,...providers] of shared.grid.days)days.set(date,{providers,reads:[0,0,0]})
      headline.selectedIndex=shared.grid.headline
      byProvider=shared.grid.palette===3
      color.selectedIndex=byProvider?0:shared.grid.palette
      cache.checked=shared.grid.cache
      social(shared)
    }
  }
  const years=[...new Set([...days.keys()].map(date=>date.slice(0,4)))].sort().reverse()
  $('#year').replaceChildren(...years.map(y=>new Option(y,y)))
  $('#yearLabel').hidden=years.length===1
  $('#year').onchange=draw
  $('.editor').hidden=false
  draw()
  showPage()
  if(importing&&notices){
    notices.postMessage('ready')
    notices.close()
  }
  const query=new URLSearchParams(location.search)
  if(query.has('denied'))statusLine.textContent='X sign-in cancelled or expired. Please try again.'
  if(owner&&query.has('day')){
    const i=stats.values.findIndex(d=>d.date===query.get('day'))
    if(i<0)statusLine.textContent='That date is unavailable. Showing the current grid for '+year+'.'
    else {explore(i);if(stats.values[i].count)draftDay=query.get('day')}
  }
  if(offline)return
  if(!sample)await restoreAccount()
  if(query.get('expired')==='1'&&!owner){
    history.replaceState(null,'','/')
    login()
    $('#problem').textContent='Your sign-in expired. Try again here, or restart linking from your private grid.'
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='visible')refresh().catch(report)
  })
  window.addEventListener('pageshow',event=>{
    if(event.persisted){
      if(importing)return location.reload()
      refresh().catch(report)
    }
  })
  if(owner){
    async function visible(){
      if(document.visibilityState!=='visible')return
      document.removeEventListener('visibilitychange',visible)
      try{
        const {views}=await api('/api/view',{handle:owner,version:shared.version})
        social({views})
      }catch(err){report(err)}
    }
    document.addEventListener('visibilitychange',visible)
    visible()
  }
}
start().catch(report)
