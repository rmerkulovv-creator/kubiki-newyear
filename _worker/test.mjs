import {DatabaseSync} from 'node:sqlite';
import {generateKeyPairSync,sign as signMessage} from 'node:crypto';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import production from './worker.mjs';

// Replace only the verification key in the in-memory test copy. Production has no test mode.
const source=readFileSync(new URL('./worker.mjs',import.meta.url),'utf8');
const {privateKey,publicKey}=generateKeyPairSync('ed25519');
const publicHex=Buffer.from(publicKey.export({format:'jwk'}).x,'base64url').toString('hex');
const testSource=source.replace(/const TELEGRAM_PUBLIC_KEY='[0-9a-f]{64}'/,"const TELEGRAM_PUBLIC_KEY='"+publicHex+"'");
const worker=(await import('data:text/javascript;base64,'+Buffer.from(testSource).toString('base64'))).default;

// Exercise the same prepared statements as D1 with a clean in-memory SQLite database.
const db=new DatabaseSync(':memory:');
db.exec('PRAGMA foreign_keys = ON');
const DB={
  prepare(text){
    const args=[];
    const query={
      bind(...values){args.push(...values);return query;},
      all(){return {results:db.prepare(text).all(...args)};},
      first(){return db.prepare(text).get(...args);},
      run(){return {meta:db.prepare(text).run(...args)};},
      execute(){return text.trimStart().startsWith('SELECT')?query.all():query.run();}
    };
    return query;
  },
  async batch(items){
    db.exec('BEGIN');
    try{const results=items.map(q=>q.execute());db.exec('COMMIT');return results;}
    catch(e){db.exec('ROLLBACK');throw e;}
  }
};
const env={DB,BOT_TOKEN:'9041991456:test',CHANNEL_ID:'@mearistocrat',ADMIN_ID:'111111'};
let status='member';
globalThis.fetch=async(_,options)=>Response.json({ok:true,result:{status,user:{id:JSON.parse(options.body).user_id}}});
const origin='https://rmerkulovv-creator.github.io';
function sign(id,time=Math.floor(Date.now()/1000),botId='9041991456'){
  const fields={auth_date:time,query_id:'test',user:JSON.stringify({id,first_name:'Тест + 1'})};
  const text=Object.entries(fields).map(([k,v])=>k+'='+v).join('\n');
  fields.signature=signMessage(null,Buffer.from(botId+':WebAppData\n'+text),privateKey).toString('base64url');
  fields.hash='a'.repeat(64);
  return new URLSearchParams(Object.entries(fields).reverse()).toString();
}
const alice=sign(111111),bob=sign(222222);
async function call(path,auth,payload,status=200,from=origin){
  const headers={'Content-Type':'application/json',Origin:from};
  if(auth)headers['X-Telegram-Init-Data']=auth;
  const req=new Request('https://test.invalid/api/'+path,{method:payload?'POST':'GET',headers,body:JSON.stringify(payload)});
  const res=await worker.fetch(req,env);
  const out=await res.json();
  assert.equal(res.status,status,path+' '+JSON.stringify(out).slice(0,200));
  assert.equal(res.headers.get('Access-Control-Allow-Origin'),origin);
  return out;
}
const pre=await worker.fetch(new Request('https://test.invalid/api/chat',{method:'OPTIONS',headers:{Origin:origin}}),env);
assert.equal(pre.status,204);
assert.equal((await production.fetch(new Request('https://test.invalid/api/profile',{headers:{'X-Telegram-Init-Data':alice}}),env)).status,401);
assert.equal((await call('health')).chat,true);
await call('profile',sign(123,undefined,'12345'),undefined,401);
await call('profile',alice.replace('signature=', 'missing='),undefined,401);
await call('profile',alice.replace(/signature=[^&]+/,'signature=%%%'),undefined,401);
assert.deepEqual((await call('chat',alice)).items,[]);
await call('profile',null,undefined,401);
await call('profile',sign(1,1),undefined,401);
await call('profile',alice+'&user=bad',undefined,401);
await call('profile',alice.replace('111111','999999'),undefined,401);
await call('profile',alice,undefined,403,'https://example.org');
assert.equal((await call('profile',alice)).nickname,'');
await call('chat',alice,{message:'нет профиля'},409);
await call('profile',alice,{nickname:'<1>'},400);
await call('profile',alice,{nickname:'Алиса'});
await call('profile',alice,{nickname:'Алиса'});
await call('profile',bob,{nickname:'алиса'},409);
await call('profile',bob,{nickname:'Борис'});
await call('profile/avatar',alice,{avatar:'data:image/png;base64,AAAA'},400);
const avatar='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M/wHwAF/gL+X2NDWQAAAABJRU5ErkJggg==';
await call('profile/avatar',alice,{avatar});
assert.equal((await call('profile',alice)).avatar,avatar);
await call('chat',alice,{message:' '.repeat(5)},400);
await call('chat',bob,{message:'x'.repeat(501)},400);
await call('chat',alice,{message:'Привет!',nickname:'Борис'});
await call('chat',alice,{message:'Спам'},429);
await call('chat',bob,{message:'С Новым годом!'});
const log=(await call('chat',bob)).items;
assert.deepEqual(log.map(m=>m.nickname),['Алиса','Борис']);
assert.equal(log[0].message,'Привет!');
assert.equal('uid' in log[0],false);
const bank=JSON.parse(source.split('const QUESTIONS = ')[1].trim().slice(0,-1));
for(const [role,questions] of Object.entries(bank)){
  const answers=Object.entries(questions).map(([q,pts])=>({q,choice:pts.indexOf(Math.max(...pts))}));
  const round={role,building:'okt',score:99999,answers,nickname:'Подмена'};
  await call('submit',alice,{...round,answers:answers.slice(0,9)},400);
  await call('submit',alice,{...round,answers:Array(10).fill(answers[0])},400);
  await call('submit',alice,{...round,building:'unknown'},400);
  const res=await call('submit',alice,round);
  assert.equal(res.score,role==='admin'?180:150);
  assert.equal((await call('submit',alice,round)).personalBest,false);
  await call('submit',alice,{...round,answers:answers.map(a=>({...a,choice:1}))});
  assert.equal((await call('profile',alice)).bestScore,res.score);
}
const top=await call('leaderboard');
assert.deepEqual(top.items,[{nickname:'Алиса',avatar,role:'admin',building:'okt',score:180}]);
const action=(auth,op,data={},code=200)=>call('season',auth,{op,...data},code);
status='left';
await call('season',alice,undefined,403);
status='member';
await action(alice,'gift');
await action(alice,'gift',{},409);
await action(alice,'buy',{id:0});
await action(alice,'buy',{id:0},409);
await action(alice,'buy',{id:4},409);
await action(alice,'spin');
await action(alice,'spin',{},409);
await action(alice,'egg',{id:2});
await action(alice,'egg',{id:2},409);
await action(alice,'team',{team:'ИС-21'});
await action(alice,'mail',{nick:'Борис',body:'Ура!'});
await action(alice,'duel',{nick:'Борис'});
const b=await call('season',bob);
assert.equal(b.teams[0].score,180);
assert.equal(b.letters[0].body,'Ура!');
await action(bob,'report',{id:b.letters[0].id});
await action(bob,'announce',{note:'Нет'},403);
await action(alice,'offer',{code:'test',note:'Тест',source:'https://example.org',expires:'2030-01-01'});
const {id,puzzle}=b.matches[0];
const response={id,answers:puzzle.map(([a,b,c])=>a*b+c)};
await action(bob,'answer',response);
await action(bob,'answer',response,409);
await action(alice,'answer',response);
const a=await call('season',alice);
const vm=await import('node:vm');
const box={};
const ctx=vm.createContext({document:{getElementById:()=>box,querySelector:()=>box,addEventListener(){}},location:{hostname:'localhost'},Audio:class{},matchMedia:()=>({}),setInterval(){},URLSearchParams,fixture:a});
const html=readFileSync('index.html','utf8');
vm.runInContext(html.split('<script>')[2].split('</script>')[0],ctx);
vm.runInContext(readFileSync('season.js','utf8'),ctx);
vm.runInContext("user={nickname:'Алиса',season:2};seasonData=fixture;home();profile();for(section of ['menu',...Object.keys(modes)]){renderSeason();if(!document.getElementById().innerHTML)throw Error(section)}",ctx);
console.log('PASS · rendering season screens');
assert.equal(a.reports.length,1);
assert.equal(a.matches[0].theirs,5);
assert.equal(a.me.rounds,9);
assert(a.offers.some(o=>o.code==='test'));
assert.equal(db.prepare('SELECT count(*) n FROM offers').get().n,5);
await call('admin/stats',bob,undefined,403);
await call('admin/stats?page=-1',alice,undefined,400);
const stats=await call('admin/stats',alice);
assert.equal(stats.summary.total,2);
assert.equal(stats.summary.played,1);
assert.equal(stats.summary.fresh,2);
assert.equal(stats.items[0].visits,1);
assert(!('uid' in stats.items[0]));
assert.equal((await call('admin/stats?page=1',alice)).items.length,0);
db.exec("DELETE FROM player_activity WHERE uid='222222'");
await call('profile',bob);
assert.equal((await call('admin/stats',alice)).items[1].joined,null);
console.log('PASS · admin only, totals, pagination, legacy profiles, imported offers');
await action(alice,'mute',{nick:'Борис'});
await call('chat',bob,undefined,403);
await action(alice,'allow',{nick:'Борис'});
console.log('PASS · membership, season, shop, duels, mail, teams, moderation');
await call('delete',alice,{});
assert.equal(db.prepare('SELECT COUNT(*) n FROM player_activity').get().n,1);
assert.equal((await call('profile',alice)).nickname,'');
assert.equal((await call('profile',bob)).nickname,'Борис');
assert.deepEqual((await call('leaderboard')).items,[]);
assert.deepEqual((await call('chat',bob)).items.map(m=>m.nickname),['Борис']);
console.log('PASS · schema, Telegram, profile, avatar, chat, rate limit, scoring, leaderboard, deletion');
