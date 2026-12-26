// Cloudflare module Worker. Bind the D1 database as DB. Telegram signature validation and server-side channel membership checks.
// Versioned tables isolate this schema from earlier deployments.
const ORIGIN = 'https://rmerkulovv-creator.github.io';
const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS kubiki_players_v2 (
    uid TEXT PRIMARY KEY NOT NULL,
    nickname TEXT NOT NULL, nick_key TEXT NOT NULL UNIQUE,
    avatar TEXT, best INTEGER, role TEXT, building TEXT, scored_at INTEGER
  )`,
  'CREATE INDEX IF NOT EXISTS kubiki_top_v2 ON kubiki_players_v2(best DESC, scored_at, uid)',
  `CREATE TABLE IF NOT EXISTS kubiki_messages_v2 (
    id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL,
    message TEXT NOT NULL, sent INTEGER NOT NULL,
    FOREIGN KEY(uid) REFERENCES kubiki_players_v2(uid) ON DELETE CASCADE
  )`,
  'CREATE INDEX IF NOT EXISTS kubiki_user_chat_v2 ON kubiki_messages_v2(uid,sent DESC)'
];
let initialized;
async function prepare(db) {
  if(!initialized) {
    initialized=db.batch(SCHEMA.map(sql=>db.prepare(sql))).catch(error=>{
      initialized=undefined;
      throw error;
    });
  }
  await initialized;
}
class ClientError extends Error {
  constructor(status, message){ super(message); this.status=status; }
}
function check(valid, message='Некорректные данные.', status=400){
  if(!valid) throw new ClientError(status,message);
}
const bytes = text=>new TextEncoder().encode(text);
// https://core.telegram.org/bots/webapps#validating-data-for-third-party-use
const BOT_ID='9041991456';
const TELEGRAM_PUBLIC_KEY='e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
let verificationKey;
async function telegramKey(){
  if(!verificationKey) {
    const raw=Uint8Array.from(TELEGRAM_PUBLIC_KEY.match(/../g),part=>parseInt(part,16));
    verificationKey=await crypto.subtle.importKey('raw',raw,{name:'Ed25519'},false,['verify']);
  }
  return verificationKey;
}
async function authenticate(req){
  const init=req.headers.get('X-Telegram-Init-Data');
  const prompt='Открой игру заново через Telegram.';
  check(init && init.length<16384,prompt,401);
  const fields=new URLSearchParams(init);
  const encoded=fields.get('signature')||'';
  const keys=Array.from(fields.keys());
  check(/^[A-Za-z0-9_-]{86}(?:==)?$/.test(encoded) && new Set(keys).size===keys.length,prompt,401);
  fields.delete('hash');
  fields.delete('signature');
  fields.sort();
  const data=BOT_ID+':WebAppData\n'+Array.from(fields,([key,value])=>key+'='+value).join('\n');
  const binary=atob(encoded.slice(0,86).replace(/-/g,'+').replace(/_/g,'/')+'==');
  const signature=Uint8Array.from(binary,c=>c.charCodeAt(0));
  const ok=await crypto.subtle.verify({name:'Ed25519'},await telegramKey(),signature,bytes(data));
  check(ok,prompt,401);
  const age=Math.floor(Date.now()/1000)-Number(fields.get('auth_date'));
  check(Number.isSafeInteger(age)&&age>=-60&&age<=86400,prompt,401);
  let profile;
  try {profile=JSON.parse(fields.get('user'));} catch {}
  check(Number.isSafeInteger(profile?.id)&&profile.id>0&&!profile.is_bot,prompt,401);
  return String(profile.id);
}
async function requireSubscription(uid,env){
  const token=env.BOT_TOKEN;
  const channel=env.CHANNEL_ID;
  check(typeof token==='string' && token.startsWith(BOT_ID+':') && channel==='@mearistocrat','Проверка подписки пока не настроена.',503);
  let result;
  try {
    const response=await fetch('https://api.telegram.org/bot'+token+'/getChatMember',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({chat_id:channel,user_id:Number(uid)}),
      signal:AbortSignal.timeout(8000)
    });
    result=await response.json();
    if(!response.ok || !result.ok) throw new Error('Telegram unavailable');
  } catch {
    throw new ClientError(503,'Не удалось проверить подписку. Попробуй позже.');
  }
  const member=result.result;
  check(['creator','administrator','member'].includes(member?.status) ||
    (member?.status==='restricted' && member.is_member===true),
    'Подпишись на https://t.me/mearistocrat и открой игру заново.',403);
}
async function body(req, limit){
  check(req.headers.get('content-type')?.split(';')[0].trim()==='application/json','Нужен JSON.',415);
  const tooLarge='Слишком большой запрос.';
  check(Number(req.headers.get('content-length')||0)<=limit,tooLarge,413);
  const reader=req.body?.getReader();
  check(reader);
  const decoder=new TextDecoder();
  let total=0,text='';
  for(;;){
    const {value,done}=await reader.read();
    if(done) break;
    total+=value.byteLength;
    if(total>limit){await reader.cancel();throw new ClientError(413,tooLarge);}
    text+=decoder.decode(value,{stream:true});
  }
  let json;
  try{json=JSON.parse(text+decoder.decode());}catch{}
  check(json&&typeof json==='object'&&!Array.isArray(json));
  return json;
}
function validateImage(input){
  const error='Выбери JPEG, PNG или WebP до 180 КБ.';
  check(typeof input==='string',error);
  const parts=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(input);
  check(parts,error);
  let image;
  try{image=atob(parts[2]);}catch{}
  check(image && image.length<=180*1024,error);
  const valid={
    jpeg:image.startsWith('\xff\xd8\xff')&&image.endsWith('\xff\xd9'),
    png:image.startsWith('\x89PNG\r\n\x1a\n'),
    webp:image.startsWith('RIFF')&&image.slice(8,12)==='WEBP'
  };
  check(valid[parts[1]],error);
}
function tally({role,building,answers}){
  check(typeof role==='string'&&Object.hasOwn(QUESTIONS,role)&&['nov','okt','both'].includes(building));
  const bank=QUESTIONS[role];
  check(Array.isArray(answers)&&answers.length===Object.keys(bank).length,'Нужно пройти всю игру.');
  const used=new Set();
  let score=0;
  for(const entry of answers){
    const {q,choice}=entry||{};
    check(typeof q==='string'&&Object.hasOwn(bank,q)&&!used.has(q),'Проверь список вопросов.');
    check(Number.isInteger(choice)&&choice>=0&&choice<bank[q].length,'Некорректный ответ.');
    score+=bank[q][choice];
    used.add(q);
  }
  return score;
}
async function route(req,env){
  const path=new URL(req.url).pathname;
  const method=req.method;
  const db=env.DB;
  check(db,'Игра пока не настроена.',503);
  if(method==='GET' && path==='/api/health'){
    await prepare(db);
    await telegramKey();
    await db.batch([
      db.prepare('SELECT uid,nickname,avatar,best,role,building,scored_at FROM kubiki_players_v2 LIMIT 0'),
      db.prepare('SELECT id,uid,message,sent FROM kubiki_messages_v2 LIMIT 0')
    ]);
    return {ok:true,version:3,profiles:true,chat:true};
  }
  if(method==='GET' && path==='/api/leaderboard'){
    await prepare(db);
    const {results}=await db.prepare(`SELECT nickname,avatar,role,building,best AS score
      FROM kubiki_players_v2 WHERE best IS NOT NULL
      ORDER BY best DESC,scored_at,uid LIMIT 50`).all();
    return {items:results};
  }
  const uid=await authenticate(req);
  if(path!=='/api/delete') await requireSubscription(uid,env);
  const input=method==='POST'?await body(req,path==='/api/profile/avatar'?247000:10000):null;
  await prepare(db);
  const sql=(query,...args)=>db.prepare(query).bind(...args);
  const now=Date.now();
  const needProfile='Сначала выбери ник.';
  switch(method+' '+path){
    case 'GET /api/profile':
      return await sql('SELECT nickname,avatar,COALESCE(best,0) AS bestScore FROM kubiki_players_v2 WHERE uid=?',uid).first()||{nickname:'',bestScore:0,avatar:null};
    case 'POST /api/profile': {
      check(typeof input.nickname==='string');
      const nickname=input.nickname.normalize('NFC').trim().replace(/\s+/gu,' ');
      check(/^[\p{L}\p{N}_ -]{2,20}$/u.test(nickname),'Ник должен содержать от 2 до 20 символов.');
      const nickKey=nickname.toLowerCase();
      const saved=await sql(`INSERT INTO kubiki_players_v2(uid,nickname,nick_key) VALUES (?,?,?)
        ON CONFLICT(uid) DO NOTHING ON CONFLICT(nick_key) DO NOTHING`,uid,nickname,nickKey).run();
      if(!saved.meta.changes){
        const prev=await sql('SELECT nickname FROM kubiki_players_v2 WHERE uid=?',uid).first();
        check(prev?.nickname===nickname,prev?'Профиль уже создан. Открой игру заново.':'Этот ник уже занят.',409);
      }
      return {nickname};
    }
    case 'POST /api/profile/avatar':{
      validateImage(input.avatar);
      const updated=await sql('UPDATE kubiki_players_v2 SET avatar=? WHERE uid=?',input.avatar,uid).run();
      check(updated.meta.changes,needProfile,409);
      return {ok:true};
    }
    case 'POST /api/submit': {
      const score=tally(input);
      const [updated,player]=await db.batch([
        sql(`UPDATE kubiki_players_v2 SET best=?,role=?,building=?,scored_at=?
          WHERE uid=? AND (best IS NULL OR best<?)`,score,input.role,input.building,now,uid,score),
        sql('SELECT best FROM kubiki_players_v2 WHERE uid=?',uid)
      ]);
      check(player.results.length,needProfile,409);
      return {score,personalBest:updated.meta.changes>0,bestScore:player.results[0].best};
    }
    case 'GET /api/chat': {
      const {results}=await db.prepare(`SELECT m.id,p.nickname,m.message,m.sent AS created_at
        FROM kubiki_messages_v2 m JOIN kubiki_players_v2 p ON p.uid=m.uid
        ORDER BY m.id DESC LIMIT 50`).all();
      return {items:results.reverse()};
    }
    case 'POST /api/chat': {
      check(typeof input.message==='string');
      const message=input.message.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,'').trim();
      check(message && [...message].length<=500,'Напиши от 1 до 500 символов.');
      const [sent]=await db.batch([
        sql(`INSERT INTO kubiki_messages_v2(uid,message,sent)
          SELECT uid,?,? FROM kubiki_players_v2 WHERE uid=?
          AND NOT EXISTS (SELECT 1 FROM kubiki_messages_v2 WHERE uid=? AND sent>?)`,
          message,now,uid,uid,now-2000),
        sql('DELETE FROM kubiki_messages_v2 WHERE id <= (SELECT MAX(id) FROM kubiki_messages_v2)-?',1000)
      ]);
      if(!sent.meta.changes){
        check(await sql('SELECT 1 FROM kubiki_players_v2 WHERE uid=?',uid).first(),needProfile,409);
        throw new ClientError(429,'Подожди пару секунд перед следующим сообщением.');
      }
      return {ok:true};
    }
    case 'POST /api/delete':
      await db.batch([sql('DELETE FROM kubiki_messages_v2 WHERE uid=?',uid),sql('DELETE FROM kubiki_players_v2 WHERE uid=?',uid)]);
      return {ok:true};
    default:throw new ClientError(404,'Раздел не найден.');
  }
}
export default {
  async fetch(req,env){
    const headers={
      'Access-Control-Allow-Origin':ORIGIN,
      'Access-Control-Allow-Headers':'Content-Type, X-Telegram-Init-Data',
      'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
      'Access-Control-Max-Age':'3600',
      'Cache-Control':'no-store',
      'X-Content-Type-Options':'nosniff'
    };
    try{
      const origin=req.headers.get('Origin');
      check(!origin||origin===ORIGIN,'Недоступно.',403);
      if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
      check(['GET','POST'].includes(req.method),'Метод не поддерживается.',405);
      const result=await route(req,env);
      return Response.json(result,{headers});
    }catch(error){
      if(error instanceof ClientError) return Response.json({error:error.message},{status:error.status,headers});
      console.error('kubiki-api: request unavailable',req.method,error.name);
      return Response.json({error:'Сервис временно недоступен. Попробуй позже.'},{status:503,headers});
    }
  }
};

const QUESTIONS = {
  "student": {
    "Последняя пара перед праздниками": [
      15,
      12,
      -5
    ],
    "Тайный Санта пошёл не по плану": [
      8,
      15,
      -4
    ],
    "Срочно нужна помощь с оформлением": [
      12,
      15,
      -6
    ],
    "Проект стал новогодним": [
      12,
      -5,
      15
    ],
    "Каникулы уже машут рукой": [
      15,
      10,
      -8
    ],
    "Потерянный конспект": [
      12,
      -7,
      15
    ],
    "Новогодний квиз": [
      10,
      15,
      -4
    ],
    "Снежный коллапс": [
      12,
      -6,
      15
    ],
    "Подарок преподавателю": [
      15,
      -5,
      12
    ],
    "Последний день года": [
      15,
      12,
      -8
    ]
  },
  "staff": {
    "Праздник через час": [
      12,
      15,
      -7
    ],
    "Куда делась коробка с подарками?": [
      15,
      12,
      -8
    ],
    "Гирлянда решила устроить выходной": [
      15,
      12,
      -10
    ],
    "Список задач растёт": [
      15,
      12,
      -6
    ],
    "Финальный аккорд": [
      15,
      5,
      12
    ],
    "Неожиданный гость": [
      15,
      -8,
      12
    ],
    "Потерянный реквизит": [
      12,
      15,
      -8
    ],
    "Перерыв для команды": [
      15,
      -8,
      12
    ],
    "Обратная связь": [
      12,
      -5,
      15
    ],
    "Последний рабочий день": [
      15,
      -8,
      12
    ]
  },
  "admin": {
    "Два корпуса — один праздник": [
      18,
      14,
      -7
    ],
    "План меняется на ходу": [
      18,
      15,
      -8
    ],
    "Кто отвечает за музыку?": [
      15,
      18,
      -8
    ],
    "Нужно учесть всех": [
      18,
      15,
      -7
    ],
    "Праздник удался. Что дальше?": [
      15,
      12,
      18
    ],
    "Ограниченный бюджет": [
      18,
      -8,
      15
    ],
    "Пересечение расписаний": [
      15,
      -8,
      18
    ],
    "Безопасность мероприятия": [
      18,
      -10,
      15
    ],
    "Команда спорит": [
      15,
      -6,
      18
    ],
    "Итоги года": [
      18,
      5,
      15
    ]
  }
};
