import { Component, OnInit, OnDestroy } from '@angular/core';

import { CommonModule } from '@angular/common';

import {
  FormBuilder,
  FormGroup,
  ReactiveFormsModule,
  FormsModule,
  Validators,
} from '@angular/forms';

import {
  ServicioCrudFirebaseService,
  Actividad,
} from '../../servicios/crud-firebase.service';

@Component({
  selector: 'app-actividades',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './actividades.component.html',
  styleUrl: './actividades.component.css',
})
export class ActividadesComponent implements OnInit, OnDestroy {
  formularioActividad: FormGroup;

  actividades: Actividad[] = [];

  // BUSCADOR

  textoBusqueda: string = '';

  // FILTRO DE FRECUENCIA

  filtroFrecuencia: 'T' | 'D' | 'I' = 'T';

  // ORDENAMIENTO

  ordenSeleccionado: 'ejecucion' | 'reciente' | 'alfabetico' = 'ejecucion';

  // PAGINACIÓN

  cantidadPorPagina: '10' | '30' | 'todo' = '10';

  paginaActual: number = 1;

  editando: boolean = false;

  idActividadEditar: string | null = null;

  mensaje: string = '';

  guardando: boolean = false;

  private cancelarSuscripcion?: () => void;

  constructor(
    private fb: FormBuilder,
    private crudFirebase: ServicioCrudFirebaseService,
  ) {
    this.formularioActividad = this.fb.group({
      descripcion: ['', [Validators.required, Validators.pattern(/\S/)]],

      tiempoEstimado: [
        10,
        [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)],
      ],

      unidadTiempo: [
        'minutos',
        [Validators.required, Validators.pattern(/^(segundos|minutos|horas)$/)],
      ],

      frecuencia: ['D', [Validators.required, Validators.pattern(/^[DI]$/)]],

      orden: [
        1,
        [
          Validators.required,
          Validators.min(1),
          Validators.pattern(/^[1-9]\d*$/),
        ],
      ],

      estado: [true],
    });
  }

  ngOnInit(): void {
    this.cargarActividades();
  }

  ngOnDestroy(): void {
    this.cancelarSuscripcion?.();
  }

  // CARGAR ACTIVIDADES

  cargarActividades(): void {
    this.cancelarSuscripcion?.();

    this.cancelarSuscripcion = this.crudFirebase.obtenerActividades(
      (actividades: Actividad[]) => {
        this.actividades = actividades;

        // VALIDAR PAGINACIÓN

        this.validarPagina();

        // POSICIÓN AUTOMÁTICA PARA ACTIVIDADES NUEVAS

        if (!this.editando && !this.orden?.dirty) {
          this.formularioActividad.patchValue({
            orden: this.actividades.length + 1,
          });
        }
      },
    );
  }

  // GUARDAR ACTIVIDAD

  async guardarActividad(): Promise<void> {
    if (this.guardando) {
      return;
    }

    if (this.formularioActividad.invalid) {
      this.formularioActividad.markAllAsTouched();

      this.mensaje = 'Complete correctamente todos los campos.';

      return;
    }

    const actividad: Actividad = {
      descripcion: this.formularioActividad.value.descripcion.trim(),

      tiempoEstimado: Number(this.formularioActividad.value.tiempoEstimado),

      unidadTiempo: this.formularioActividad.value.unidadTiempo,

      frecuencia: this.formularioActividad.value.frecuencia,

      estado: this.formularioActividad.value.estado,

      orden: Number(this.formularioActividad.value.orden),
    };

    if (actividad.orden! > this.actividades.length + (this.editando ? 0 : 1)) {
      this.mensaje = 'Ingrese una posición válida.';

      return;
    }

    this.guardando = true;

    try {
      await this.crudFirebase.guardarActividadOrdenada(
        actividad,

        this.editando ? (this.idActividadEditar ?? undefined) : undefined,
      );

      this.mensaje = this.editando
        ? 'Actividad actualizada correctamente.'
        : 'Actividad registrada correctamente.';

      this.limpiarFormulario();
    } catch (error) {
      console.error(error);

      this.mensaje = 'Ocurrió un error al guardar la actividad.';
    } finally {
      this.guardando = false;
    }
  }

  // EDITAR ACTIVIDAD

  editarActividad(actividad: Actividad): void {
    if (!actividad.id) {
      return;
    }

    this.idActividadEditar = actividad.id;

    this.editando = true;

    this.formularioActividad.patchValue({
      descripcion: actividad.descripcion,
      tiempoEstimado: actividad.tiempoEstimado,
      unidadTiempo: actividad.unidadTiempo,
      frecuencia: actividad.frecuencia,
      estado: actividad.estado,
      orden: this.actividades.findIndex((item) => item.id === actividad.id) + 1,
    });

    this.mensaje = '';
  }

  // ELIMINAR ACTIVIDAD

  async eliminarActividad(actividad: Actividad): Promise<void> {
    if (!actividad.id) {
      return;
    }

    const confirmar = confirm(
      `¿Desea eliminar la actividad:
       ${actividad.descripcion}?
       Si tiene historial, será inactivada.`,
    );

    if (!confirmar) {
      return;
    }

    try {
      await this.crudFirebase.eliminarActividad(actividad.id);

      this.mensaje = 'Actividad eliminada o inactivada correctamente.';

      if (this.idActividadEditar === actividad.id) {
        this.limpiarFormulario();
      }
    } catch (error) {
      console.error(error);

      this.mensaje = 'Error al eliminar la actividad.';
    }
  }

  // CANCELAR EDICIÓN

  cancelarEdicion(): void {
    this.limpiarFormulario();

    this.mensaje = '';
  }

  // LIMPIAR FORMULARIO

  limpiarFormulario(): void {
    this.formularioActividad.reset({
      descripcion: '',
      tiempoEstimado: 10,
      unidadTiempo: 'minutos',
      frecuencia: 'D',
      estado: true,
      orden: this.actividades.length + 1,
    });

    this.editando = false;

    this.idActividadEditar = null;
  }

  async cambiarOrden(actividad: Actividad, direccion: -1 | 1): Promise<void> {
    if (!actividad.id || this.guardando || this.editando) {
      return;
    }

    this.guardando = true;

    try {
      await this.crudFirebase.moverActividad(actividad.id, direccion);

      this.mensaje = 'Orden actualizado correctamente.';
    } catch (error) {
      console.error(error);

      this.mensaje = 'No fue posible actualizar el orden.';
    } finally {
      this.guardando = false;
    }
  }

  // ========================================
  // NORMALIZAR TEXTO
  // ========================================

  normalizarTexto(texto: string): string {
    return texto
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim();
  }

  // ========================================
  // FILTRAR Y ORDENAR ACTIVIDADES
  // ========================================

  get actividadesFiltradas(): Actividad[] {
    const busqueda = this.normalizarTexto(this.textoBusqueda);

    const resultado = this.actividades.filter((actividad) => {
      const coincideBusqueda = this.normalizarTexto(
        actividad.descripcion,
      ).includes(busqueda);

      const coincideFrecuencia =
        this.filtroFrecuencia === 'T' ||
        actividad.frecuencia === this.filtroFrecuencia;

      return coincideBusqueda && coincideFrecuencia;
    });

    // ORDEN ALFABÉTICO A-Z

    if (this.ordenSeleccionado === 'alfabetico') {
      return resultado.sort((a, b) =>
        a.descripcion.localeCompare(b.descripcion, 'es', {
          sensitivity: 'base',
        }),
      );
    }

    // ÚLTIMA ACTIVIDAD GUARDADA PRIMERO

    if (this.ordenSeleccionado === 'reciente') {
      return resultado.sort(
        (a, b) =>
          (b.fechaCreacion ?? '').localeCompare(a.fechaCreacion ?? '') ||
          (b.id ?? '').localeCompare(a.id ?? ''),
      );
    }

    // CONSERVAR ORDEN DE EJECUCIÓN

    return resultado;
  }

  // ========================================
  // CANTIDAD POR PÁGINA
  // ========================================

  get limitePagina(): number {
    return this.cantidadPorPagina === 'todo'
      ? Math.max(this.actividadesFiltradas.length, 1)
      : Number(this.cantidadPorPagina);
  }

  // ========================================
  // TOTAL DE PÁGINAS
  // ========================================

  get totalPaginas(): number {
    return Math.ceil(this.actividadesFiltradas.length / this.limitePagina);
  }

  // ========================================
  // NÚMEROS DE PAGINACIÓN
  // ========================================

  get paginas(): number[] {
    return Array.from(
      { length: this.totalPaginas },

      (_, indice) => indice + 1,
    );
  }

  // ========================================
  // ACTIVIDADES DE LA PÁGINA ACTUAL
  // ========================================

  get actividadesPaginadas(): Actividad[] {
    const inicio = (this.paginaActual - 1) * this.limitePagina;

    const fin = inicio + this.limitePagina;

    return this.actividadesFiltradas.slice(inicio, fin);
  }

  // ========================================
  // CAMBIAR PÁGINA
  // ========================================

  cambiarPagina(pagina: number): void {
    if (pagina < 1 || pagina > this.totalPaginas) {
      return;
    }

    this.paginaActual = pagina;
  }

  // ========================================
  // PÁGINA ANTERIOR
  // ========================================

  paginaAnterior(): void {
    this.cambiarPagina(this.paginaActual - 1);
  }

  // ========================================
  // PÁGINA SIGUIENTE
  // ========================================

  paginaSiguiente(): void {
    this.cambiarPagina(this.paginaActual + 1);
  }

  // ========================================
  // CAMBIAR FILTROS
  // ========================================

  cambiarFiltro(): void {
    this.paginaActual = 1;
  }

  // ========================================
  // LIMPIAR BUSCADOR
  // ========================================

  limpiarBusqueda(): void {
    this.textoBusqueda = '';

    this.paginaActual = 1;
  }

  // ========================================
  // VALIDAR PÁGINA ACTUAL
  // ========================================

  validarPagina(): void {
    this.paginaActual = Math.max(
      1,

      Math.min(this.paginaActual, this.totalPaginas),
    );
  }

  // ========================================
  // OBTENER POSICIÓN REAL DE LA ACTIVIDAD
  // ========================================

  obtenerIndiceReal(actividad: Actividad): number {
    return this.actividades.findIndex((item) => item.id === actividad.id);
  }

  // GETTERS PARA VALIDACIONES
  get orden() {
    return this.formularioActividad.get('orden');
  }

  get descripcion() {
    return this.formularioActividad.get('descripcion');
  }

  get tiempoEstimado() {
    return this.formularioActividad.get('tiempoEstimado');
  }

  get unidadTiempo() {
    return this.formularioActividad.get('unidadTiempo');
  }

  get frecuencia() {
    return this.formularioActividad.get('frecuencia');
  }

  get estado() {
    return this.formularioActividad.get('estado');
  }
}
