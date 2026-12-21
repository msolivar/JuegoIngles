import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import {
  FirebaseWordsService,
  PairFirebase,
} from '../../servicios/firebase-words.service';
import { SpeechService } from '../../servicios/speech.service';
import { CompletarPalabrasComponent } from '../completar-palabras/completar-palabras.component';
import { OrdenarPalabrasComponent } from '../ordenar-palabras/ordenar-palabras.component';
import { chunk, escapeHtml, shuffle } from './utilidades';

describe('Juegos de palabras', () => {
  const pair = {
    left: 'cat',
    right: 'gato',
    meaning: '',
    categoriaPalabra: 'Animales',
  };

  for (const game of [CompletarPalabrasComponent, OrdenarPalabrasComponent]) {
    it(game.name + ' filtra registros sin id y agrupa las categorias', () => {
      const words = jasmine.createSpyObj<FirebaseWordsService>('words', [
        'getPairs',
      ]);
      words.getPairs.and.callFake((callback: (pairs: PairFirebase[]) => void) =>
        callback([pair, { ...pair, id: '1' }, { ...pair, id: '2' }]),
      );
      TestBed.configureTestingModule({
        providers: [
          { provide: FirebaseWordsService, useValue: words },
          { provide: Router, useValue: {} },
          { provide: SpeechService, useValue: {} },
        ],
      });
      const fixture = TestBed.createComponent<
        CompletarPalabrasComponent | OrdenarPalabrasComponent
      >(game);
      const component = fixture.componentInstance;
      expect(component.categories).toEqual(['Animales']);
      expect(component.allPairs.length).toBe(2);
      component.toggleAllCategories(true);
      expect(component.pairs.length).toBe(2);
      component.changeCategory();
      expect(component.pairs).toEqual([]);
    });
  }

  it('conserva la ultima pagina incompleta', () => {
    expect(chunk([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
  });

  it('mezcla sin modificar el original ni perder duplicados', () => {
    const original = [2, 1, 1];
    expect(shuffle(original).sort()).toEqual([1, 1, 2]);
    expect(original).toEqual([2, 1, 1]);
  });

  it('escapa el texto antes de imprimirlo', () => {
    expect(escapeHtml('<a&b>')).toBe('&lt;a&amp;b&gt;');
    expect(escapeHtml(null)).toBe('');
  });
});
