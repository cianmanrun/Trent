// Fixed read-only endpoint. Never accept a table, destination or credentials from a request.
const url = Deno.env.get('SUPABASE_URL') + '/rest/v1/trent_config_v1?select=revision,git_commit&limit=1'
const key = Deno.env.get('SUPABASE_ANON_KEY')!
const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Cache-Control': 'no-store',
  'Content-Type': 'application/json',
  'X-Content-Type-Options': 'nosniff',
}
type Head = {revision:number,git_commit:string}
let last: Promise<Head> | undefined
let expires = 0
function head() {
  if (!last || Date.now() > expires) {
    expires = Date.now() + 620
    last = fetch(url, {
      headers: {apikey:key, Authorization:'Bearer '+key},
      signal:AbortSignal.timeout(3500),
    }).then(async response => {
      if (!response.ok) throw Error('unavailable')
      const [row] = await response.json()
      if (!Number.isSafeInteger(row.revision) || !/^[0-9a-f]{40}$/.test(row.git_commit)) throw Error('invalid')
      return {revision:row.revision,git_commit:row.git_commit}
    })
  }
  return last
}
Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null,{status:204,headers})
  if (request.method !== 'GET') return new Response(null,{status:405,headers})
  const after = new URL(request.url).searchParams.get('after') ?? '0'
  if (!/^\d{1,10}$/.test(after)) return new Response(null,{status:400,headers})
  const deadline = Date.now()+42000
  try {
    do {
      const row = await head()
      if (row.revision > Number(after)) return Response.json(row,{headers})
      await new Promise(resolve=>setTimeout(resolve,750))
    } while (Date.now()<deadline && !request.signal.aborted)
    return new Response(null,{status:204,headers})
  } catch {
    return new Response(null,{status:503,headers})
  }
})
