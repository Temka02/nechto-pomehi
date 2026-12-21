// Текст и однофайловое превью собираются из одной колоды.
import { readFileSync, writeFileSync } from 'node:fs';
import {durations, participantLabel} from '../preview/labels.mjs';
const path = name => new URL('../'+name, import.meta.url);
const read = name => readFileSync(path(name), 'utf8');
const deck = JSON.parse(read('content/base.ru.json'));
const specimens = {};
for (const category of Object.keys(deck.categories)) {
  if (!/^[a-z]+$/.test(category)) throw new Error('Проверьте код темы ' + category);
  const bytes = readFileSync(path('preview/specimens/' + category + '.png'));
  specimens[category] = 'data:image/png;base64,' + bytes.toString('base64');
}
if (new Set(Object.values(specimens)).size !== Object.keys(deck.categories).length) {
  throw new Error('Для каждой темы нужен отдельный рисунок.');
}
const rows = deck.cards.map(c =>
  [c.id.slice(1),deck.categories[c.category],participantLabel(c),durations[c.duration],c.title+' — '+c.text].join(' · ')
);
writeFileSync(path('koloda-'+rows.length+'.txt'), rows.join('\n')+'\n');
const src=read('preview/layout.html')
 .replace('/*STYLE*/',()=>read('preview/style.css')+'\n'+read('preview/specimens.css'))
 .replace('/*SPECIMENS*/',()=>'const specimens='+JSON.stringify(specimens)+';')
 .replace('/*ENGINE*/',()=>['preview/labels.mjs','preview/draw.mjs'].map(p=>read(p).replace(/^export /gm,'')).join('\n'))
 .replace('/*CLIENT*/',()=>read('preview/client.js'))
 .replace('/*DECK*/',()=>'const deck='+JSON.stringify(deck).replaceAll('<','\\u003c')+';');
writeFileSync(path('nechto-pomehi.html'),src);
