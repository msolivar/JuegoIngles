import { Directive } from '@angular/core';
import { Router } from '@angular/router';
import {
  FirebaseWordsService,
  PairFirebase,
} from '../../servicios/firebase-words.service';
import { SpeechService } from '../../servicios/speech.service';
import { isIrregular } from '../verb-patterns';
import { ExercisePair, GamePair, LetterCell } from './modelos';
import { imprimirVocabulario } from './imprimir-vocabulario';
import { shuffle } from './utilidades';

@Directive()
export abstract class JuegoPalabrasBase<TExercise extends ExercisePair> {
  abstract get maxErrors(): number;
  abstract startGame(): void;
  allPairs: GamePair[] = [];
  pairs: GamePair[] = [];

  categories: string[] = [];
  selectedCategory = '';
  selectedCategories: string[] = [];
  categoryDropdownOpen = false;
  categorySelected = false;

  gameStarted = false;
  reviewType: 'right' | 'meaning' = 'right';
  get hasIrregularVerbs(): boolean {
    return this.selectedCategories.some(isIrregular);
  }

  wordOrder:
    | 'categories'
    | 'random'
    | 'original'
    | 'decreciente'
    | 'ascending'
    | 'descending' = 'random';
  categoryMessage = '';
  readonly ALL_CATEGORIES = '__ALL__';
  loadingWords = true;
  loadError = '';

  readonly wordsPerPage = 6;
  selectedPairCount = 12;
  currentPage = 0;
  errors = 0;

  tiempoInicio = 0;
  tiempoFin = 0;
  tiempoSegundos = 0;

  audioEnabled = false;
  audioRate = 1;

  exercises: TExercise[] = [];
  pages: TExercise[][] = [];
  gameFinished = false;
  gameWon = false;
  changingPage = false;
  practicingOnlyErrors = false;

  showResultsDetail = false;
  resultsView: 'correct' | 'errors' | null = null;
  searchTerm = '';

  showHints = false;
  hints: GamePair[] = [];
  private hintTimer?: ReturnType<typeof setTimeout> | null;

  selectedImage: string | null = null;
  selectedImageWord = '';
  selectedImageMeaning = '';
  hiddenPercentage = 0.45;

  constructor(
    private wordsService: FirebaseWordsService,
    private router: Router,
    private speechService: SpeechService,
  ) {
    this.loadWords();
  }

  loadWords(): void {
    this.loadingWords = true;
    this.loadError = '';
    this.categoryMessage = '';
    this.wordsService.getPairs((firebasePairs: PairFirebase[]) => {
      // GUARDAR SOLO REGISTROS CON ID VÁLIDO
      this.allPairs = firebasePairs.filter(
        (pair): pair is GamePair =>
          typeof pair.id === 'string' && pair.id.length > 0,
      );
      this.loadingWords = false;

      // SI NO HAY PALABRAS
      if (this.allPairs.length === 0) {
        this.loadError = 'No hay palabras disponibles para jugar.';
        this.categories = [];
        this.pairs = [];
        this.exercises = [];
        this.pages = [];

        return;
      }

      // OBTENER CATEGORÍAS ÚNICAS
      this.categories = Array.from(
        new Set(
          this.allPairs
            .map((pair) => pair.categoriaPalabra?.trim())
            .filter((category): category is string => !!category),
        ),
      ).sort((a, b) => a.localeCompare(b));

      // REINICIAR JUEGO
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

      // REINICIAR TIEMPO
      this.tiempoInicio = 0;
      this.tiempoFin = 0;
      this.tiempoSegundos = 0;
      this.selectedPairCount = Math.min(12, this.allPairs.length);
    });
  }

  toggleAllCategories(checked: boolean): void {
    this.selectedCategories = checked ? [...this.categories] : [];
    this.syncSelectedCategories();
    if (checked) {
      this.categoryDropdownOpen = false;
    }
  }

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

  private syncSelectedCategories(): void {
    this.selectedCategory = this.allCategoriesSelected
      ? this.ALL_CATEGORIES
      : (this.selectedCategories[0] ?? '');
    this.onCategoryChange();
  }

  isFirstHiddenCellIndex(cells: LetterCell[], currentIndex: number): boolean {
    const firstHiddenIndex = cells.findIndex(
      (cell) => !cell.isSpace && cell.hidden,
    );
    return currentIndex === firstHiddenIndex;
  }

  playAudio(text: string, language: 'en-US' | 'es-ES' = 'en-US'): void {
    // SI EL TRADUCTOR ESTÁ DESACTIVADO, NO HACER NADA
    if (!this.audioEnabled) {
      return;
    }

    // USAR EL SERVICIO GENÉRICO DE VOZ
    this.speechService.playAudio(text, language, this.audioRate);
  }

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

    // REINICIAR TIEMPO

    this.tiempoInicio = 0;
    this.tiempoFin = 0;
    this.tiempoSegundos = 0;
  }

  createWordCells(word: string): LetterCell[] {
    // SEPARAR LA PALABRA EN CARACTERES
    const characters = word.split('');

    // OBTENER POSICIONES VÁLIDAS
    // NO INCLUIR ESPACIOS
    const validIndexes = characters
      .map((character, index) => ({
        character,
        index,
      }))
      .filter((item) => !/\s/.test(item.character))
      .map((item) => item.index);

    // CONTAR LETRAS DE LA PALABRA
    const totalLetters = validIndexes.length;

    // DEFINIR CANTIDAD MÍNIMA Y MÁXIMA DE CUADROS
    // SEGÚN LA LONGITUD DE LA PALABRA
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

    // DEJAR AL MENOS UNA LETRA VISIBLE
    if (totalLetters > 1) {
      maxHidden = Math.min(maxHidden, totalLetters - 1);
    }

    // EVITAR QUE EL MÍNIMO SUPERE AL MÁXIMO
    minHidden = Math.min(minHidden, maxHidden);

    // ELEGIR CANTIDAD ALEATORIA DE CUADROS
    // INCLUYE EL MÍNIMO Y EL MÁXIMO
    const numberToHide =
      totalLetters === 0
        ? 0
        : Math.floor(Math.random() * (maxHidden - minHidden + 1)) + minHidden;

    // MEZCLAR ALEATORIAMENTE LAS POSICIONES
    const shuffledIndexes = shuffle(validIndexes);

    // SELECCIONAR LAS LETRAS QUE SE OCULTARÁN
    const hiddenIndexes = new Set(shuffledIndexes.slice(0, numberToHide));

    // CREAR LAS CELDAS DE LA PALABRA
    return characters.map((character, index) => {
      // CONSERVAR ESPACIOS SIN OCULTARLOS
      if (/\s/.test(character)) {
        return {
          letter: character,
          hidden: false,
          value: '',
          correct: null,
          isSpace: true,
        };
      }

      // CREAR LETRAS VISIBLES Y OCULTAS
      return {
        letter: character,
        hidden: hiddenIndexes.has(index),
        value: '',
        correct: null,
        isSpace: false,
      };
    });
  }

  focusNextLetter(currentInput: HTMLInputElement): void {
    // NO CAMBIAR FOCO SI EL JUEGO TERMINÓ O CAMBIA DE PÁGINA
    if (this.gameFinished || this.changingPage || this.showHints) {
      return;
    }

    // OBTENER TODOS LOS INPUTS EN ORDEN VISUAL
    // INCLUYE LOS DESHABILITADOS PARA CONSERVAR LA POSICIÓN
    const inputs = Array.from(
      document.querySelectorAll<HTMLInputElement>(
        '.exercise-list .letter-input',
      ),
    );
    const currentIndex = inputs.indexOf(currentInput);

    // BUSCAR LA SIGUIENTE LETRA PENDIENTE
    const isPending = (input: HTMLInputElement): boolean => {
      return !input.disabled && !input.classList.contains('correct-letter');
    };
    let nextInput: HTMLInputElement | undefined;

    // PRIMERO BUSCAR HACIA ADELANTE
    if (currentIndex !== -1) {
      nextInput = inputs.slice(currentIndex + 1).find(isPending);
    }

    // SI NO HAY MÁS ADELANTE, BUSCAR UNA LETRA PENDIENTE
    // EN LA PANTALLA ACTUAL
    if (!nextInput) {
      nextInput = inputs.find(isPending);
    }

    // COLOCAR FOCO EN LA SIGUIENTE LETRA
    if (nextInput) {
      nextInput.focus();
      nextInput.select();

      return;
    }

    // SI NO QUEDAN LETRAS PENDIENTES
    currentInput.blur();
  }

  get correctWords(): TExercise[] {
    return this.exercises.filter(
      (exercise) => exercise.completed && exercise.errorCount === 0,
    );
  }

  get wordsWithErrors(): TExercise[] {
    return this.exercises.filter((exercise) => exercise.errorCount > 0);
  }

  get totalCorrectWords(): number {
    return this.correctWords.length;
  }

  get puedeGuardarPuntaje(): boolean {
    return (
      this.gameFinished &&
      this.gameWon &&
      this.exercises.length > 0 &&
      this.totalCorrectWords > this.errors
    );
  }

  get totalWordsWithErrors(): number {
    return this.wordsWithErrors.length;
  }

  showCorrectWords(): void {
    this.resultsView = 'correct';
    this.showResultsDetail = true;
  }

  showErrorWords(): void {
    this.resultsView = 'errors';
    this.showResultsDetail = true;
  }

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

  closeHints(): void {
    this.showHints = false;
    this.hints = [];
    if (this.hintTimer) {
      clearTimeout(this.hintTimer);
      this.hintTimer = null;
    }
  }

  checkPageComplete(): void {
    const page = this.pages[this.currentPage];
    if (!page) {
      return;
    }

    const complete = page.every((exercise) => exercise.completed);
    if (!complete) {
      return;
    }

    // ÚLTIMA PÁGINA
    if (this.currentPage === this.pages.length - 1) {
      this.gameFinished = true;
      this.gameWon = true;

      // DETENER CRONÓMETRO
      this.finalizarTiempo();
      if (this.practicingOnlyErrors && this.errors === 0) {
        this.restoreNormalGame();
      }

      return;
    }

    // SIGUIENTE PÁGINA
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

  get totalPages(): number {
    return this.pages.length;
  }

  get remainingAttempts(): number {
    return Math.max(this.maxErrors - this.errors, 0);
  }

  get completedPairs(): number {
    return this.exercises.filter((exercise) => exercise.completed).length;
  }

  get currentPageCompleted(): number {
    const page = this.pages[this.currentPage];
    if (!page) {
      return 0;
    }

    return page.filter((exercise) => exercise.completed).length;
  }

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

  get allCategoriesSelected(): boolean {
    return (
      this.categories.length > 0 &&
      this.selectedCategories.length === this.categories.length
    );
  }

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

  get categoryDisplayName(): string {
    if (this.selectedCategories.length === 0) {
      return 'Sin categoría';
    }

    // TODAS LAS CATEGORÍAS SELECCIONADAS
    if (this.allCategoriesSelected) {
      return 'Todas las palabras';
    }

    // ORDENAR ALFABÉTICAMENTE
    return [...this.selectedCategories]
      .sort((a, b) =>
        a.localeCompare(b, 'es', {
          sensitivity: 'base',
        }),
      )
      .join(', ');
  }

  protected finalizarTiempo(): void {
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

  guardarPuntaje(): void {
    // SOLO PERMITIR GUARDAR CUANDO:
    // - EL JUEGO TERMINÓ
    // - EL JUGADOR GANÓ
    // - EXISTEN EJERCICIOS
    // - CORRECTAS > ERRORES
    if (!this.puedeGuardarPuntaje) {
      console.warn('No se puede guardar el puntaje.', {
        correctas: this.totalCorrectWords,
        errores: this.errors,
      });

      return;
    }

    // ASEGURAR TIEMPO FINAL
    if (this.tiempoFin === 0 && this.tiempoInicio > 0) {
      this.finalizarTiempo();
    }

    // CATEGORÍA
    const categoriasOrdenadas = this.categoryDisplayName;
    const repasoParaPuntuacion =
      this.reviewType === 'meaning' ? 'Verbo → Significado' : 'Verbo → Pareja';

    // IR A PUNTUACIÓN
    this.router.navigate(
      ['/puntuacion'],

      {
        state: {
          juego: 'completar-palabra',
          categoria: categoriasOrdenadas,
          // ACIERTOS SIN ERRORES
          correctas: this.totalCorrectWords,
          // TOTAL JUGADO
          total: this.exercises.length,
          // ERRORES TOTALES
          errores: this.errors,
          // REPASO
          repaso: repasoParaPuntuacion,
          // TIEMPO EMPLEADO
          tiempoSegundos: this.tiempoSegundos,
        },
      },
    );
  }

  getExerciseImage(id: string): string {
    return this.allPairs.find((pair) => pair.id === id)?.image ?? '';
  }

  showExerciseImage(exercise: TExercise): void {
    const src = this.getExerciseImage(exercise.id);
    if (!src) return;
    this.selectedImage = src;
    this.selectedImageWord = exercise.leftOriginal;
    this.selectedImageMeaning = exercise.meaning;
  }

  closeExerciseImage(): void {
    this.selectedImage = null;
  }

  printVocabulary(): void {
    imprimirVocabulario(this.pairs, this.categoryDisplayName);
  }
}
