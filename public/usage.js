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
    check(typeof date === 'string' && /^20\d\d-\d\d-\d\d$/.test(date) && Number.isFinite(Date.parse(date)))
    check(new Date(date).toISOString().startsWith(date) && !days.has(date))
    check(Date.parse(date) <= Date.now() + 86400000)
    const parts = categories.map(key=>row[key])
    check(parts.every(n => Number.isSafeInteger(n) && n >= 0))
    parts.forEach((n,i)=>sums[i]+=n)
    check(parts.reduce((a,b)=>a+b) === row.totalTokens)
    sum += row.totalTokens
    check(Number.isSafeInteger(sum))
    days.set(date, {total:row.totalTokens, cached:row.cacheReadTokens})
  }
  check(sum === report.totals?.totalTokens)
  categories.forEach((key,i)=>{
    if (Object.hasOwn(report.totals,key)) check(report.totals[key] === sums[i])
  })
  return days
}

function calendar(days, year, includeCache) {
  const values = []
  let total = 0, active = 0, longest = 0, streak = 0, peak = 0
  for (let t = Date.UTC(year,0,1); t < Date.UTC(year+1,0,1); t += 86400000) {
    const date = new Date(t).toISOString().slice(0,10)
    const day = days.get(date)
    const count = day ? day.total - (includeCache ? 0 : day.cached) : 0
    values.push({date,count})
    total += count
    if (count) active++
    streak = count ? streak + 1 : 0
    longest = Math.max(longest,streak)
    peak = Math.max(peak,count)
  }
  return {values,total,active,longest,peak}
}
if (typeof module !== 'undefined') module.exports = {parseUsage,calendar}
