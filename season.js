// Season 2, loaded after the main game's helpers.
const modes={daily:'Подарки',duel:'Дуэли',mail:'Почта',shop:'Магазин',team:'Группы',badges:'Достижения',promo:'Промокоды',recap:'Итоги года',admin:'Управление'};
const goods=['Полярник','Лунный свет','Мандариновый магнат','Северное сияние','Звезда сессии','Легенда колледжа'];
const colors=['#09afcb','#9272ec','#ff8925','#0ab68b','#ee588d','#d6a11b'];
const music=new Audio();
music.loop=true;music.volume=.28;
let seasonData,section='menu',busy=false;
const wheel=(mini=false)=>'<div class="disc">'+(mini?'':[10,30,15,50,20,40,25,75].map((n,i)=>'<i style="--r:'+(22.5+i*45)+'deg">'+n+'</i>').join(''))+'</div>';
function countdown(){
 const t=Math.ceil((Date.parse('2027-01-01T00:00:00+10:00')-Date.now())/60000);
 return t>0?'До 2027 · '+Math.floor(t/1440)+' д '+Math.floor(t%1440/60)+' ч '+t%60+' мин':'С Новым 2027 годом!';
}
setInterval(()=>{if($('clock2'))$('clock2').textContent=countdown()},30000);
function seasonTile(){
 return '<button class="night" data-go="season"><b>MONNCLARE / 2.0</b><h2>Зимний сезон ↗</h2><small id="clock2">'+countdown()+'</small>'+wheel(true)+'</button>';
}
screens.season=()=>'<div id="seasonContent" class="stack">Загружаем сезон…</div>';
const sbtn=(label,op,id='',off=false)=>'<button class="btn" data-op="'+op+'" data-id="'+clean(id)+'" '+(off?'disabled':'')+'>'+label+'</button>';
const input2=(id,hint,max=20,type='text')=>'<input type="'+type+'" id="s_'+id+'" maxlength="'+max+'" aria-label="'+hint+'" placeholder="'+hint+'">';
const panel2=html=>'<div class="panel stack">'+html+'</div>';
const line2=html=>'<div class="seasonLine">'+html+'</div>';
const nick2=()=>input2('nick','Ник игрока');
const home2=()=>'<button class="link" data-op="open" data-id="menu">Все разделы</button>';
function badges2(s){
 const m=s.me,w=s.matches.filter(d=>d.mine!=null&&d.theirs!=null&&d.mine>d.theirs).length;
 return [['Первый снег','Забери подарок',m.gifts],['Три дня зимы','Открой 3 подарка',m.gifts>=3],['За неделю','7 подарков',m.gifts>=7],['На удачу','Крути колесо',m.spins],['Фортуна','3 вращения',m.spins>=3],['Счастливчик','7 вращений',m.spins>=7],['Копилка','Накопи 50 MC',m.peak>=50],['Казначей','Накопи 150 MC',m.peak>=150],['Первый стиль','Купи рамку',m.owned],['Коллекционер','Собери 3 рамки',m.owned.toString(2).split('1').length>3],['Кутюрье','Собери все рамки',m.owned===63],['Свои','Выбери группу',m.team],['Почтальон','Отправь письмо',s.sent],['Тайный Санта','Отправь 3 письма',s.sent>=3],['Вам письмо','Получи поздравление',s.letters.length],['На старт','Сыграй дуэль',s.matches.some(d=>d.mine!=null)],['Чемпион','Выиграй дуэль',w],['Хет-трик','3 победы за 30 дуэлей',w>=3],['Разминка','Пройди викторину',s.best!=null],['Знаток','Набери 100 очков',s.best>=100],['Отличник','Набери 150 очков',s.best>=150],['Идеальный зачёт','180 очков',s.best>=180],['Марафон','5 игр в 2.0',m.rounds>=5],['Следопыт','Найди скрытый символ',m.eggs],['Все тайны','Найди 3 символа',m.eggs===7]];
}
async function loadSeason(){
 const box=$('seasonContent');
 try{
  const s=await request('season');
  if(!box?.isConnected)return;
  seasonData=s;user.wear=s.me.wear; $('user').innerHTML=avatar(user);renderSeason();
 }catch(e){if(box?.isConnected)box.innerHTML=heading('Сезон 2.0')+panel2(clean(e.message)+sbtn('Повторить','retry'))}
}
function coupon(o,admin){
 const [title,...rest]=o.note.split(' | ');
 const domain=o.source.split('/')[2];
 const source=domain==='promokody-na-edu.ru'?'Каталог скидок':domain==='www.litres.ru'?'Страница автора':['www.letu.ru','goldapple.ru'].includes(domain)?'Сайт магазина':'Источник';
 const end=o.code==='СТАРТ'&&domain==='goldapple.ru'&&o.expires==='2027-01-10'?'Срок не указан':'До '+o.expires.split('-').reverse().join('.');
 return '<article class="panel stack ticket"><h2>'+clean(title)+'</h2>'+
 (rest.length?'<p>'+clean(rest.join(' | '))+'</p>':'')+
 '<button class="tear" data-op="copy" data-id="'+clean(o.code)+'"><strong>'+clean(o.code)+'</strong><span>Копировать</span></button>'+
 '<div class="line"><small>'+clean(end)+'</small><a target="_blank" rel="noopener noreferrer" href="'+clean(o.source)+'">'+source+' ↗</a></div>'+
 (admin?sbtn('Убрать','drop',o.code):'')+'</article>';
}
const localDate=t=>t?new Date(t).toLocaleString('ru-RU',{timeZone:'Asia/Vladivostok',day:'2-digit',month:'2-digit',year:'2-digit',hour:'2-digit',minute:'2-digit'}):'—';
async function showStats(page=0){
 const box=$('stats2');if(!box)return;
 box.innerHTML='<small>Загружаем статистику…</small>';
 try{
  const {summary:v,items}=await request('admin/stats?page='+page);
  if(!box.isConnected)return;
  const cells=[[v.fresh,'Новых сегодня'],[v.week,'Новых за 7 дней'],[v.active,'Заходили сегодня'],[v.recent,'Заходили за 5 мин'],[v.played,'С рекордом'],[v.rounds,'Игр в 2.0']];
  box.innerHTML='<div class="night stack"><b>ИГРОКИ · ВЛАДИВОСТОК</b><strong>'+v.total+' профилей</strong><div class="metrics">'+cells.map(([n,t])=>'<div><h2>'+n+'</h2><small>'+t+'</small></div>').join('')+'</div></div>'+
  panel2('<div class="line"><h2>Регистрации</h2><button class="link" data-op="stats" data-id="0">Обновить</button></div><small>Сначала новые. Вход — загрузка профиля, максимум раз в минуту. Даты и время местные.</small>'+
  (items.map(p=>line2('<div class="line"><b>'+clean(p.nickname)+'</b><small>'+clean(p.team||'Без группы')+'</small></div><small>'+(p.joined?'Регистрация · '+localDate(p.joined):'До начала учёта')+'<br>Последний вход · '+localDate(p.seen)+'<br>Входов · '+p.visits+'　Игр · '+p.rounds+'　Рекорд · '+(p.best??'—')+'</small>')).join('')||'Пока пусто')+
  '<div class="line">'+(page?sbtn('Назад','stats',page-1):'')+((page+1)*20<v.total?sbtn('Дальше','stats',page+1):'')+'</div>');
 }catch(e){if(box.isConnected)box.innerHTML=panel2(clean(e.message)+sbtn('Обновить','stats',0))}
}

function renderSeason(){
 const box=$('seasonContent');if(!box)return;
 const s=seasonData,m=s.me,list=badges2(s),count=list.filter(v=>v[2]).length;
 const egg=id=>m.eggs&id?'':'<button aria-label="Секрет" data-op="egg" data-id="'+id+'">✧</button>';
 let html=heading(modes[section]||'Зимний сезон','home',section==='menu'?'':home2());
 const balance='<b>◈ '+m.coins+' MC</b>';
 if(section==='menu'){
 html+='<div class="night stack"><div class="line">'+balance+egg(1)+'<button data-op="music">'+(music.paused?'♫ Включить':'Ⅱ Пауза')+'</button></div><h2>'+clean(user.nickname)+'</h2><p>'+count+' / 25 достижений · '+clean(m.team||'Без группы')+'</p>'+
 (s.note?'<p>'+clean(s.note)+'</p>':'')+sbtn(m.gift!==s.day?'Забрать подарок · +25 MC':m.spin!==s.day?'Крутить колесо':'Награды дня','open','daily')+'</div>';
 const labels=['Колесо и бонус','5 примеров','Писем · '+s.letters.length,'Рамки и титулы','Командный зачёт','Открыто · '+count,'Скидки и акции','Карточка и диплом','Жалобы и новости'];
 html+='<div class="sgrid">'+Object.entries(modes).map(([id,name],i)=>id==='admin'&&!s.admin?'':'<button class="panel" data-op="open" data-id="'+id+'"><em>'+['🎁','⚔️','💌','💎','🎓','🏆','🎟️','❄️','⚙️'][i]+'</em><strong>'+name+'</strong><small>'+labels[i]+'</small></button>').join('')+'</div><small>MONN Coins — игровые монеты без вывода и покупки. Ищи три символа ✧ в разделах сезона.</small>';
 }
 if(section==='daily')html+=panel2('<div class="line">'+balance+'<small>Владивосток · 00:00</small></div>'+sbtn(m.gift===s.day?'Подарок получен':'Получить 25 MC','gift','',m.gift===s.day)+'<div class="pointer">▼</div>'+wheel()+sbtn(m.spin===s.day?'Следующий шанс завтра':'Крутить бесплатно','spin','',m.spin===s.day)+'<small>Каждый день — подарок и одно вращение. Монеты не влияют на рейтинг.</small>');
 if(section==='shop')html+='<div class="line">'+balance+egg(2)+'</div><div class="sgrid">'+goods.map((g,i)=>{
 const owned=m.owned&(1<<i),active=m.wear===1<<i;
 return panel2('<div style="text-align:center">'+avatar({...user,wear:1<<i})+'</div><strong>'+g+'</strong>'+sbtn(active?'Надето':owned?'Надеть':s.prices[i]+' MC',owned?'wear':'buy',i,active||(!owned&&m.coins<s.prices[i])));
 }).join('')+'</div><small>Рамка и титул для твоего профиля</small>';
 if(section==='team')html+=panel2((m.team?'<h2>'+clean(m.team)+'</h2>':input2('team','Группа, например ИС-21',16)+sbtn('Вступить навсегда','team'))+'<small>Сумма личных рекордов участников группы. Выбор группы однократный.</small>'+ (s.teams.map((t,i)=>line2((i+1)+'. '+clean(t.team)+' · '+t.n+' чел. <b>'+t.score+' очк.</b>')).join('')||'Пока нет результатов'));
 if(section==='mail')html+=panel2(nick2()+input2('body','Твоё поздравление',200)+sbtn('Отправить','mail')+'<small>Одно письмо в 30 секунд. Жалоба скроет письмо и передаст его модератору.</small>')+panel2('<h2>Входящие</h2>'+(s.letters.map(l=>line2('<b>'+clean(l.nickname)+'</b><p>'+clean(l.body)+'</p>'+sbtn('Пожаловаться','report',l.id))).join('')||'Пока нет писем'));
 if(section==='duel')html+=panel2(nick2()+sbtn('Вызвать на дуэль','duel')+'<small>Одинаковые примеры, одна попытка. У каждого 24 часа с момента вызова. Побеждает тот, у кого больше верных ответов.</small>')+s.matches.map(d=>panel2('<h2>Ты × '+clean(d.nick)+'</h2>'+(d.mine==null?d.puzzle.map(([a,b,c],i)=>'<label>'+a+' × '+b+' + '+c+' = '+input2(d.id+'_'+i,a+' × '+b+' + '+c+' = ?',4,'number')+'</label>').join('')+sbtn('Сдать ответы','answer',d.id):d.theirs==null?'Твой счёт '+d.mine+'/5 · Ждём соперника':(d.mine>d.theirs?'Победа':d.mine===d.theirs?'Ничья':'Поражение')+' · '+d.mine+' — '+d.theirs))).join('');
 if(section==='badges')html+='<div class="line"><b>'+count+' из 25</b>'+egg(4)+'</div><div class="sgrid">'+list.map(([name,hint,on])=>'<div class="panel '+(on?'earned':'locked')+'">'+(on?'🏅':'◇')+'<strong>'+name+'</strong><small>'+hint+'</small></div>').join('')+'</div>';
 if(section==='promo')html+='<div class="night"><b>MONNCLARE / ВЫГОДА</b><h2>Скидки на зиму</h2><small>Публичные коды. Проверь скидку в корзине до оплаты. Доступность зависит от города, аккаунта и товаров.</small></div>'+(s.offers.map(o=>coupon(o,s.admin)).join('')||panel2('Сейчас активных промокодов нет.'));
 if(section==='recap')html+='<div class="night stack"><b>MONNCLARE / 2027</b><h2>'+clean(user.nickname)+'</h2><strong>'+(s.best??0)+' очк.</strong><p>'+count+' достижений · '+m.gifts+' подарков · '+m.rounds+' игр в 2.0</p>'+sbtn('Сохранить итоги','save')+(s.best!=null?sbtn(s.leader?'Диплом лидера':'Диплом участника','diploma'):'Пройди викторину, чтобы получить диплом.')+'</div>';
 if(section==='admin'&&s.admin)html+='<div id="stats2" class="stack"></div>'+panel2(nick2()+sbtn('Ограничить','mute')+sbtn('Снять ограничение','allow')+sbtn('Начислить 25 MC','award'))+panel2(input2('note','Новость или условия акции',150)+sbtn('Опубликовать новость','announce')+input2('code','Промокод',32)+input2('source','Источник https://…',300)+input2('expires','Действует до',10,'date')+sbtn('Добавить предложение','offer'))+panel2('<h2>Жалобы</h2>'+s.reports.map(l=>line2(clean(l.nickname)+' · '+clean(l.body)+sbtn('Удалить письмо','remove',l.id))).join(''));
 box.innerHTML=html+(section==='menu'?'':home2());
 if(section==='admin'&&s.admin)showStats();
}

function saveSeason(diploma){
 const c=document.createElement('canvas'),ctx=c.getContext('2d'),s=seasonData;
 c.width=1080;c.height=1350;
 const bg=ctx.createLinearGradient(0,0,1080,1350);
 bg.addColorStop(0,'#061124');bg.addColorStop(.6,'#133b79');bg.addColorStop(1,'#080e24');ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
 ctx.strokeStyle='#efcf8e';ctx.strokeRect(45,45,990,1260);ctx.textAlign='center';
 function line(t,y,n,color='#fff'){ctx.fillStyle=color;ctx.font='bold '+n+'px sans-serif';ctx.fillText(t,540,y,900)}
 line('MONNCLARE   ×   ДВКУБИКИ',170,38,'#efcf8e');line('❄',390,155);
 line(diploma?(s.leader?'ЛИДЕР РЕЙТИНГА':'ДИПЛОМ УЧАСТНИКА'):'МОЯ ЗИМА',520,62);
 line(user.nickname,690,88,'#efcf8e');line('Новогодний переполох',815,44);
 line('Рекорд · '+(s.best??0)+' очк.',910,48);
 line('Достижения · '+badges2(s).filter(a=>a[2]).length+' / 25',990,38);
 line('ЗИМА   2026  /  2027',1190,38,'#efcf8e');
 c.toBlob(async blob=>{
 const file=new File([blob],'MONNCLARE-2027.png',{type:'image/png'});
 if(navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file]});return}catch(e){if(e.name==='AbortError')return}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 });
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-op]');if(!b||busy||b.disabled)return;
 const {op,id}=b.dataset;
 if(op==='stats'){b.disabled=true;await showStats(Number(id));$('stats2')?.scrollIntoView();return}
 if(op==='copy'){
  try{await navigator.clipboard.writeText(id);b.querySelector('span').textContent='Скопировано ✓'}
  catch{window.prompt('Скопируй промокод',id)}return;
 }
 if(op==='open'){section=id;renderSeason();window.scrollTo(0,0);return}
 if(op==='retry')return loadSeason();
 if(op==='save'||op==='diploma')return saveSeason(op==='diploma');
 if(op==='music'){
  if(!music.src)music.src='assets/winter.mp3';
  try{if(music.paused)await music.play();else music.pause();renderSeason()}catch{toast('Музыка недоступна')}return;
 }
 const payload={op,id:Number(id)};
 const val=key=>$('s_'+key)?.value.trim();
 for(const k of ['nick','team','body','note','source','expires','code'])if(val(k)!=null)payload[k]=val(k);
 if(op==='drop')payload.code=id;
 if(op==='answer'){
  const values=Array.from({length:5},(_,i)=>val(id+'_'+i));
  if(values.some(v=>!v))return toast('Ответь на все пять вопросов');
  payload.answers=values.map(Number);
 }
 if(['team','mute','award','remove'].includes(op)&&!confirm(b.textContent+' · '+(payload.nick||payload.team||id)+'?'))return;
 busy=true;b.disabled=true;
 try{
  const result=await request('season',payload);
  if(op==='spin'&&b.isConnected){
   document.querySelector('#seasonContent .disc').style.transform='rotate('+(1800-result.slot*45-22.5)+'deg)';
   await new Promise(resolve=>setTimeout(resolve,2450));
  }
  if(b.isConnected){
   await loadSeason();toast(result.amount?'+'+result.amount+' MONN Coins':op==='egg'?'Тайник! +10 MC':'Готово');
  }
 }catch(err){toast(err.message)}finally{busy=false;b.disabled=false}
});
