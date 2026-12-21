const el = id => document.getElementById(id);
const dataKeys = Object.keys(deck.categories);
const randomIndex = length => Math.floor(Math.random() * length);
let enabled = dataKeys.slice();
let game = startGame(deck.cards,enabled,9,'0');
let lastAction = -Infinity;
game = draw(game,'new',randomIndex);
const settings = el('settings');

function paint(){
  const c = game.active, ended = !game.left.length;
  if (el('board').dataset.theme !== c.category) {
    el('board').dataset.theme = c.category;
    el('specimen').src = specimens[c.category];
  }
  el('topic').textContent = deck.categories[c.category];
  el('cardTitle').textContent = c.title;
  el('instruction').textContent = c.text;
  el('who').textContent = participantLabel(c);
  el('whoIcon').setAttribute('href', c.participants === 'solo' ? '#person' : '#people');
  el('duration').textContent = durations[c.duration];
  el('reroll').disabled = ended;
  el('nextText').textContent = ended ? 'Новая партия' : 'Новая карта';
  el('finished').hidden = !ended;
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
  ritual: 'Передайте карту с тайным сигналом.'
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
  el('playerRow').hidden = el('freq').value !== 'round';
  const count=deck.cards.filter(c=>topics.includes(c.category)).length;
  el('start').textContent=count ? 'Новая партия · '+cardCount(count) : 'Выберите хотя бы одну тему';
  el('start').disabled=!count;
}
function openSettings(){
  el('savedStatus').textContent = 'В запасе '+cardCount(game.left.length)+'. Настройки применятся в новой партии.';
  el('players').value=String(game.size);
  el('freq').value=game.frequency;
  checks.forEach(t=>{ t.checked=enabled.includes(t.value); });
  previewChoice();
  settings.showModal();
  settings.querySelector('.dialogContent').scrollTop=0;
}
el('groups').onchange=previewChoice;
el('freq').onchange=previewChoice;
el('topicsButton').onclick=openSettings;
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
  lastAction=-Infinity;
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
