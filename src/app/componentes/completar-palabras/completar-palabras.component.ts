import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { groupVerbs } from '../verb-patterns';
import { JuegoPalabrasBase } from '../juegos-palabras/juego-palabras.base';
import { ExercisePair, LetterCell } from '../juegos-palabras/modelos';
import { chunk, shuffle } from '../juegos-palabras/utilidades';

@Component({
  selector: 'app-completar-palabras',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './completar-palabras.component.html',
  styleUrls: ['./completar-palabras.component.css'],
})
export class CompletarPalabrasComponent extends JuegoPalabrasBase<ExercisePair> {
  private readonly actualizarPosicionPistas = (): void => {
    const viewport = window.visualViewport;
    if (!viewport) return;

    // Distancia cubierta por el teclado respecto al viewport de diseño.
    const espacioCubierto = Math.max(
      0,
      window.innerHeight - viewport.height - viewport.offsetTop,
    );
    document.documentElement.style.setProperty(
      '--pistas-teclado-offset',
      `${Math.round(espacioCubierto)}px`,
    );
  };

  ngOnInit(): void {
    window.visualViewport?.addEventListener('resize', this.actualizarPosicionPistas);
    window.visualViewport?.addEventListener('scroll', this.actualizarPosicionPistas);
    window.addEventListener('resize', this.actualizarPosicionPistas);
    this.actualizarPosicionPistas();
  }

  ngOnDestroy(): void {
    window.visualViewport?.removeEventListener('resize', this.actualizarPosicionPistas);
    window.visualViewport?.removeEventListener('scroll', this.actualizarPosicionPistas);
    window.removeEventListener('resize', this.actualizarPosicionPistas);
    document.documentElement.style.removeProperty('--pistas-teclado-offset');
    document.documentElement.style.removeProperty('--pistas-viewport-top');
    document.documentElement.classList.remove('pistas-teclado-visible');
  }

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
    return Math.max(15, cantidadParejas * 2);
  }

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

    // INICIAR CRONÓMETRO
    this.tiempoInicio = Date.now();

    this.tiempoFin = 0;

    this.tiempoSegundos = 0;

    // VALIDAR CANTIDAD
    if (!this.selectedPairCount || this.selectedPairCount < 1) {
      this.selectedPairCount = 1;
    }

    if (this.selectedPairCount > this.pairs.length) {
      this.selectedPairCount = this.pairs.length;
    }

    // ORDENAR Y ELEGIR PAREJAS
    const sourcePairs = [...this.pairs];

    let orderedPairs = [...sourcePairs];

    switch (this.wordOrder) {
      case 'categories':
        orderedPairs = groupVerbs(orderedPairs);
        break;

      // ALEATORIO
      case 'random':
        orderedPairs = shuffle(orderedPairs);
        break;

      // ORDEN ORIGINAL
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

      // ORDEN DECRECIENTE
      case 'decreciente':
        orderedPairs.sort((a, b) => {
          const fechaA = Number(a.fechaYHoraDeCreacion);
          const fechaB = Number(b.fechaYHoraDeCreacion);
          const ordenA = Number.isFinite(fechaA) ? fechaA : 0;
          const ordenB = Number.isFinite(fechaB) ? fechaB : 0;
          return ordenB - ordenA;
        });
        break;

      // ASCENDENTE A → Z
      case 'ascending':
        orderedPairs.sort((a, b) =>
          a.left.localeCompare(b.left, undefined, {
            sensitivity: 'base',
          }),
        );
        break;

      // DESCENDENTE Z → A
      case 'descending':
        orderedPairs.sort((a, b) =>
          b.left.localeCompare(a.left, undefined, {
            sensitivity: 'base',
          }),
        );
        break;
    }

    // ELEGIR LA CANTIDAD SOLICITADA
    const selectedPairs = orderedPairs.slice(0, this.selectedPairCount);

    // CREAR EJERCICIOS
    this.exercises = selectedPairs.map((pair) => ({
      id: pair.id,

      leftOriginal: pair.left,

      rightOriginal: this.reviewType === 'meaning' ? pair.meaning : pair.right,

      meaning: pair.meaning,

      leftCells: this.createWordCells(pair.left),

      rightCells: this.createWordCells(
        this.reviewType === 'meaning' ? pair.meaning : pair.right,
      ),

      completed: false,

      errorCount: 0,
    }));

    // DIVIDIR EN PÁGINAS
    this.pages = chunk(this.exercises, this.wordsPerPage);

    // FOCO AUTOMÁTICO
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

    // LETRA CORRECTA
    if (value === cell.letter.toLowerCase()) {
      cell.correct = true;

      // VERIFICAR SI LA PAREJA YA ESTÁ COMPLETA
      this.checkExerciseComplete(exercise);

      // ESPERAR A QUE ANGULAR ACTUALICE LOS INPUTS
      setTimeout(() => {
        if (!this.gameFinished && !this.changingPage) {
          this.focusNextLetter(input);
        }
      }, 50);

      return;
    }

    // INCORRECTA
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

    // PERDIÓ POR ERRORES

    if (this.errors >= this.maxErrors) {
      setTimeout(() => {
        this.gameFinished = true;

        this.gameWon = false;

        // DETENER TIEMPO

        this.finalizarTiempo();
      }, 500);
    }
  }

  checkExerciseComplete(exercise: ExercisePair): void {
    const leftComplete = exercise.leftCells.every(
      (cell) => cell.isSpace || !cell.hidden || cell.correct === true,
    );

    const rightComplete = exercise.rightCells.every(
      (cell) => cell.isSpace || !cell.hidden || cell.correct === true,
    );

    exercise.completed = leftComplete && rightComplete;

    if (exercise.completed) {
      this.checkPageComplete();
    }
  }
}
