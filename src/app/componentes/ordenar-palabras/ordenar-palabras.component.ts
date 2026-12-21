import { CommonModule } from '@angular/common';
import { Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { groupVerbs } from '../verb-patterns';
import { JuegoPalabrasBase } from '../juegos-palabras/juego-palabras.base';
import { ExercisePair, LetterCell } from '../juegos-palabras/modelos';
import { chunk, shuffle } from '../juegos-palabras/utilidades';

interface BankExercise extends ExercisePair {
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
export class OrdenarPalabrasComponent extends JuegoPalabrasBase<BankExercise> {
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

    // DIVIDIR EN PÁGINAS
    this.pages = chunk(this.exercises, this.wordsPerPage);

    // FOCO INICIAL: PRIMERA PALABRA DE LA PRIMERA PAREJA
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

  selectedSlot: {
    exerciseId: string;
    side: 'left' | 'right';
    index: number;
  } | null = null;

  makeLetterBank(cells: LetterCell[]): { letter: string; used: boolean }[] {
    return shuffle(
      cells
        .filter((c) => c.hidden && !c.isSpace)
        .map((c) => ({ letter: c.letter.toLowerCase(), used: false })),
    );
  }

  selectSlot(
    exercise: BankExercise,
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
    exercise: BankExercise,
    side: 'left' | 'right',
    index: number,
  ): boolean {
    return (
      this.selectedSlot?.exerciseId === exercise.id &&
      this.selectedSlot.side === side &&
      this.selectedSlot.index === index
    );
  }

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

  private enfocarSiguientePendiente(
    actual?: BankExercise,
    ladoActual?: 'left' | 'right',
    indiceActual = -1,
  ): void {
    if (this.gameFinished || this.changingPage || this.showHints) return;

    const visibles = this.pages[this.currentPage] ?? [];
    if (!visibles.length) return;

    const seleccionar = (
      ejercicio: BankExercise,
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
    exercise: BankExercise,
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

  onLetterInput(
    cell: LetterCell,

    event: Event,

    exercise: BankExercise,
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

    let value = input.value.slice(-1).toLowerCase();

    value = value.replace(/[^a-zñ]/gi, '');

    cell.value = value;

    input.value = value;

    if (!value) {
      cell.correct = null;
      return;
    }

    // LETRA CORRECTA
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

      // VERIFICAR SI LA PAREJA YA ESTÁ COMPLETA
      this.checkExerciseComplete(exercise);

      // ESPERAR A QUE ANGULAR ACTUALICE LOS INPUTS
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

  checkExerciseComplete(exercise: BankExercise): void {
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
}
