import {
  Component,
  computed,
  signal,
  OnInit,
  OnDestroy,
  AfterViewInit,
  ViewChild,
  ElementRef,
} from '@angular/core';

import { CommonModule } from '@angular/common';

import { FormsModule } from '@angular/forms';

import Chart from 'chart.js/auto';

import {
  ServicioCrudFirebaseService,
  Actividad,
  RegistroActividad,
  EstadisticaActividad,
  FRECUENCIAS,
  Frecuencia,
} from '../../servicios/crud-firebase.service';

@Component({
  selector: 'app-historial',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './historial.component.html',
  styleUrl: './historial.component.css',
})
export class HistorialComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('graficoCumplimiento')
  graficoCanvas!: ElementRef<HTMLCanvasElement>;

  actividades: Actividad[] = [];

  registros: RegistroActividad[] = [];

  private readonly registrosPorPagina = 10;
  private readonly botonesPorGrupo = 10;
  private readonly historialActividad = signal<RegistroActividad[]>([]);
  private readonly paginaDetalle = signal(1);

  readonly detalle = computed(() => {
    const historial = this.historialActividad();
    const pagina = this.paginaDetalle();
    const total = historial.length;
    const totalPaginas = Math.ceil(total / this.registrosPorPagina);
    const inicio = (pagina - 1) * this.registrosPorPagina;
    const fin = Math.min(inicio + this.registrosPorPagina, total);

    const grupo = Math.floor((pagina - 1) / this.botonesPorGrupo);
    const primera = grupo * this.botonesPorGrupo + 1;
    const ultima = Math.min(primera + this.botonesPorGrupo - 1, totalPaginas);
    const paginas = Array.from(
      { length: ultima - primera + 1 },
      (_, i) => primera + i,
    );

    return {
      pagina,
      paginas,
      totalPaginas,
      total,
      desde: inicio + 1,
      hasta: fin,
      registros: historial.slice(inicio, fin),
    };
  });

  irAPaginaDetalle(pagina: number): void {
    if (pagina >= 1 && pagina <= this.detalle().totalPaginas) {
      this.paginaDetalle.set(pagina);
    }
  }

  idActividadSeleccionada: string = '';

  filtroFrecuencia: 'T' | 'D' | 'I' = 'T';

  frecuencias = FRECUENCIAS;

  // BUSCADOR

  textoBusqueda: string = '';

  // ORDENAMIENTO

  ordenSeleccionado: 'reciente' | 'alfabetico' = 'reciente';

  // PAGINACIÓN

  cantidadPorPagina: '10' | '30' | 'todo' = '10';

  paginaActual: number = 1;

  estadisticas: EstadisticaActividad = {
    ultimaFechaCumplida: 'Sin registros',

    totalCumplidas: 0,

    ultimaFechaNoCumplida: 'Sin registros',

    totalNoCumplidas: 0,

    totalRegistros: 0,

    porcentajeCumplimiento: 0,
  };

  private grafico?: Chart;

  private vistaLista: boolean = false;

  private suscripciones: (() => void)[] = [];

  constructor(private crudFirebase: ServicioCrudFirebaseService) {}

  ngOnInit(): void {
    this.cargarActividades();

    this.cargarRegistros();
  }

  ngAfterViewInit(): void {
    this.vistaLista = true;

    this.validarSeleccion();

    this.actualizarHistorial();
  }

  ngOnDestroy(): void {
    this.grafico?.destroy();

    this.suscripciones.forEach((cancelar) => cancelar());
  }

  // ========================================
  // CARGAR ACTIVIDADES
  // ========================================

  cargarActividades(): void {
    const cancelar = this.crudFirebase.obtenerActividades(
      (actividades: Actividad[]) => {
        this.actividades = actividades;

        this.validarSeleccion();

        this.actualizarHistorial();
      },
    );

    this.suscripciones.push(cancelar);
  }

  // ========================================
  // CARGAR REGISTROS
  // ========================================

  cargarRegistros(): void {
    const cancelar = this.crudFirebase.obtenerRegistros(
      (registros: RegistroActividad[]) => {
        this.registros = registros;

        this.actualizarHistorial();
      },
    );

    this.suscripciones.push(cancelar);
  }

  // NORMALIZAR TEXTO PARA LA BÚSQUEDA

  normalizarTexto(texto: string): string {
    return texto
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  // FILTRAR Y ORDENAR ACTIVIDADES

  get actividadesFiltradas(): Actividad[] {
    const busqueda = this.normalizarTexto(this.textoBusqueda);

    const resultado = this.actividades.filter((actividad) => {
      const coincideFrecuencia =
        this.filtroFrecuencia === 'T' ||
        actividad.frecuencia === this.filtroFrecuencia;

      const coincideBusqueda = this.normalizarTexto(
        actividad.descripcion,
      ).includes(busqueda);

      return coincideFrecuencia && coincideBusqueda;
    });

    // ORDEN ALFABÉTICO

    if (this.ordenSeleccionado === 'alfabetico') {
      return resultado.sort((a, b) =>
        a.descripcion.localeCompare(b.descripcion, 'es', {
          sensitivity: 'base',
        }),
      );
    }

    // ÚLTIMA ACTIVIDAD GUARDADA PRIMERO

    return resultado.sort(
      (a, b) =>
        (b.fechaCreacion ?? '').localeCompare(a.fechaCreacion ?? '') ||
        (b.id ?? '').localeCompare(a.id ?? ''),
    );
  }

  // CANTIDAD DE ACTIVIDADES POR PÁGINA

  get limitePagina(): number {
    return this.cantidadPorPagina === 'todo'
      ? Math.max(this.actividadesFiltradas.length, 1)
      : Number(this.cantidadPorPagina);
  }

  // TOTAL DE PÁGINAS

  get totalPaginas(): number {
    return Math.ceil(this.actividadesFiltradas.length / this.limitePagina);
  }

  // ACTIVIDADES DE LA PÁGINA ACTUAL

  get actividadesPaginadas(): Actividad[] {
    const inicio = (this.paginaActual - 1) * this.limitePagina;

    const fin = inicio + this.limitePagina;

    return this.actividadesFiltradas.slice(inicio, fin);
  }

  // POSICIÓN DE LA ACTIVIDAD SELECCIONADA

  get indiceActividadSeleccionada(): number {
    return this.actividadesFiltradas.findIndex(
      (actividad) => actividad.id === this.idActividadSeleccionada,
    );
  }

  // ACTIVIDAD SELECCIONADA

  get actividadSeleccionada(): Actividad | undefined {
    return this.actividadesFiltradas.find(
      (actividad) => actividad.id === this.idActividadSeleccionada,
    );
  }

  // CAMBIAR BÚSQUEDA, FRECUENCIA U ORDENAMIENTO

  cambiarFiltro(): void {
    this.paginaActual = 1;

    this.idActividadSeleccionada = '';

    this.validarSeleccion();

    this.actualizarHistorial();
  }

  // VALIDAR ACTIVIDAD SELECCIONADA

  validarSeleccion(): void {
    const actividades = this.actividadesFiltradas;

    let indice = actividades.findIndex(
      (actividad) => actividad.id === this.idActividadSeleccionada,
    );

    if (indice === -1) {
      this.idActividadSeleccionada = actividades[0]?.id ?? '';

      indice = actividades.length > 0 ? 0 : -1;
    }

    this.paginaActual =
      indice >= 0 ? Math.floor(indice / this.limitePagina) + 1 : 1;
  }

  // SELECCIONAR ACTIVIDAD POR POSICIÓN

  seleccionarActividad(indice: number): void {
    const actividades = this.actividadesFiltradas;

    if (indice < 0 || indice >= actividades.length) {
      return;
    }

    this.idActividadSeleccionada = actividades[indice].id ?? '';

    this.paginaActual = Math.floor(indice / this.limitePagina) + 1;

    this.actualizarHistorial();
  }

  // ACTIVIDAD ANTERIOR

  actividadAnterior(): void {
    this.seleccionarActividad(this.indiceActividadSeleccionada - 1);
  }

  // ACTIVIDAD SIGUIENTE

  actividadSiguiente(): void {
    this.seleccionarActividad(this.indiceActividadSeleccionada + 1);
  }

  // CAMBIAR CANTIDAD POR PÁGINA

  cambiarCantidadPorPagina(): void {
    this.validarSeleccion();

    this.actualizarHistorial();
  }

  // LIMPIAR BUSCADOR

  limpiarBusqueda(): void {
    this.textoBusqueda = '';

    this.cambiarFiltro();
  }

  // ========================================
  // ACTUALIZAR HISTORIAL
  // ========================================

  actualizarHistorial(): void {
    this.paginaDetalle.set(1);

    // VALIDAR ACTIVIDAD SELECCIONADA

    if (!this.idActividadSeleccionada) {
      this.historialActividad.set([]);

      this.estadisticas = {
        ultimaFechaCumplida: 'Sin registros',
        totalCumplidas: 0,
        ultimaFechaNoCumplida: 'Sin registros',
        totalNoCumplidas: 0,
        totalRegistros: 0,
        porcentajeCumplimiento: 0,
      };

      this.grafico?.destroy();
      this.grafico = undefined;

      return;
    }

    // OBTENER HISTORIAL DE LA ACTIVIDAD

    const historial = this.registros
      .filter(
        (registro) => registro.idActividad === this.idActividadSeleccionada,
      )
      .sort(
        (a, b) =>
          b.fecha.localeCompare(a.fecha) || b.hora.localeCompare(a.hora),
      );
    this.historialActividad.set(historial);

    // CALCULAR ESTADÍSTICAS

    this.estadisticas = this.crudFirebase.calcularEstadisticas(
      this.idActividadSeleccionada,
      this.registros,
    );

    // ACTUALIZAR GRÁFICO

    this.generarGrafico();
  }

  // ========================================
  // GENERAR GRÁFICO DE LOS ÚLTIMOS 10
  // REGISTROS DE CUMPLIMIENTO
  // ========================================

  generarGrafico(): void {
    if (
      !this.vistaLista ||
      !this.graficoCanvas ||
      !this.idActividadSeleccionada
    ) {
      return;
    }

    const ultimosRegistros = this.crudFirebase.obtenerUltimosDiezRegistros(
      this.idActividadSeleccionada,

      this.registros,
    );

    const etiquetas = ultimosRegistros.map((registro) => registro.fecha);

    const valores = ultimosRegistros.map((registro) => registro.cumplimiento);

    const colores = valores.map((valor) =>
      valor === 1 ? '#16a34a' : '#dc2626',
    );

    // Destruir el gráfico anterior.

    this.grafico?.destroy();

    this.grafico = new Chart(
      this.graficoCanvas.nativeElement,

      {
        type: 'line',

        data: {
          labels: etiquetas,

          datasets: [
            {
              label: 'Cumplimiento',

              data: valores,

              borderColor: '#2563eb',

              backgroundColor: 'rgba(37, 99, 235, 0.1)',

              pointBackgroundColor: colores,

              pointBorderColor: colores,

              pointRadius: 6,

              pointHoverRadius: 8,

              borderWidth: 2,

              tension: 0,

              fill: false,
            },
          ],
        },

        options: {
          responsive: true,

          maintainAspectRatio: false,

          scales: {
            y: {
              min: 0,

              max: 1,

              ticks: {
                stepSize: 1,

                callback: (valor) => {
                  return Number(valor) === 1 ? '1 - Cumplió' : '0 - No cumplió';
                },
              },
            },

            x: {
              title: {
                display: true,

                text: 'Fecha del registro',
              },
            },
          },

          plugins: {
            legend: {
              display: false,
            },

            tooltip: {
              callbacks: {
                label: (contexto) => {
                  return contexto.parsed.y === 1
                    ? 'Actividad cumplida'
                    : 'Actividad no cumplida';
                },
              },
            },
          },
        },
      },
    );
  }
}
