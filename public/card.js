const number = n => n.toLocaleString('en-US')
const short = n => n.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1})
const dayLabel = date => new Date(date).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const palettes = [
  ['#252a2b','#144637','#196d50','#239b71','#46cd99','#93f8c5'],
  ['#252934','#1b365e','#244d92','#3476ce','#61a3fd','#b2d8ff'],
  ['#292934','#393557','#564e92','#7971ce','#a297fa','#d3caff']
]
function card(ctx,stats,year,includeCache,palette,lead,source){
  const colors=palettes[palette]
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
  surface.addColorStop(0,colors[1])
  surface.addColorStop(.72,'#111516')
  surface.addColorStop(1,'#111315')
  ctx.fillStyle=surface
  ctx.fillRect(0,0,1600,840)
  const titles=[[short(stats.total),'tokens'],[stats.active,stats.active===1?'active day':'active days'],[stats.longest,'day streak']]
  const width=text(titles[lead][0],74,193,130,ink,550)
  text(titles[lead][1],96+width,191,56,muted)
  text(year,1520,186,58,ink,450,'right')
  stats.values.forEach(({date,count},i)=>{
    if(date.endsWith('-01'))text(new Date(date).toLocaleString('en-US',{month:'short',timeZone:'UTC'}),gridX(i),301,28,muted)
    mark(gridX(i),gridY(i),22,colors[count?Math.ceil(5*Math.sqrt(count/stats.peak)):0])
  })
  const metrics=[[short(stats.total),'Tokens'],[stats.active,'Active days'],[stats.longest+(stats.longest===1?' day':' days'),'Longest streak'],[peak,'Busiest day']]
  metrics.splice(lead,1)
  for(const [index,[value,label]] of metrics.entries()){
    const x=80+index*368
    text(value,x,605,50,ink,550)
    text(label,x,650,30,muted)
  }
  text('Less',1241,614,26,muted,400,'right')
  colors.forEach((c,i)=>mark(1260+i*30,594,23,c))
  text('More',1520,614,26,muted,400,'right')
  ctx.fillStyle='#ffffff21'
  ctx.fillRect(80,696,1440,2)
  for(let i=0;i<9;i++){
    ctx.fillStyle=colors[[5,3,1,5,4,3,5,5,5][i]]
    ctx.fillRect(80+i%3*12,746+Math.floor(i/3)*12,9,9)
  }
  text('TokenGrid',130,775,34,ink,550)
  text(mode,800,774,29,muted,400,'center')
  text(source,1520,774,27,muted,450,'right')
  return {colors,offset,pitch,cursor,gridX,gridY,peak,mode,active,streak,metrics}
}
if(typeof module!=='undefined')module.exports={card}
