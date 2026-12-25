const {randomBytes} = require('node:crypto')
const fs = require('node:fs')
const {spawnSync} = require('node:child_process')
process.chdir(__dirname)
function run(args, quiet=false) {
  const result = spawnSync('docker', args, {stdio:quiet?'ignore':'inherit'})
  return result.status === 0
}
if (!run(['info'],true) || !run(['compose','version'],true)) {
  console.error('Open Docker Desktop with Linux containers, wait for the engine to start, then run node start.cjs again.')
  process.exit(1)
}
if(!fs.existsSync('.env')) {
  const key=()=>randomBytes(32).toString('hex')
  fs.writeFileSync('.env','TOLL_PASSWORD='+key()+'\nTOLL_SESSION='+key()+'\n',{flag:'wx',mode:0o600})
}
const compose = ['compose','-f','compose.yaml']
if (process.argv[2]==='stop') process.exit(run([...compose,'stop']) ? 0 : 1)
if(!run([...compose,'up','--build','--wait','--wait-timeout','200'])) {
  console.error('Check docker compose ps and docker compose logs --tail 30 app. Keep database logs and secrets private.')
  process.exit(1)
}
async function check(){
  const origin='http://127.0.0.1:8000'
  const health=await (await fetch(origin+'/health')).json()
  const home=await fetch(origin+'/')
  const user=await fetch(origin+'/api/user')
  if(health.database!=='ok'||!home.ok||!(await home.text()).includes('id="root"')||user.status!==403||(await user.json()).error!=='Not logged in') throw Error('Unexpected response from local application')
  console.log('PASS: React HTML, Express, MySQL and signed-out session. Open http://localhost:8000')
}
check().catch(e=>{console.error(e.message);process.exitCode=1})
