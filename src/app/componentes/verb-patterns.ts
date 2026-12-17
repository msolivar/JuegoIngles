import type { PairFirebase } from '../servicios/firebase-words.service';

// Reglas para identificar patrones de verbos irregulares.
const changes = [
  ['ake', 'ook'], ['and', 'ood'], ['ay', 'aid'], // A
  ['ea', 'o'], ['ead', 'ed'], ['eal', 'ealt'], ['ear', 'ore'], // B
  ['ee', 'e'], ['eel', 'elt'], ['eep', 'ept'], // C
  ['ell', 'old'], ['et', 'ot'], ['d', 't'],// D
  ['i', 'a'], ['in', 'an'], ['i', 'o'], ['i', 'u'], ['ind', 'ound'], // E
  ['ide', 'id'], ['ise', 'ose'], ['ite', 'it'], ['ive', 'ave'], // F
  ['o', 'a'], ['om', 'am'], ['o', 'e'], ['ow', 'ew'], ['aw', 'ew'], ['y', 'ew'], // G
];
const endings = ['aught', 'ought', 'ft', 'lt', 'mt', 'nt', 'pt', 'st']; // H
const rules = changes.map(([from, to], order) => ({ from, to, order }))
  .sort((a, b) => b.from.length - a.from.length);

export function isIrregular(category: string): boolean {
  return category?.trim().toLowerCase() === 'verbo irregular';
}

export interface Pattern {
  order: number;
  left: number[];
  right: number[];
}

function positions(start: number, length: number): number[] {
  return Array.from({ length }, (_, i) => start + i);
}

export function verbPattern(pair: PairFirebase): Pattern | undefined {
  if (!isIrregular(pair.categoriaPalabra)) return;
  const left = pair.left.trim().toLowerCase();
  const right = pair.right.trim().toLowerCase();
  if (!left || !right || left === right) return;

  for (const { from, to, order } of rules) {
    for (let i = left.indexOf(from); i >= 0; i = left.indexOf(from, i + 1)) {
      const finalE = from === 'ea';
      const result = left.slice(0, i) + to + left.slice(i + from.length);
      if (result + (finalE ? 'e' : '') !== right) continue;
      const marks = positions(i, to.length);
      if (finalE) marks.push(right.length - 1);
      return { order, left: positions(i, from.length), right: marks };
    }
  }

  const index = endings.findIndex(suffix => right.endsWith(suffix));
  if (index < 0) return;
  const size = endings[index].length;
  return { order: changes.length + index, left: [], right: positions(right.length - size, size) };
}

export function groupVerbs<T extends PairFirebase>(pairs: T[]): T[] {
  return pairs.map(pair => ({ pair, order: verbPattern(pair)?.order ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => a.order - b.order)
    .map(item => item.pair);
}
