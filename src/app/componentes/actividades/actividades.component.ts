import {
  Component,
  OnInit,
  OnDestroy,
  ViewChild,
  ElementRef,
} from '@angular/core';

import { CommonModule } from '@angular/common';
import { correoConfigurado } from '../../servicios/emailjs.config';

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
  Frecuencia,
  FRECUENCIAS,
  DIAS_SEMANA,
} from '../../servicios/crud-firebase.service';

@Component({
  selector: 'app-actividades',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule],
  templateUrl: './actividades.component.html',
  styleUrl: './actividades.component.css',
})
export class ActividadesComponent implements OnInit, OnDestroy {
  @ViewChild('descripcionActividad')
  descripcionActividad!: ElementRef<HTMLTextAreaElement>;

  frecuencias = FRECUENCIAS;
  readonly correoConfigurado = correoConfigurado;

  diasSemana = DIAS_SEMANA;

  get fechaMinima(): string {
    return this.crudFirebase.obtenerFechaActual();
  }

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

      unidadTiempo: ['minutos', Validators.required],

      frecuencia: [
        'D',
        [Validators.required, Validators.pattern(/^(U|D|I|LV|SD|P)$/)],
      ],

      orden: [
        1,
        [
          Validators.required,
          Validators.min(1),
          Validators.pattern(/^[1-9]\d*$/),
        ],
      ],

      estado: [true],
      notificarCorreo: [false],

      // NUEVOS CAMPOS

      fechaRealizacion: [this.fechaMinima],

      diasPersonalizados: [[] as number[]],
    });
  }

  // ========================================
  // ASIGNAR FOCO AL FORMULARIO
  // ========================================

  private enfocarFormulario(): void {
    setTimeout(() => {
      const campo = this.descripcionActividad?.nativeElement;

      if (campo) {
        campo.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });

        campo.focus({
          preventScroll: true,
        });

        campo.setSelectionRange(campo.value.length, campo.value.length);
      }
    }, 100);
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
    const frecuencia = this.formularioActividad.value.frecuencia;

    const fechaRealizacion = this.formularioActividad.value.fechaRealizacion;

    const diasPersonalizados =
      this.formularioActividad.value.diasPersonalizados ?? [];

    if (
      frecuencia === 'U' &&
      (!fechaRealizacion || fechaRealizacion < this.fechaMinima)
    ) {
      this.mensaje = 'Seleccione una fecha igual o posterior a la actual.';

      return;
    }

    if (frecuencia === 'P' && diasPersonalizados.length === 0) {
      this.mensaje = 'Seleccione al menos un dia de la semana.';

      return;
    }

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
      notificarCorreo: ['U', 'LV', 'SD', 'P'].includes(frecuencia) &&
        this.formularioActividad.value.notificarCorreo === true,

      orden: Number(this.formularioActividad.value.orden),

      fechaRealizacion: frecuencia === 'U' ? fechaRealizacion : '',

      diasPersonalizados: frecuencia === 'P' ? diasPersonalizados : [],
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
      notificarCorreo: actividad.notificarCorreo ?? false,
      orden: this.actividades.findIndex((item) => item.id === actividad.id) + 1,
      fechaRealizacion: actividad.fechaRealizacion || this.fechaMinima,
      diasPersonalizados: actividad.diasPersonalizados ?? [],
    });

    this.mensaje = '';

    const fechaControl = this.formularioActividad.get('fechaRealizacion');

    const diasControl = this.formularioActividad.get('diasPersonalizados');

    fechaControl?.setValidators(
      actividad.frecuencia === 'U' ? [Validators.required] : [],
    );

    diasControl?.setValidators(
      actividad.frecuencia === 'P' ? [Validators.required] : [],
    );

    fechaControl?.updateValueAndValidity();

    diasControl?.updateValueAndValidity();

    this.enfocarFormulario();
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
      notificarCorreo: false,
      orden: this.actividades.length + 1,
      fechaRealizacion: this.fechaMinima,
      diasPersonalizados: [],
    });

    this.cambiarFrecuenciaActividad();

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

  obtenerDiasPersonalizados(actividad: Actividad): string {
    return this.diasSemana

      .filter((dia) => (actividad.diasPersonalizados ?? []).includes(dia.valor))

      .map((dia) => dia.corto)

      .join(' - ');
  }

  obtenerNombreFrecuencia(frecuencia: Frecuencia): string {
    return (
      this.frecuencias.find((item) => item.valor === frecuencia)?.nombre ??
      frecuencia
    );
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

  cambiarFrecuenciaActividad(): void {
    const frecuencia = this.formularioActividad.value.frecuencia;

    const fechaControl = this.formularioActividad.get('fechaRealizacion');

    const diasControl = this.formularioActividad.get('diasPersonalizados');

    if (frecuencia === 'U') {
      fechaControl?.setValue(this.fechaMinima);

      fechaControl?.setValidators([Validators.required]);
    } else {
      fechaControl?.clearValidators();
    }

    if (frecuencia === 'P') {
      diasControl?.setValidators([Validators.required]);
    } else {
      diasControl?.clearValidators();
    }

    fechaControl?.updateValueAndValidity();

    diasControl?.updateValueAndValidity();
  }

  seleccionarDia(dia: number): void {
    const dias: number[] =
      this.formularioActividad.get('diasPersonalizados')?.value ?? [];

    const nuevosDias = dias.includes(dia)
      ? dias.filter((item) => item !== dia)
      : [...dias, dia];

    this.formularioActividad.get('diasPersonalizados')?.setValue(nuevosDias);

    this.formularioActividad.get('diasPersonalizados')?.markAsTouched();
  }

  diaSeleccionado(dia: number): boolean {
    const dias: number[] =
      this.formularioActividad.get('diasPersonalizados')?.value ?? [];

    return dias.includes(dia);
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
