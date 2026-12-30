function parseUsage(report) {
  function check(ok) {
    if (!ok) throw Error('Invalid daily totals or dates. Check local records and run again.')
  }
  check(Array.isArray(report?.daily) && report.daily.length)
  const days = new Map()
  const categories = ['inputTokens','outputTokens','cacheCreationTokens','cacheReadTokens']
  const sums = [0,0,0,0]
  let sum = 0
  for (const row of report.daily) {
    const date = row?.period
    check(validDate(date)&&!days.has(date))
    const parts = categories.map(key=>row[key])
    check(parts.every(n => Number.isSafeInteger(n) && n >= 0))
    parts.forEach((n,i)=>sums[i]+=n)
    check(parts.reduce((a,b)=>a+b) === row.totalTokens)
    sum += row.totalTokens
    check(Number.isSafeInteger(sum))
    const providers=[0,0,0],reads=[0,0,0]
    check(Array.isArray(row.agents)&&row.agents.length>0)
    const seen=new Set()
    for(const entry of row.agents){
      const i=agents.indexOf(entry.agent)
      check(i>=0&&!seen.has(i))
      seen.add(i)
      providers[i]=entry.totalTokens
      reads[i]=entry.cacheReadTokens
    }
    check(validCounts(providers)&&sumCounts(providers)===row.totalTokens)
    check(validCounts(reads)&&sumCounts(reads)===row.cacheReadTokens&&reads.every((n,i)=>n<=providers[i]))
    days.set(date,{providers,reads})
  }
  check(sum === report.totals?.totalTokens)
  categories.forEach((key,i)=>{
    if (Object.hasOwn(report.totals,key)) check(report.totals[key] === sums[i])
  })
  return days
}

function calendar(days, year, includeCache) {
  const values = []
  const totals=[0,0,0]
  let total = 0, active = 0, longest = 0, streak = 0, peak = 0
  for (let t = Date.UTC(year,0,1); t < Date.UTC(year+1,0,1); t += 86400000) {
    const date = new Date(t).toISOString().slice(0,10)
    const day = days.get(date)
    const providers=day?day.providers.map((n,i)=>n-(includeCache?0:day.reads[i])):[0,0,0]
    providers.forEach((n,i)=>totals[i]+=n)
    const count=sumCounts(providers)
    values.push({date,count,providers})
    total += count
    if (count) active++
    streak = count ? streak + 1 : 0
    longest = Math.max(longest,streak)
    peak = Math.max(peak,count)
  }
  return {values,total,active,longest,peak,totals}
}
if (typeof module !== 'undefined') module.exports = {parseUsage,calendar,validCounts}
// Fixed order in the local report and in published [date, Claude, Codex, Gemini] rows.
const agents=['claude','codex','gemini']
const sumCounts=counts=>counts.reduce((sum,n)=>sum+n,0)
function validCounts(counts){
  return Array.isArray(counts)&&counts.length===agents.length&&
    counts.every(n=>Number.isSafeInteger(n)&&n>=0)&&Number.isSafeInteger(sumCounts(counts))
}
function validDate(date){
  return typeof date==='string'&&/^20\d\d-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&
    new Date(date).toISOString().startsWith(date)&&Date.parse(date)<=Date.now()+86400000
}
