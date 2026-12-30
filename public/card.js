const number = n => n.toLocaleString('en-US')
const short = n => n.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1})
const dayLabel = date => new Date(date).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const palettes = [
  ['#252a2b','#144637','#196d50','#239b71','#46cd99','#93f8c5'],
  ['#252934','#1b365e','#244d92','#3476ce','#61a3fd','#b2d8ff'],
  ['#292934','#393557','#564e92','#7971ce','#a297fa','#d3caff']
]
const toolNames=['Claude','Codex','Gemini']
const ramps=[
  ['#252a2b','#673624','#984931','#c96744','#ef906a','#ffc19d'],
  palettes[0],palettes[1]
]
function shares(stats){
  if(!stats.total)return []
  const parts=stats.totals.map((n,i)=>{
    const exact=n/stats.total*100
    return {i,name:toolNames[i],n,percent:Math.floor(exact),fraction:exact%1}
  }).filter(s=>s.n)
  // Award leftover percentage points to the largest remainders.
  const remaining=100-parts.reduce((sum,s)=>sum+s.percent,0)
  parts.sort((a,b)=>b.fraction-a.fraction)
  parts.forEach((s,index)=>{
    if(index<remaining)s.percent++
    s.label=!s.percent?'<1%':s.percent===100&&parts.length>1?'>99%':s.percent+'%'
  })
  return parts.sort((a,b)=>b.n-a.n)
}
function breakdown(counts){
  return counts.map((n,i)=>n?toolNames[i]+' '+number(n):'').filter(Boolean).join(' · ')
}
function card(ctx,stats,year,includeCache,palette,lead,source){
  const byProvider=palette===3
  const colors=byProvider?palettes[0]:palettes[palette]
  const offset=(new Date(year+'-01-01').getUTCDay()+6)%7
  const pitch=1440/Math.ceil((stats.values.length+offset)/7)
  const cursor=stats.values.findIndex(d=>d.count===stats.peak)
  const gridX=i=>80+Math.floor((i+offset)/7)*pitch
  const gridY=i=>330+(i+offset)%7*27
  const ink='#f6f7fa', muted='#aaafb7'
  function text(value,x,y,size,color=ink,weight=400,align='left',font='"Helvetica Neue",Helvetica,sans-serif'){
    ctx.font=weight+' '+size+'px '+font
    ctx.textAlign=align
    ctx.fillStyle=color
    ctx.fillText(value,x,y)
    return ctx.measureText(value).width
  }
  function mark(x,y,size,color){
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.roundRect(Math.round(x),y,size,size,5)
    ctx.fill()
  }
  const peak=stats.peak?dayLabel(stats.values[cursor].date):'—'
  const mode='Cache reads '+(includeCache?'included':'excluded')
  const active=stats.active+(stats.active===1?' active day':' active days')
  const streak=stats.longest+'-day streak'
  const surface=ctx.createRadialGradient(1440,-200,20,1440,-200,1160)
  surface.addColorStop(0,byProvider?'#253238':colors[1])
  surface.addColorStop(.72,'#111516')
  surface.addColorStop(1,'#111315')
  ctx.fillStyle=surface
  ctx.fillRect(0,0,1600,840)
  const titles=[[short(stats.total),'tokens'],[stats.active,stats.active===1?'active day':'active days'],[stats.longest,'day streak']]
  const width=text(titles[lead][0],74,193,130,ink,550)
  text(titles[lead][1],96+width,191,56,muted)
  text(year,1520,151,58,ink,450,'right')
  text(source+' · '+mode,1520,206,26,muted,500,'right')
  stats.values.forEach(({date,count,providers},i)=>{
    if(date.endsWith('-01'))text(new Date(date).toLocaleString('en-US',{month:'short',timeZone:'UTC'}),gridX(i),301,28,muted)
    const top=Math.max(...providers)
    const winner=providers.indexOf(top)
    const tied=providers.lastIndexOf(top)!==winner
    const level=count?Math.ceil(5*Math.sqrt(count/stats.peak)):0
    const fill=byProvider&&count?(tied?'#a4a8b0':ramps[winner][level]):colors[level]
    mark(gridX(i),gridY(i),22,fill)
  })
  const metrics=[[short(stats.total),'Tokens'],[stats.active,'Active days'],[stats.longest+(stats.longest===1?' day':' days'),'Longest streak'],[peak,'Busiest day']]
  metrics.splice(lead,1)
  for(const [index,[value,label]] of metrics.entries()){
    const x=80+index*368
    text(value,x,605,50,ink,550)
    text(label,x,650,30,muted)
  }
  if(byProvider){
    text('Top tool per day',1520,605,32,ink,500,'right')
    text('Brighter = more tokens',1520,650,27,muted,400,'right')
  }else{
    text('Less',1241,614,26,muted,400,'right')
    colors.forEach((c,i)=>mark(1260+i*30,594,23,c))
    text('More',1520,614,26,muted,400,'right')
  }
  ctx.fillStyle='#ffffff21'
  ctx.fillRect(80,696,1440,2)
  for(let i=0;i<9;i++){
    ctx.fillStyle=colors[[5,3,1,5,4,3,5,5,5][i]]
    ctx.fillRect(80+i%3*12,746+Math.floor(i/3)*12,9,9)
  }
  text('tokengrid.social',130,775,38,ink,550)
  let end=1520
  for(const {i,name,label} of shares(stats).reverse()){
    end-=text(label,end,775,39,ink,550,'right')+12
    end-=text(name,end,775,37,'#d7dcdf',450,'right')+58
    ctx.save()
    ctx.translate(end,738)
    ctx.scale(1.9,1.9)
    ctx.fillStyle=ramps[i][4]
    ctx.fill(logos[i],'evenodd')
    ctx.restore()
    end-=54
  }
  return {colors,offset,pitch,cursor,gridX,gridY,peak,mode,active,streak,metrics}
}
/* Vector marks from @lobehub/icons-static-svg 1.107.0
MIT License

Copyright (c) 2023 LobeHub

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
const VectorPath=typeof Path2D==='undefined'?require('@napi-rs/canvas').Path2D:Path2D
const logos=[
  new VectorPath('M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z'),
  new VectorPath('M8.086.457a6.105 6.105 0 013.046-.415c1.333.153 2.521.72 3.564 1.7a.117.117 0 00.107.029c1.408-.346 2.762-.224 4.061.366l.063.03.154.076c1.357.703 2.33 1.77 2.918 3.198.278.679.418 1.388.421 2.126a5.655 5.655 0 01-.18 1.631.167.167 0 00.04.155 5.982 5.982 0 011.578 2.891c.385 1.901-.01 3.615-1.183 5.14l-.182.22a6.063 6.063 0 01-2.934 1.851.162.162 0 00-.108.102c-.255.736-.511 1.364-.987 1.992-1.199 1.582-2.962 2.462-4.948 2.451-1.583-.008-2.986-.587-4.21-1.736a.145.145 0 00-.14-.032c-.518.167-1.04.191-1.604.185a5.924 5.924 0 01-2.595-.622 6.058 6.058 0 01-2.146-1.781c-.203-.269-.404-.522-.551-.821a7.74 7.74 0 01-.495-1.283 6.11 6.11 0 01-.017-3.064.166.166 0 00.008-.074.115.115 0 00-.037-.064 5.958 5.958 0 01-1.38-2.202 5.196 5.196 0 01-.333-1.589 6.915 6.915 0 01.188-2.132c.45-1.484 1.309-2.648 2.577-3.493.282-.188.55-.334.802-.438.286-.12.573-.22.861-.304a.129.129 0 00.087-.087A6.016 6.016 0 015.635 2.31C6.315 1.464 7.132.846 8.086.457zm-.804 7.85a.848.848 0 00-1.473.842l1.694 2.965-1.688 2.848a.849.849 0 001.46.864l1.94-3.272a.849.849 0 00.007-.854l-1.94-3.393zm5.446 6.24a.849.849 0 000 1.695h4.848a.849.849 0 000-1.696h-4.848z'),
  new VectorPath('M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z')
]
if(typeof module!=='undefined')module.exports={card,breakdown,shares}
