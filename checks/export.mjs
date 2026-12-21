import { writeFileSync } from 'node:fs';
import { cards, categories, participantLabel, durations } from '../src/game.ts';

const rows = cards.map(c => [
  c.id.slice(1), categories[c.category], participantLabel(c), durations[c.duration], c.title + ' — ' + c.text,
].join(' · '));
writeFileSync(new URL('../koloda-' + rows.length + '.txt', import.meta.url), rows.join('\n') + '\n');
