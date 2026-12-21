const el = id => document.getElementById(id);
const dataKeys = Object.keys(deck.categories);
const randomIndex = length => Math.floor(Math.random() * length);
const pad = n => String(n).padStart(2, '0');
let enabled = dataKeys.slice();
let game = startGame(deck.cards,enabled,9,'0');
let lastAction = -Infinity;
const sampleIndex = deck.cards.findIndex(c=>c.id === 'b112');
game = draw(game,'new',()=>Math.max(0,sampleIndex));
const settings = el('settings');

function paint(){
  const c = game.active, ended = !game.left.length;
  el('turnNumber').textContent = 'Задание ' + pad(game.interval);
  el('remaining').textContent = 'Осталось ' + game.left.length;
  el('topic').textContent = deck.categories[c.category];
  el('specId').textContent = '№ ' + c.id.slice(1);
  el('cardTitle').textContent = c.title;
  el('instruction').textContent = c.text;
  el('who').textContent = participantLabel(c);
  el('whoIcon').setAttribute('href', c.participants === 'solo' ? '#person' : '#people');
  el('duration').textContent = durations[c.duration];
  el('reroll').disabled = ended;
  el('nextText').textContent = ended ? 'Новая партия' : 'Новая карта';
  el('advice').textContent = ended ? 'Все выбранные задания показаны.' : 'Игровые действия можно объявлять как обычно.';
  el('counter').hidden = !game.goal;
  const ready = game.goal && game.goal === game.turns;
  el('counter').classList.toggle('ready',Boolean(ready));
  el('counterText').textContent = ready ? 'Пора сменить карту' : 'Ходы ' + game.turns + ' / ' + game.goal;
  el('back').disabled = game.turns === 0;
  el('advance').disabled = Boolean(ready);
}
const hints = {
  channel: 'Смотрите на одного, говорите с другим.',
  speech: 'Всего три слова до смены карты.',
  bluff: 'Защититесь доводом обвинителя.',
  acting: 'Вы робот на экзамене по человечности.',
  gesture: 'Сосед озвучивает ваши жесты.',
  ritual: 'Участники обмена условно стучат по столу.'
};
for (const k of dataKeys) {
  const item=document.createElement('label');
  item.className='choice';
  const ck=document.createElement('input');
  ck.type='checkbox';ck.value=k;
  const amount=document.createElement('span');
  amount.textContent=deck.cards.filter(c=>c.category===k).length;
  const copy=document.createElement('div');
  const example=document.createElement('small');
  example.textContent=hints[k];
  copy.append(document.createTextNode(deck.categories[k]),example);
  item.append(ck,copy,amount);
  el('groups').append(item);
}
const checks=[...el('groups').querySelectorAll('input')];
const selected=()=>checks.filter(t=>t.checked).map(t=>t.value);
function previewChoice(){
  const topics=selected();
  el('toggle').textContent=topics.length===dataKeys.length?'Убрать все':'Выбрать все';
  const count=deck.cards.filter(c=>topics.includes(c.category)).length;
  el('start').textContent=count ? 'Начать партию · '+count : 'Выберите хотя бы одну тему';
  el('start').disabled=!count;
}
function openSettings(){
  el('players').value=String(game.size);
  el('freq').value=game.frequency;
  checks.forEach(t=>{ t.checked=enabled.includes(t.value); });
  previewChoice();
  settings.showModal();
  settings.querySelector('.dialogContent').scrollTop=0;
}
el('toggle').onclick=()=>{
  const target=selected().length!==dataKeys.length;
  checks.forEach(t=>{t.checked=target;});
  previewChoice();
};
el('groups').onchange=previewChoice;
el('topicsButton').onclick=openSettings;
el('restart').onclick=openSettings;
el('infoButton').onclick=()=>el('guide').showModal();
for(const dlg of document.querySelectorAll('dialog')){
  dlg.querySelector('.close').onclick=()=>dlg.close();
  dlg.addEventListener('click',event=>{
    if(event.target!==dlg) return;
    const r=dlg.getBoundingClientRect();
    if(event.clientX<r.left||event.clientY<r.top||event.clientX>r.right||event.clientY>r.bottom)dlg.close();
  });
}
el('start').onclick=()=>{
  if (!selected().length) return;
  enabled=selected();
  game=draw(startGame(deck.cards,enabled,Number(el('players').value),el('freq').value),'new',randomIndex);
  settings.close();paint();
  window.scrollTo(0,0);
  lastAction=performance.now() - 400;
};
function change(action) {
  const now=performance.now();
  if (now-lastAction<350) return;
  lastAction=now;
  if (!game.left.length) {if(action==='new')openSettings();return;}
  game=draw(game,action,randomIndex);
  paint();
}
el('reroll').onclick=()=>change('reroll');
el('next').onclick=()=>change('new');
el('advance').onclick=()=>{game=changeTurn(game,1);paint();};
el('back').onclick=()=>{game=changeTurn(game,-1);paint();};
paint();
