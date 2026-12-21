// Текст и однофайловое превью собираются из одной колоды.
import { readFileSync, writeFileSync } from 'node:fs';
import {durations, participantLabel} from '../preview/labels.mjs';
const path = name => new URL('../'+name, import.meta.url);
const read = name => readFileSync(path(name), 'utf8');
const deck = JSON.parse(read('content/base.ru.json'));
const rows = deck.cards.map(c =>
  [c.id.slice(1),deck.categories[c.category],participantLabel(c),durations[c.duration],c.title+' — '+c.text].join(' · ')
);
writeFileSync(path('koloda-'+rows.length+'.txt'), rows.join('\n')+'\n');
const src=read('preview/layout.html')
 .replace('/*STYLE*/',()=>read('preview/style.css'))
 .replace('__SPECIMEN__',()=>readFileSync(path('preview/specimen.png')).toString('base64'))
 .replace('/*ENGINE*/',()=>['preview/labels.mjs','preview/draw.mjs'].map(p=>read(p).replace(/^export /gm,'')).join('\n'))
 .replace('/*CLIENT*/',()=>read('preview/client.js'))
 .replace('/*DECK*/',()=>'const deck='+JSON.stringify(deck).replaceAll('<','\\u003c')+';');
writeFileSync(path('nechto-pomehi.html'),src);
