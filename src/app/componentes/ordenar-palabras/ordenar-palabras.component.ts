import { groupVerbs, isIrregular } from '../verb-patterns';
import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  FirebaseWordsService,
  PairFirebase,
} from '../../servicios/firebase-words.service';
import { SpeechService } from '../../servicios/speech.service';

/* =========================================================
   TIPO DE PAREJA PARA EL JUEGO
\========================================================= */
type GamePair = PairFirebase & {
  id: string;
};

/* =========================================================
   CELDA DE LETRA
\========================================================= */
interface LetterCell {
  letter: string;
  hidden: boolean;
  value: string;
  correct: boolean | null;
  isSpace: boolean;
  bankIndex?: number;
}

/* =========================================================
   EJERCICIO
\========================================================= */
interface ExercisePair {
  id: string;
  leftOriginal: string;
  rightOriginal: string;
  meaning: string;
  leftCells: LetterCell[];
  rightCells: LetterCell[];
  completed: boolean;
  errorCount: number;
  leftBank: { letter: string; used: boolean }[];
  rightBank: { letter: string; used: boolean }[];
}

@Component({
  selector: 'app-ordenar-palabras',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './ordenar-palabras.component.html',
  styleUrls: ['./ordenar-palabras.component.css'],
})
export class OrdenarPalabrasComponent {

  // // =========================================================
  // // MANTENER VER PISTAS VISIBLE CON TECLADO MÓVIL
  // // =========================================================
  // private readonly actualizarPosicionPistas = (): void => {
  //   const viewport = window.visualViewport;
  //   if (!viewport) return;

  //   // Distancia cubierta por el teclado respecto al viewport de diseño.
  //   const espacioCubierto = Math.max(
  //     0,
  //     window.innerHeight - viewport.height - viewport.offsetTop,
  //   );
  //   document.documentElement.style.setProperty(
  //     '--pistas-teclado-offset',
  //     `${Math.round(espacioCubierto)}px`,
  //   );
  // };

  // ngOnInit(): void {
  //   window.visualViewport?.addEventListener('resize', this.actualizarPosicionPistas);
  //   window.visualViewport?.addEventListener('scroll', this.actualizarPosicionPistas);
  //   window.addEventListener('resize', this.actualizarPosicionPistas);
  //   this.actualizarPosicionPistas();
  // }

  // ngOnDestroy(): void {
  //   window.visualViewport?.removeEventListener('resize', this.actualizarPosicionPistas);
  //   window.visualViewport?.removeEventListener('scroll', this.actualizarPosicionPistas);
  //   window.removeEventListener('resize', this.actualizarPosicionPistas);
  //   document.documentElement.style.removeProperty('--pistas-teclado-offset');
  // }

  // =========================================================
  // TODAS LAS PALABRAS DE FIREBASE
  // =========================================================
  allPairs: GamePair[] = [];

  // =========================================================
  // PALABRAS DISPONIBLES SEGÚN LA CATEGORÍA
  // =========================================================
  pairs: GamePair[] = [];

  // =========================================================
  // CATEGORÍAS
  // =========================================================
  categories: string[] = [];

  selectedCategory = '';

  // =========================================================
  // SELECTOR MÚLTIPLE DE CATEGORÍAS
  // =========================================================
  selectedCategories: string[] = [];

  categoryDropdownOpen = false;

  categorySelected = false;

  // Dashboard de configuración
  gameStarted = false;
  reviewType: 'right' | 'meaning' = 'right';
  get hasIrregularVerbs(): boolean {
    return this.selectedCategories.some(isIrregular);
  }

  wordOrder: 'categories' | 'random' | 'original' | 'decreciente' | 'ascending' | 'descending' = 'random';

  // =========================================================
  // MENSAJE DE VALIDACIÓN DE CATEGORÍA
  // =========================================================
  categoryMessage = '';

  // =========================================================
  // TODAS LAS CATEGORÍAS
  // =========================================================
  readonly ALL_CATEGORIES = '__ALL__';

  // =========================================================
  // ESTADO DE CARGA
  // =========================================================

  loadingWords = true;

  loadError = '';

  // =========================================================
  // CONFIGURACIÓN DEL JUEGO
  // =========================================================
  readonly wordsPerPage = 6;

  // =========================================================
  // MÁXIMO DE ERRORES / INTENTOS
  // =========================================================
  get maxErrors(): number {
    const cantidadParejas =
      this.exercises.length > 0
        ? this.exercises.length
        : this.selectedPairCount;

    /*
     * Se permiten aproximadamente 2 intentos
     * por cada pareja, con un mínimo de 15.
     * 6 parejas  -> 15 intentos
     * 12 parejas -> 24 intentos
     * 18 parejas -> 36 intentos
     * 24 parejas -> 48 intentos
     */
    return Number(Math.round(Math.max(15, cantidadParejas * 1.5)));
  }

  selectedPairCount = 12;

  currentPage = 0;

  errors = 0;

  // =========================================================
  // CONTROL DEL TIEMPO
  // =========================================================
  tiempoInicio = 0;

  tiempoFin = 0;

  tiempoSegundos = 0;

  // =========================================================
  // CONFIGURACIÓN DEL TRADUCTOR DE VOZ
  // =========================================================
  audioEnabled = false;

  // Velocidad normal por defecto
  audioRate = 1;

  // =========================================================
  // EJERCICIOS
  // =========================================================
  exercises: ExercisePair[] = [];

  pages: ExercisePair[][] = [];

  // =========================================================
  // ESTADO DEL JUEGO
  // =========================================================
  gameFinished = false;

  gameWon = false;

  changingPage = false;

  // =========================================================
  // INDICA SI ESTAMOS PRACTICANDO SOLO LOS ERRORES
  // =========================================================
  practicingOnlyErrors = false;

  // =========================================================
  // PANTALLA DE DETALLE DE RESULTADOS
  // =========================================================
  showResultsDetail = false;

  // =========================================================
  // QUÉ DETALLE SE ESTÁ MOSTRANDO
  // =========================================================
  resultsView: 'correct' | 'errors' | null = null;

  // =========================================================
  // BUSCADOR
  // =========================================================
  searchTerm = '';

  // =========================================================
  // PISTAS
  // =========================================================
  showHints = false;

  hints: GamePair[] = [];

  private hintTimer: any;

  // =========================================================
  // IMAGEN AMPLIADA
  // =========================================================
  selectedImage: string | null = null;

  selectedImageWord = '';

  selectedImageMeaning = '';

  // =========================================================
  // PORCENTAJE DE LETRAS OCULTAS
  // =========================================================
  hiddenPercentage = 0.45;

  // =========================================================
  // CONSTRUCTOR
  // =========================================================
  constructor(
    private wordsService: FirebaseWordsService,
    private router: Router,
    private speechService: SpeechService,
  ) {
    this.loadWords();
  }

  // =========================================================
  // CARGAR PALABRAS DESDE FIREBASE
  // =========================================================
  loadWords(): void {
    this.loadingWords = true;
    this.loadError = '';
    this.categoryMessage = '';

    this.wordsService.getPairs((firebasePairs: PairFirebase[]) => {
      // =====================================================
      // GUARDAR SOLO REGISTROS CON ID VÁLIDO
      // =====================================================
      this.allPairs = firebasePairs.filter(
        (pair): pair is GamePair =>
          typeof pair.id === 'string' && pair.id.length > 0,
      );

      this.loadingWords = false;

      // =====================================================
      // SI NO HAY PALABRAS
      // =====================================================
      if (this.allPairs.length === 0) {
        this.loadError = 'No hay palabras disponibles para jugar.';

        this.categories = [];

        this.pairs = [];

        this.exercises = [];

        this.pages = [];

        return;
      }

      // =====================================================
      // OBTENER CATEGORÍAS ÚNICAS
      // =====================================================
      this.categories = Array.from(
        new Set(
          this.allPairs
            .map((pair) => pair.categoriaPalabra?.trim())
            .filter((category): category is string => !!category),
        ),
      ).sort((a, b) => a.localeCompare(b));

      // =====================================================
      // REINICIAR JUEGO
      // =====================================================
      this.selectedCategory = '';

      this.selectedCategories = [];

      this.categoryDropdownOpen = false;

      this.categorySelected = false;

      this.gameStarted = false;

      this.categoryMessage = '';

      this.pairs = [];

      this.exercises = [];

      this.pages = [];

      this.currentPage = 0;

      this.errors = 0;

      this.gameFinished = false;

      this.gameWon = false;

      this.changingPage = false;

      this.practicingOnlyErrors = false;

      this.showResultsDetail = false;

      this.resultsView = null;

      // =====================================================
      // REINICIAR TIEMPO
      // =====================================================
      this.tiempoInicio = 0;

      this.tiempoFin = 0;

      this.tiempoSegundos = 0;

      this.selectedPairCount = Math.min(12, this.allPairs.length);
    });
  }

  // =========================================================
  // SELECCIONAR O DESMARCAR TODAS LAS CATEGORÍAS
  // =========================================================
  toggleAllCategories(checked: boolean): void {
    this.selectedCategories = checked ? [...this.categories] : [];

    this.syncSelectedCategories();

    if (checked) {
      this.categoryDropdownOpen = false;
    }
  }

  // =========================================================
  // SELECCIONAR O DESMARCAR UNA CATEGORÍA
  // =========================================================
  toggleCategory(category: string, checked: boolean): void {
    if (checked) {
      if (!this.selectedCategories.includes(category)) {
        this.selectedCategories = [...this.selectedCategories, category];
      }
    } else {
      this.selectedCategories = this.selectedCategories.filter(
        (item) => item !== category,
      );
    }

    this.syncSelectedCategories();
  }

  // =========================================================
  // SINCRONIZAR SELECCIÓN CON EL JUEGO
  // =========================================================
  private syncSelectedCategories(): void {
    this.selectedCategory = this.allCategoriesSelected
      ? this.ALL_CATEGORIES
      : (this.selectedCategories[0] ?? '');

    this.onCategoryChange();
  }

  // =========================================================
  // SABER SI ES EL PRIMER CUADRO OCULTO DE LA PALABRA
  // =========================================================
  isFirstHiddenCellIndex(cells: LetterCell[], currentIndex: number): boolean {
    const firstHiddenIndex = cells.findIndex(
      (cell) => !cell.isSpace && cell.hidden,
    );

    return currentIndex === firstHiddenIndex;
  }

  // =========================================================
  // REPRODUCIR AUDIO EN INGLÉS Y ESPAÑOL
  // =========================================================
  playAudio(text: string, language: 'en-US' | 'es-ES' = 'en-US'): void {
    // ---------------------------------------------------------
    // SI EL TRADUCTOR ESTÁ DESACTIVADO, NO HACER NADA
    // ---------------------------------------------------------
    if (!this.audioEnabled) {
      return;
    }

    // ---------------------------------------------------------
    // USAR EL SERVICIO GENÉRICO DE VOZ
    // ---------------------------------------------------------
    this.speechService.playAudio(text, language, this.audioRate);
  }

  // =========================================================
  // CAMBIO DE CATEGORÍAS SELECCIONADAS
  // =========================================================
  onCategoryChange(): void {
    if (!this.hasIrregularVerbs && this.wordOrder === 'categories') {
      this.wordOrder = 'random';
    }

    this.categoryMessage = '';
    this.loadError = '';

    this.gameStarted = false;

    this.exercises = [];
    this.pages = [];

    this.currentPage = 0;
    this.errors = 0;

    if (this.selectedCategories.length === 0) {
      this.categorySelected = false;
      this.pairs = [];
      this.selectedPairCount = 0;
      return;
    }

    this.applySelectedCategory();
  }

  // =========================================================
  // FILTRAR PALABRAS DE LAS CATEGORÍAS ELEGIDAS
  // =========================================================
  private applySelectedCategory(): void {
    const selected = new Set(
      this.selectedCategories.map((category) => category.trim().toLowerCase()),
    );

    this.pairs = this.allCategoriesSelected
      ? [...this.allPairs]
      : this.allPairs.filter((pair) =>
          selected.has((pair.categoriaPalabra ?? '').trim().toLowerCase()),
        );

    if (this.pairs.length === 0) {
      this.loadError =
        'No hay palabras disponibles en las categorías seleccionadas.';

      this.categorySelected = false;
      this.selectedPairCount = 0;
      return;
    }

    this.categorySelected = true;

    this.selectedPairCount = this.allCategoriesSelected
      ? this.pairs.length
      : Math.min(12, this.pairs.length);

    this.searchTerm = '';
  }

  // =========================================================
  // VALIDAR CATEGORÍAS Y MOSTRAR CONFIGURACIÓN
  // =========================================================
  selectCategoryAndStart(): void {
    if (this.selectedCategories.length === 0) {
      this.categoryMessage =
        'Por favor selecciona al menos una categoría para continuar.';
      return;
    }

    this.categoryMessage = '';
    this.categoryDropdownOpen = false;

    this.applySelectedCategory();
  }

  // =========================================================
  // CAMBIAR CATEGORÍA
  // =========================================================
  changeCategory(): void {
    this.closeHints();

    this.closeResultsDetail();

    this.gameStarted = false;

    this.categorySelected = false;

    this.selectedCategory = '';

    this.selectedCategories = [];

    this.categoryDropdownOpen = false;

    this.categoryMessage = '';

    this.pairs = [];

    this.exercises = [];

    this.pages = [];

    this.currentPage = 0;

    this.errors = 0;

    this.gameFinished = false;

    this.gameWon = false;

    this.changingPage = false;

    this.practicingOnlyErrors = false;

    this.searchTerm = '';

    this.loadError = '';

    // =====================================================
    // REINICIAR TIEMPO
    // =====================================================

    this.tiempoInicio = 0;

    this.tiempoFin = 0;

    this.tiempoSegundos = 0;
  }

  // =========================================================
  // INICIAR / REINICIAR JUEGO
  // =========================================================
  startGame(): void {
    if (
      this.loadingWords ||
      !this.categorySelected ||
      this.pairs.length === 0
    ) {
      return;
    }

    this.gameStarted = true;

    this.closeHints();

    this.closeResultsDetail();

    this.errors = 0;

    this.currentPage = 0;

    this.gameFinished = false;

    this.gameWon = false;

    this.changingPage = false;

    // =====================================================
    // INICIAR CRONÓMETRO
    // =====================================================
    this.tiempoInicio = Date.now();

    this.tiempoFin = 0;

    this.tiempoSegundos = 0;

    // =====================================================
    // VALIDAR CANTIDAD
    // =====================================================
    if (!this.selectedPairCount || this.selectedPairCount < 1) {
      this.selectedPairCount = 1;
    }

    if (this.selectedPairCount > this.pairs.length) {
      this.selectedPairCount = this.pairs.length;
    }

    // =====================================================
    // ORDENAR Y ELEGIR PAREJAS
    // =====================================================
    const sourcePairs = [...this.pairs];

    let orderedPairs = [...sourcePairs];

    switch (this.wordOrder) {
      case 'categories':
        orderedPairs = groupVerbs(orderedPairs);
        break;

      // ===================================================
      // ALEATORIO
      // ===================================================
      case 'random':
        orderedPairs = this.shuffle(orderedPairs);
        break;

      // ===================================================
      // ORDEN ORIGINAL
      // ===================================================
      case 'original':
        // Respetar el orden de creación guardado en Firebase.
        // No depender del orden de entrega del servicio.
        orderedPairs.sort((a, b) => {
          const fechaA = Number(a.fechaYHoraDeCreacion);
          const fechaB = Number(b.fechaYHoraDeCreacion);
          const ordenA = Number.isFinite(fechaA) ? fechaA : 0;
          const ordenB = Number.isFinite(fechaB) ? fechaB : 0;
          return ordenA - ordenB;
        });
        break;

      case 'decreciente':
        orderedPairs.sort((a, b) => {
          const fechaA = Number(a.fechaYHoraDeCreacion);
          const fechaB = Number(b.fechaYHoraDeCreacion);
          const ordenA = Number.isFinite(fechaA) ? fechaA : 0;
          const ordenB = Number.isFinite(fechaB) ? fechaB : 0;
          return ordenB - ordenA;
        });
      break;

      // ===================================================
      // ASCENDENTE A → Z
      // ===================================================
      case 'ascending':
        orderedPairs.sort((a, b) =>
          a.left.localeCompare(b.left, undefined, {
            sensitivity: 'base',
          }),
        );
        break;

      // ===================================================
      // DESCENDENTE Z → A
      // ===================================================
      case 'descending':
        orderedPairs.sort((a, b) =>
          b.left.localeCompare(a.left, undefined, {
            sensitivity: 'base',
          }),
        );
        break;
    }

    // =====================================================
    // ELEGIR LA CANTIDAD SOLICITADA
    // =====================================================
    const selectedPairs = orderedPairs.slice(0, this.selectedPairCount);

    // =====================================================
    // CREAR EJERCICIOS
    // =====================================================
    this.exercises = selectedPairs
      .map((pair) => ({
        id: pair.id,

        leftOriginal: pair.left,

        rightOriginal:
          this.reviewType === 'meaning' ? pair.meaning : pair.right,

        meaning: pair.meaning,

        leftCells: this.createWordCells(pair.left),

        rightCells: this.createWordCells(
          this.reviewType === 'meaning' ? pair.meaning : pair.right,
        ),

        completed: false,

        errorCount: 0,
        leftBank: [],
        rightBank: [],
      }))
      .map((exercise) => ({
        ...exercise,
        leftBank: this.makeLetterBank(exercise.leftCells),
        rightBank: this.makeLetterBank(exercise.rightCells),
      }));

    // =====================================================
    // DIVIDIR EN PÁGINAS
    // =====================================================
    this.pages = this.chunk(this.exercises, this.wordsPerPage);

    // =========================================================
    // FOCO INICIAL: PRIMERA PALABRA DE LA PRIMERA PAREJA
    // =========================================================
    this.selectedSlot = null;

    setTimeout(() => {
      const firstInput = document.querySelector<HTMLInputElement>(
        '.letter-input:not(:disabled)',
      );

      if (firstInput) {
        this.focusNextLetter(firstInput);
        firstInput.select();
      }
    }, 150);
  }

  // =========================================================
  // CREAR CELDAS DE CADA PALABRA
  // CANTIDAD ALEATORIA DE LETRAS OCULTAS
  // MÁXIMO 6 CUADROS POR PALABRA
  // =========================================================
  createWordCells(word: string): LetterCell[] {
    // =========================================================
    // SEPARAR LA PALABRA EN CARACTERES
    // =========================================================
    const characters = word.split('');

    // =========================================================
    // OBTENER POSICIONES VÁLIDAS
    // NO INCLUIR ESPACIOS
    // =========================================================
    const validIndexes = characters
      .map((character, index) => ({
        character,
        index,
      }))
      .filter((item) => !/\s/.test(item.character))
      .map((item) => item.index);

    // =========================================================
    // CONTAR LETRAS DE LA PALABRA
    // =========================================================
    const totalLetters = validIndexes.length;

    // =========================================================
    // DEFINIR CANTIDAD MÍNIMA Y MÁXIMA DE CUADROS
    // SEGÚN LA LONGITUD DE LA PALABRA
    // =========================================================
    let minHidden = 1;
    let maxHidden = 1;

    if (totalLetters >= 15) {
      // 15 LETRAS O MÁS: 3, 4, 5 O 6 CUADROS
      minHidden = 3;
      maxHidden = 6;
    } else if (totalLetters >= 8) {
      // 8 A 14 LETRAS: 3, 4 O 5 CUADROS
      minHidden = 3;
      maxHidden = 5;
    } else if (totalLetters >= 5) {
      // 5 A 7 LETRAS: 2 O 3 CUADROS
      minHidden = 2;
      maxHidden = 3;
    } else if (totalLetters >= 2) {
      // 2 A 4 LETRAS: 1 O 2 CUADROS
      minHidden = 1;
      maxHidden = 2;
    }

    // =========================================================
    // DEJAR AL MENOS UNA LETRA VISIBLE
    // =========================================================
    if (totalLetters > 1) {
      maxHidden = Math.min(maxHidden, totalLetters - 1);
    }

    // =========================================================
    // EVITAR QUE EL MÍNIMO SUPERE AL MÁXIMO
    // =========================================================
    minHidden = Math.min(minHidden, maxHidden);

    // =========================================================
    // ELEGIR CANTIDAD ALEATORIA DE CUADROS
    // INCLUYE EL MÍNIMO Y EL MÁXIMO
    // =========================================================
    const numberToHide =
      totalLetters === 0
        ? 0
        : Math.floor(Math.random() * (maxHidden - minHidden + 1)) + minHidden;

    // =========================================================
    // MEZCLAR ALEATORIAMENTE LAS POSICIONES
    // =========================================================
    const shuffledIndexes = this.shuffle(validIndexes);

    // =========================================================
    // SELECCIONAR LAS LETRAS QUE SE OCULTARÁN
    // =========================================================
    const hiddenIndexes = new Set(shuffledIndexes.slice(0, numberToHide));

    // =========================================================
    // CREAR LAS CELDAS DE LA PALABRA
    // =========================================================
    return characters.map((character, index) => {
      // -------------------------------------------------------
      // CONSERVAR ESPACIOS SIN OCULTARLOS
      // -------------------------------------------------------
      if (/\s/.test(character)) {
        return {
          letter: character,
          hidden: false,
          value: '',
          correct: null,
          isSpace: true,
        };
      }

      // -------------------------------------------------------
      // CREAR LETRAS VISIBLES Y OCULTAS
      // -------------------------------------------------------
      return {
        letter: character,
        hidden: hiddenIndexes.has(index),
        value: '',
        correct: null,
        isSpace: false,
      };
    });
  }

  // =========================================================
  // UIX: ELEGIR LETRAS SIN MODIFICAR LA EVALUACIÓN EXISTENTE
  // =========================================================
  selectedSlot: {
    exerciseId: string;
    side: 'left' | 'right';
    index: number;
  } | null = null;

  makeLetterBank(cells: LetterCell[]): { letter: string; used: boolean }[] {
    return this.shuffle(
      cells
        .filter((c) => c.hidden && !c.isSpace)
        .map((c) => ({ letter: c.letter.toLowerCase(), used: false })),
    );
  }

  selectSlot(
    exercise: ExercisePair,
    side: 'left' | 'right',
    index: number,
  ): void {
    if (
      this.gameFinished ||
      exercise.completed ||
      this.showHints ||
      this.changingPage
    )
      return;
    const cells = side === 'left' ? exercise.leftCells : exercise.rightCells;
    if (!cells[index]?.hidden || cells[index].correct === true) return;
    this.selectedSlot = { exerciseId: exercise.id, side, index };
  }

  isSelectedSlot(
    exercise: ExercisePair,
    side: 'left' | 'right',
    index: number,
  ): boolean {
    return (
      this.selectedSlot?.exerciseId === exercise.id &&
      this.selectedSlot.side === side &&
      this.selectedSlot.index === index
    );
  }

  // =========================================================
  // MANTENER EL FOCO EN EL INPUT SELECCIONADO
  // =========================================================
  private enfocarSlotSeleccionado(): void {
    setTimeout(() => {
      if (!this.selectedSlot || this.gameFinished) return;

      const slot = this.selectedSlot;

      const exercise = this.exercises.find((e) => e.id === slot.exerciseId);

      if (!exercise || exercise.completed) return;

      const filas = Array.from(
        document.querySelectorAll<HTMLElement>('.exercise-pair'),
      );

      const indiceVisible =
        this.pages[this.currentPage]?.indexOf(exercise) ?? -1;
      const fila = filas[indiceVisible];

      const inputs = fila?.querySelectorAll<HTMLInputElement>(
        `.${slot.side}-word .letter-input`,
      );

      const cells =
        slot.side === 'left' ? exercise.leftCells : exercise.rightCells;

      const indiceInput = cells
        .slice(0, slot.index)
        .filter((c) => c.hidden && !c.isSpace).length;

      const input = inputs?.[indiceInput];

      if (input && !input.disabled) {
        input.focus({ preventScroll: true });
        input.select();
      }
    }, 0);
  }

  // =========================================================
  // ENFOCAR LA SIGUIENTE LETRA PENDIENTE DEL JUEGO
  // =========================================================
  private enfocarSiguientePendiente(
    actual?: ExercisePair,
    ladoActual?: 'left' | 'right',
    indiceActual = -1,
  ): void {
    if (this.gameFinished || this.changingPage || this.showHints) return;

    const visibles = this.pages[this.currentPage] ?? [];
    if (!visibles.length) return;

    const seleccionar = (
      ejercicio: ExercisePair,
      lado: 'left' | 'right',
      desde = 0,
    ): boolean => {
      if (ejercicio.completed) return false;
      const celdas =
        lado === 'left' ? ejercicio.leftCells : ejercicio.rightCells;
      const indice = celdas.findIndex(
        (celda, i) =>
          i >= desde &&
          celda.hidden &&
          !celda.isSpace &&
          celda.correct !== true,
      );
      if (indice < 0) return false;
      this.selectedSlot = {
        exerciseId: ejercicio.id,
        side: lado,
        index: indice,
      };
      this.enfocarSlotSeleccionado();
      return true;
    };

    // Mientras una pareja esté pendiente, permanecer en ella.
    if (actual && !actual.completed) {
      if (ladoActual) {
        if (seleccionar(actual, ladoActual, indiceActual + 1)) return;
        if (seleccionar(actual, ladoActual, 0)) return;
        if (seleccionar(actual, ladoActual === 'left' ? 'right' : 'left'))
          return;
      } else {
        if (seleccionar(actual, 'left') || seleccionar(actual, 'right')) return;
      }
    }

    // Al terminar, avanzar desde la pareja actual, no desde la primera fila.
    const inicio = actual ? Math.max(0, visibles.indexOf(actual) + 1) : 0;
    const orden = [...visibles.slice(inicio), ...visibles.slice(0, inicio)];
    for (const ejercicio of orden) {
      if (seleccionar(ejercicio, 'left') || seleccionar(ejercicio, 'right'))
        return;
    }
    this.selectedSlot = null;
  }

  chooseBankLetter(
    exercise: ExercisePair,
    side: 'left' | 'right',
    bankIndex: number,
  ): void {
    if (
      this.gameFinished ||
      exercise.completed ||
      this.showHints ||
      this.changingPage
    )
      return;
    const cells = side === 'left' ? exercise.leftCells : exercise.rightCells;
    const bank = side === 'left' ? exercise.leftBank : exercise.rightBank;
    const tile = bank[bankIndex];
    if (!tile || tile.used) return;
    let index =
      this.selectedSlot?.exerciseId === exercise.id &&
      this.selectedSlot.side === side
        ? this.selectedSlot.index
        : -1;
    if (index < 0 || cells[index]?.correct === true) {
      index = cells.findIndex(
        (c) => c.hidden && !c.isSpace && c.correct !== true,
      );
    }
    if (index < 0) return;
    const cell = cells[index];
    cell.value = tile.letter;
    if (tile.letter === cell.letter.toLowerCase()) {
      cell.correct = true;
      cell.bankIndex = bankIndex;
      tile.used = true;
      this.selectedSlot = null;
      this.checkExerciseComplete(exercise);

      if (!exercise.completed) {
        // Avanzar automáticamente entre los campos pendientes.
        this.enfocarSiguientePendiente(exercise, side, index);
      }
    } else {
      cell.correct = false;
      this.errors++;
      exercise.errorCount++;

      this.selectedSlot = {
        exerciseId: exercise.id,
        side,
        index,
      };

      setTimeout(() => {
        if (cell.correct === false) {
          cell.value = '';
          cell.correct = null;

          // Mantener seleccionado el mismo campo
          this.selectedSlot = {
            exerciseId: exercise.id,
            side,
            index,
          };

          // Recuperar el foco después de limpiar la letra
          this.enfocarSlotSeleccionado();
        }
      }, 500);

      if (this.errors >= this.maxErrors) {
        setTimeout(() => {
          this.gameFinished = true;
          this.gameWon = false;
          this.finalizarTiempo();
        }, 500);
      }
    }
  }

  getExerciseImage(id: string): string {
    return this.allPairs.find((pair) => pair.id === id)?.image ?? '';
  }

  showExerciseImage(exercise: ExercisePair): void {
    const src = this.getExerciseImage(exercise.id);
    if (!src) return;
    this.selectedImage = src;
    this.selectedImageWord = exercise.leftOriginal;
    this.selectedImageMeaning = exercise.meaning;
  }

  closeExerciseImage(): void {
    this.selectedImage = null;
  }

  // =========================================================
  // CUANDO EL ESTUDIANTE ESCRIBE
  // =========================================================
  onLetterInput(
    cell: LetterCell,

    event: Event,

    exercise: ExercisePair,
  ): void {
    if (
      this.gameFinished ||
      exercise.completed ||
      this.changingPage ||
      this.showHints ||
      cell.isSpace
    ) {
      return;
    }

    const input = event.target as HTMLInputElement;

    let value = input.value
      .slice(-1)
      .toLowerCase();

    value = value.replace(
      /[^a-zñ]/gi,'',
    );

    cell.value = value;

    input.value = value;

    if (!value) {
      cell.correct = null;
      return;
    }

    // =========================================================
    // LETRA CORRECTA
    // =========================================================
    if (value === cell.letter.toLowerCase()) {
      cell.correct = true;
      // Marcar una ficha equivalente al escribir con teclado.
      const side = exercise.leftCells.includes(cell) ? 'left' : 'right';
      const bank = side === 'left' ? exercise.leftBank : exercise.rightBank;
      const matchIndex = bank.findIndex(
        (tile) => !tile.used && tile.letter === value,
      );
      if (matchIndex >= 0) {
        bank[matchIndex].used = true;
        cell.bankIndex = matchIndex;
      }

      // =======================================================
      // VERIFICAR SI LA PAREJA YA ESTÁ COMPLETA
      // =======================================================
      this.checkExerciseComplete(exercise);

      // =======================================================
      // ESPERAR A QUE ANGULAR ACTUALICE LOS INPUTS
      // =======================================================
      const indiceCelda = (
        side === 'left' ? exercise.leftCells : exercise.rightCells
      ).indexOf(cell);
      setTimeout(() => {
        if (!this.gameFinished && !this.changingPage && !exercise.completed) {
          this.enfocarSiguientePendiente(exercise, side, indiceCelda);
        }
      }, 50);

      return;
    }

    // =====================================================
    // INCORRECTA
    // =====================================================
    cell.correct = false;

    this.errors++;

    exercise.errorCount++;

    setTimeout(() => {
      if (cell.correct === false) {
        cell.value = '';
        cell.correct = null;
        input.value = '';
        input.focus();
        input.select();
      }
    }, 500);

    // =====================================================
    // PERDIÓ POR ERRORES
    // =====================================================

    if (this.errors >= this.maxErrors) {
      setTimeout(() => {
        this.gameFinished = true;

        this.gameWon = false;

        // ===============================================
        // DETENER TIEMPO
        // ===============================================

        this.finalizarTiempo();
      }, 500);
    }
  }

  // =========================================================
  // FOCO AUTOMÁTICO EN LA SIGUIENTE LETRA PENDIENTE
  // =========================================================
  focusNextLetter(currentInput: HTMLInputElement): void {
    // =======================================================
    // NO CAMBIAR FOCO SI EL JUEGO TERMINÓ O CAMBIA DE PÁGINA
    // =======================================================
    if (this.gameFinished || this.changingPage || this.showHints) {
      return;
    }

    // =======================================================
    // OBTENER TODOS LOS INPUTS EN ORDEN VISUAL
    // INCLUYE LOS DESHABILITADOS PARA CONSERVAR LA POSICIÓN
    // =======================================================
    const inputs = Array.from(
      document.querySelectorAll<HTMLInputElement>(
        '.exercise-list .letter-input',
      ),
    );

    const currentIndex = inputs.indexOf(currentInput);

    // =======================================================
    // BUSCAR LA SIGUIENTE LETRA PENDIENTE
    // =======================================================
    const isPending = (input: HTMLInputElement): boolean => {
      return !input.disabled && !input.classList.contains('correct-letter');
    };

    let nextInput: HTMLInputElement | undefined;

    // =======================================================
    // PRIMERO BUSCAR HACIA ADELANTE
    // =======================================================
    if (currentIndex !== -1) {
      nextInput = inputs.slice(currentIndex + 1).find(isPending);
    }

    // =======================================================
    // SI NO HAY MÁS ADELANTE, BUSCAR UNA LETRA PENDIENTE
    // EN LA PANTALLA ACTUAL
    // =======================================================
    if (!nextInput) {
      nextInput = inputs.find(isPending);
    }

    // =======================================================
    // COLOCAR FOCO EN LA SIGUIENTE LETRA
    // =======================================================
    if (nextInput) {
      nextInput.focus();
      nextInput.select();

      return;
    }

    // =======================================================
    // SI NO QUEDAN LETRAS PENDIENTES
    // =======================================================
    currentInput.blur();
  }

  // =========================================================
  // COMPROBAR EJERCICIO
  // =========================================================
  checkExerciseComplete(exercise: ExercisePair): void {
    const leftComplete = exercise.leftCells.every(
      (cell) => cell.isSpace || !cell.hidden || cell.correct === true,
    );

    const rightComplete = exercise.rightCells.every(
      (cell) => cell.isSpace || !cell.hidden || cell.correct === true,
    );

    exercise.completed = leftComplete && rightComplete;

    if (exercise.completed) {
      this.selectedSlot = null;

      this.checkPageComplete();

      // Enfocar la siguiente pareja si continúa la misma pantalla.
      setTimeout(() => {
        if (!this.gameFinished && !this.changingPage) {
          const firstInput = document.querySelector<HTMLInputElement>(
            '.letter-input:not(:disabled)',
          );

          if (firstInput) {
            this.focusNextLetter(firstInput);
            firstInput.select();
          }
        }
      }, 100);
    }
  }

  // =========================================================
  // PALABRAS COMPLETADAS SIN ERRORES
  // =========================================================
  get correctWords(): ExercisePair[] {
    return this.exercises.filter(
      (exercise) => exercise.completed && exercise.errorCount === 0,
    );
  }

  // =========================================================
  // PALABRAS CON ERRORES
  // =========================================================
  get wordsWithErrors(): ExercisePair[] {
    return this.exercises.filter((exercise) => exercise.errorCount > 0);
  }

  // =========================================================
  // TOTAL CORRECTAS
  // =========================================================
  get totalCorrectWords(): number {
    return this.correctWords.length;
  }

  // =========================================================
  // PERMITIR GUARDAR PUNTAJE
  // El botón solamente se mostrará cuando:
  // - El juego haya terminado.
  // - El jugador haya ganado.
  // - Existan ejercicios.
  // - Las palabras correctas sean MAYORES que los errores.
  // =========================================================

  get puedeGuardarPuntaje(): boolean {
    return (
      this.gameFinished &&
      this.gameWon &&
      this.exercises.length > 0 &&
      this.totalCorrectWords > this.errors
    );
  }

  // =========================================================
  // TOTAL CON ERRORES
  // =========================================================
  get totalWordsWithErrors(): number {
    return this.wordsWithErrors.length;
  }

  // =========================================================
  // MOSTRAR CORRECTAS
  // =========================================================
  showCorrectWords(): void {
    this.resultsView = 'correct';
    this.showResultsDetail = true;
  }

  // =========================================================
  // MOSTRAR ERRORES
  // =========================================================
  showErrorWords(): void {
    this.resultsView = 'errors';
    this.showResultsDetail = true;
  }

  // =========================================================
  // CERRAR RESULTADOS
  // =========================================================
  closeResultsDetail(): void {
    this.showResultsDetail = false;
    this.resultsView = null;
  }

  get showingCorrectWords(): boolean {
    return this.resultsView === 'correct';
  }

  get showingErrorWords(): boolean {
    return this.resultsView === 'errors';
  }

  // =========================================================
  // PRACTICAR ERRORES
  // =========================================================
  practiceErrorWords(): void {
    if (this.wordsWithErrors.length === 0) {
      return;
    }

    const errorIds = new Set(
      this.wordsWithErrors.map((exercise) => exercise.id),
    );

    this.practicingOnlyErrors = true;

    this.pairs = this.allPairs.filter((pair) => errorIds.has(pair.id));

    this.selectedPairCount = this.pairs.length;

    this.closeResultsDetail();

    this.categorySelected = true;

    this.startGame();
  }

  // =========================================================
  // RESTAURAR JUEGO NORMAL
  // RESPETANDO LAS CATEGORÍAS SELECCIONADAS
  // =========================================================
  restoreNormalGame(): void {
    const selected = new Set(
      this.selectedCategories.map((category) => category.trim().toLowerCase()),
    );

    this.pairs = this.allCategoriesSelected
      ? [...this.allPairs]
      : this.allPairs.filter((pair) =>
          selected.has((pair.categoriaPalabra ?? '').trim().toLowerCase()),
        );

    this.selectedPairCount = this.pairs.length;

    this.practicingOnlyErrors = false;
  }

  // =========================================================
  // MOSTRAR PISTAS
  // =========================================================
  showHintsPanel(): void {
    if (this.gameFinished || this.changingPage) {
      return;
    }

    if (this.hintTimer) {
      clearTimeout(this.hintTimer);
    }

    const currentExercises = this.pages[this.currentPage] ?? [];

    const pendingExercises = currentExercises.filter(
      (exercise) => !exercise.completed,
    );

    this.hints = pendingExercises

      .map((exercise) => {
        const pair = this.pairs.find((pair) => pair.id === exercise.id);

        if (!pair) {
          return null;
        }

        return {
          ...pair,
          id: exercise.id,
          left: exercise.leftOriginal,
          right: exercise.rightOriginal,
        };
      })

      .filter((pair): pair is GamePair => pair !== null)
      .slice(0, 6);

    if (this.hints.length === 0) {
      return;
    }

    this.showHints = true;

    this.hintTimer = setTimeout(() => {
      this.showHints = false;

      this.hints = [];

      this.hintTimer = null;
    }, 5000);
  }

  // =========================================================
  // CERRAR PISTAS
  // =========================================================
  closeHints(): void {
    this.showHints = false;

    this.hints = [];

    if (this.hintTimer) {
      clearTimeout(this.hintTimer);

      this.hintTimer = null;
    }
  }

  // =========================================================
  // COMPROBAR PÁGINA
  // =========================================================
  checkPageComplete(): void {
    const page = this.pages[this.currentPage];

    if (!page) {
      return;
    }

    const complete = page.every((exercise) => exercise.completed);

    if (!complete) {
      return;
    }

    // =====================================================
    // ÚLTIMA PÁGINA
    // =====================================================
    if (this.currentPage === this.pages.length - 1) {
      this.gameFinished = true;

      this.gameWon = true;

      // ===================================================
      // DETENER CRONÓMETRO
      // ===================================================
      this.finalizarTiempo();

      if (this.practicingOnlyErrors && this.errors === 0) {
        this.restoreNormalGame();
      }

      return;
    }

    // =====================================================
    // SIGUIENTE PÁGINA
    // =====================================================
    this.changingPage = true;

    setTimeout(() => {
      this.currentPage++;

      this.changingPage = false;

      setTimeout(() => {
        const firstInput = document.querySelector<HTMLInputElement>(
          '.letter-input:not(:disabled)',
        );

        if (firstInput) {
          this.focusNextLetter(firstInput);
          firstInput.select();
        }
      }, 150);
    }, 800);
  }

  // =========================================================
  // TOTAL PÁGINAS
  // =========================================================
  get totalPages(): number {
    return this.pages.length;
  }

  // =========================================================
  // INTENTOS RESTANTES
  // =========================================================
  get remainingAttempts(): number {
    return Math.max(this.maxErrors - this.errors, 0);
  }

  // =========================================================
  // PAREJAS COMPLETADAS
  // =========================================================
  get completedPairs(): number {
    return this.exercises.filter((exercise) => exercise.completed).length;
  }

  // =========================================================
  // COMPLETADAS PÁGINA ACTUAL
  // =========================================================
  get currentPageCompleted(): number {
    const page = this.pages[this.currentPage];

    if (!page) {
      return 0;
    }

    return page.filter((exercise) => exercise.completed).length;
  }

  // =========================================================
  // BUSCADOR
  // =========================================================
  get filteredPairs(): GamePair[] {
    const term = this.searchTerm.trim().toLowerCase();

    if (!term) {
      return this.pairs;
    }

    return this.pairs.filter(
      (pair) =>
        pair.left.toLowerCase().includes(term) ||
        pair.right.toLowerCase().includes(term) ||
        pair.meaning.toLowerCase().includes(term) ||
        (pair.categoriaPalabra || '').toLowerCase().includes(term),
    );
  }

  // =========================================================
  // COMPROBAR SI ESTÁN SELECCIONADAS TODAS
  // =========================================================
  get allCategoriesSelected(): boolean {
    return (
      this.categories.length > 0 &&
      this.selectedCategories.length === this.categories.length
    );
  }

  // =========================================================
  // TEXTO MOSTRADO EN EL SELECTOR
  // =========================================================
  get selectedCategoriesLabel(): string {
    if (this.selectedCategories.length === 0) {
      return 'Selecciona una categoría';
    }

    if (this.allCategoriesSelected) {
      return 'Todas las palabras';
    }

    return this.selectedCategories
      .map((category) => category.charAt(0).toUpperCase() + category.slice(1))
      .join(', ');
  }

  // =========================================================
  // MOSTRAR CATEGORÍAS ORDENADAS ALFABÉTICAMENTE
  // =========================================================
  get categoryDisplayName(): string {
    if (this.selectedCategories.length === 0) {
      return 'Sin categoría';
    }

    // =========================================================
    // TODAS LAS CATEGORÍAS SELECCIONADAS
    // =========================================================
    if (this.allCategoriesSelected) {
      return 'Todas las palabras';
    }

    // =========================================================
    // ORDENAR ALFABÉTICAMENTE
    // =========================================================
    return [...this.selectedCategories]
      .sort((a, b) =>
        a.localeCompare(b, 'es', {
          sensitivity: 'base',
        }),
      )
      .join(', ');
  }

  // =========================================================
  // MEZCLAR ARRAY
  // =========================================================
  shuffle<T>(array: T[]): T[] {
    const result = [...array];

    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));

      [result[i], result[j]] = [result[j], result[i]];
    }

    return result;
  }

  // =========================================================
  // DIVIDIR EN PÁGINAS
  // =========================================================
  chunk<T>(
    array: T[],

    size: number,
  ): T[][] {
    const result: T[][] = [];

    for (let i = 0; i < array.length; i += size) {
      result.push(array.slice(i, i + size));
    }

    return result;
  }

  // =========================================================
  // FINALIZAR TIEMPO
  // =========================================================
  private finalizarTiempo(): void {
    if (this.tiempoInicio <= 0) {
      this.tiempoSegundos = 0;

      return;
    }

    // Evitar recalcular el tiempo si ya terminó
    if (this.tiempoFin > 0) {
      return;
    }

    this.tiempoFin = Date.now();

    this.tiempoSegundos = Math.max(
      0,
      Math.floor((this.tiempoFin - this.tiempoInicio) / 1000),
    );
  }

  // =========================================================
  // GUARDAR PUNTAJE
  // =========================================================

  guardarPuntaje(): void {
    // =====================================================
    // SOLO PERMITIR GUARDAR CUANDO:
    // - EL JUEGO TERMINÓ
    // - EL JUGADOR GANÓ
    // - EXISTEN EJERCICIOS
    // - CORRECTAS > ERRORES
    // =====================================================
    if (!this.puedeGuardarPuntaje) {
      console.warn('No se puede guardar el puntaje.', {
        correctas: this.totalCorrectWords,
        errores: this.errors,
      });

      return;
    }

    // =====================================================
    // ASEGURAR TIEMPO FINAL
    // =====================================================
    if (this.tiempoFin === 0 && this.tiempoInicio > 0) {
      this.finalizarTiempo();
    }

    // =====================================================
    // CATEGORÍA
    // =====================================================
    const categoriasOrdenadas = this.categoryDisplayName;

    const repasoParaPuntuacion =
      this.reviewType === 'meaning' ? 'Verbo → Significado' : 'Verbo → Pareja';

    // =====================================================
    // IR A PUNTUACIÓN
    // =====================================================
    this.router.navigate(
      ['/puntuacion'],

      {
        state: {
          juego: 'completar-palabra',
          categoria: categoriasOrdenadas,
          // ===============================================
          // ACIERTOS SIN ERRORES
          // ===============================================
          correctas: this.totalCorrectWords,
          // ===============================================
          // TOTAL JUGADO
          // ===============================================
          total: this.exercises.length,
          // ===============================================
          // ERRORES TOTALES
          // ===============================================
          errores: this.errors,
          // ===============================================
          // REPASO
          // ===============================================
          repaso: repasoParaPuntuacion,
          // ===============================================
          // TIEMPO EMPLEADO
          // ===============================================
          tiempoSegundos: this.tiempoSegundos,
        },
      },
    );
  }

  printVocabulary(): void {
    if (!this.pairs || this.pairs.length === 0) {
      return;
    }

    const category = this.categoryDisplayName;

    const vocabularyRows = this.pairs
      .map((pair, index) => {
        const imageHtml = pair.image
          ? `
          <img
            src="${pair.image}"
            alt="${pair.left}"
            class="vocabulary-image"
          >
        `
          : '';

        return `
        <tr>
          <td>${index + 1}</td>

          <td class="image-cell">
            ${imageHtml}
          </td>

          <td class="english-word">
            ${this.escapeHtml(pair.left)}
          </td>

          <td>
            ${this.escapeHtml(pair.right)}
          </td>

          <td>
            ${this.escapeHtml(pair.meaning)}
          </td>

          <td>
            ${this.escapeHtml(pair.categoriaPalabra)}
          </td>
        </tr>
      `;
      })
      .join('');

    const printWindow = window.open('', '_blank', 'width=1000,height=800');

    if (!printWindow) {
      alert(
        'El navegador bloqueó la ventana de impresión. Permite las ventanas emergentes e inténtalo nuevamente.',
      );
      return;
    }

    printWindow.document.open();

    printWindow.document.write(`
    <!DOCTYPE html>

    <html lang="es">

    <head>

      <meta charset="UTF-8">

      <meta
        name="viewport"
        content="width=device-width, initial-scale=1.0"
      >

      <title>Vocabulario - ${this.escapeHtml(category)}</title>

      <style>

        @page {
          size: A4;
          margin: 15mm;
        }

        * {
          box-sizing: border-box;
        }

        body {
          margin: 0;
          font-family: Arial, sans-serif;
          color: #222;
          background: white;
        }

        .print-container {
          width: 100%;
        }

        h1 {
          margin: 0 0 8px;
          text-align: center;
          font-size: 26px;
        }

        .category {
          margin: 0 0 22px;
          text-align: center;
          font-size: 18px;
        }

        .category strong {
          color: #2f8f00;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }

        th {
          background: #4f72b8;
          color: black;
          font-size: 15px;
          padding: 10px 6px;
          border: 1px solid #d5d5d5;
        }

        td {
          padding: 8px 6px;
          border: 1px solid #d5d5d5;
          text-align: center;
          vertical-align: middle;
          font-size: 15px;
          text-transform: capitalize;
        }

        th:nth-child(1),
        td:nth-child(1) {
          width: 6%;
        }

        th:nth-child(2),
        td:nth-child(2) {
          width: 12%;
        }

        th:nth-child(3),
        td:nth-child(3) {
          width: 20%;
        }

        th:nth-child(4),
        td:nth-child(4) {
          width: 20%;
        }

        th:nth-child(5),
        td:nth-child(5) {
          width: 24%;
        }

        th:nth-child(6),
        td:nth-child(6) {
          width: 18%;
        }

        .vocabulary-image {
          width: 55px;
          height: 55px;
          object-fit: contain;
          display: block;
          margin: auto;
        }

        .english-word {
          font-weight: bold;
        }

        tr {
          page-break-inside: avoid;
        }

        .print-footer {
          margin-top: 15px;
          text-align: center;
          font-size: 12px;
          color: #666;
        }

      </style>

    </head>

    <body>

      <div class="print-container">

        <h1>📚 Vocabulario</h1>

        <p class="category">
          Categoria Palabra:
          <strong>
            ${this.escapeHtml(category)}
          </strong>
        </p>

        <table>

          <thead>
            <tr>
              <th>N.º</th>
              <th>Imagen</th>
              <th>Palabra</th>
              <th>Pareja</th>
              <th>Significado</th>
              <th>Categoria</th>
            </tr>
          </thead>

          <tbody>
            ${vocabularyRows}
          </tbody>

        </table>

      </div>

      <script>

        window.addEventListener('load', function () {

          const images = Array.from(
            document.querySelectorAll('img')
          );

          if (images.length === 0) {
            window.print();
            return;
          }

          Promise.all(
            images.map(function (img) {

              if (img.complete) {
                return Promise.resolve();
              }

              return new Promise(function (resolve) {
                img.onload = resolve;
                img.onerror = resolve;
              });

            })
          ).then(function () {

            setTimeout(function () {
              window.print();
            }, 300);

          });

        });

      <\/script>

    </body>

    </html>
  `);

    printWindow.document.close();
  }

  private escapeHtml(value: string | null | undefined): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
