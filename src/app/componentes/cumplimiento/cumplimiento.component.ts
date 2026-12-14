import { Component, OnInit, OnDestroy } from '@angular/core';

import { CommonModule } from '@angular/common';

import { FormsModule } from '@angular/forms';

import {
  ServicioCrudFirebaseService,
  Actividad,
  RegistroActividad,
  Frecuencia,
  VistaPreferida,
} from '../../servicios/crud-firebase.service';

// INTERFAZ PARA LA LISTA DE CHEQUEO

interface ActividadChequeo extends Actividad {
  cumplimiento: 0 | 1 | null;
  observaciones: string;
  registrado: boolean;
  guardando: boolean;
  horaRegistro: string;
}

@Component({
  selector: 'app-cumplimiento',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './cumplimiento.component.html',
  styleUrl: './cumplimiento.component.css',
})
export class CumplimientoComponent implements OnInit, OnDestroy {
  actividades: ActividadChequeo[] = [];

  registros: RegistroActividad[] = [];

  fechaActual: string = '';

  diaActual: string = '';

  numeroDia: number = 0;

  frecuenciaSeleccionada: 'D' | 'I' | 'P' = 'D';

  vistaPreferida: VistaPreferida = 'A';

  mensaje: string = '';

  cargando: boolean = true;

  private actividadesCargadas = false;

  private registrosCargados = false;

  private suscripciones: (() => void)[] = [];

  private temporizadorFecha: ReturnType<typeof setInterval> | null = null;

  constructor(private crudFirebase: ServicioCrudFirebaseService) {}

  async ngOnInit(): Promise<void> {
    const fecha = new Date();

    this.fechaActual = this.crudFirebase.obtenerFechaActual(fecha);

    this.diaActual = this.crudFirebase.obtenerDiaActual(fecha);

    this.numeroDia = fecha.getDate();

    try {
      this.vistaPreferida = await this.crudFirebase.obtenerVistaPreferida();
    } catch (error) {
      console.error(error);

      this.vistaPreferida = 'A';
    }

    this.cargarVistaInicial();

    this.cargarActividades();

    this.cargarRegistros();

    this.temporizadorFecha = setInterval(() => {
      this.verificarCambioFecha();
    }, 10000);
  }

  // ========================================
  // VERIFICAR CAMBIO DE FECHA
  // ========================================

  verificarCambioFecha(): void {
    const ahora = new Date();

    const nuevaFecha = this.crudFirebase.obtenerFechaActual(ahora);

    if (this.fechaActual === nuevaFecha) {
      return;
    }

    // ACTUALIZAR FECHA

    this.fechaActual = nuevaFecha;

    this.diaActual = this.crudFirebase.obtenerDiaActual(ahora);

    this.numeroDia = ahora.getDate();

    // RESTABLECER LISTA DE CHEQUEO

    this.actividades.forEach((actividad) => {
      actividad.cumplimiento = null;

      actividad.observaciones = '';

      actividad.registrado = false;

      actividad.guardando = false;

      actividad.horaRegistro = '';
    });

    // CARGAR VISTA PREFERIDA

    this.cargarVistaInicial();

    // SINCRONIZAR REGISTROS DEL NUEVO DÍA

    this.sincronizarRegistros();

    // EJECUTAR CIERRE AUTOMÁTICO

    void this.crudFirebase.verificarCierreAutomatico();

    this.mensaje = 'Se ha iniciado un nuevo día de actividades.';
  }

  ngOnDestroy(): void {
    this.suscripciones.forEach((cancelar) => cancelar());

    if (this.temporizadorFecha !== null) {
      clearInterval(this.temporizadorFecha);

      this.temporizadorFecha = null;
    }
  }

  // ========================================
  // CARGAR VISTA INICIAL
  // ========================================

  cargarVistaInicial(): void {
    if (this.vistaPreferida === 'D') {
      this.frecuenciaSeleccionada = 'D';
    } else if (this.vistaPreferida === 'I') {
      this.frecuenciaSeleccionada = 'I';
    } else {
      this.frecuenciaSeleccionada = this.numeroDia % 2 === 0 ? 'I' : 'D';
    }
  }

  // ========================================
  // CARGAR ACTIVIDADES
  // ========================================

  cargarActividades(): void {
    const cancelar = this.crudFirebase.obtenerActividades(
      (actividades: Actividad[]) => {
        this.actividades = actividades

          .filter((actividad) => actividad.estado)

          .map((actividad) => {
            const anterior = this.actividades.find(
              (item) => item.id === actividad.id,
            );

            return {
              ...actividad,

              cumplimiento: anterior?.cumplimiento ?? null,

              observaciones: anterior?.observaciones ?? '',

              registrado: anterior?.registrado ?? false,

              guardando: anterior?.guardando ?? false,

              horaRegistro: anterior?.horaRegistro ?? '',
            };
          });

        this.sincronizarRegistros();

        this.actividadesCargadas = true;

        this.cargando = !(this.actividadesCargadas && this.registrosCargados);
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

        this.sincronizarRegistros();

        this.registrosCargados = true;

        this.cargando = !(this.actividadesCargadas && this.registrosCargados);
      },
    );

    this.suscripciones.push(cancelar);
  }

  // ========================================
  // SINCRONIZAR REGISTROS DEL DÍA
  // ========================================

  sincronizarRegistros(): void {
    this.actividades.forEach((actividad) => {
      const registro = this.registros.find(
        (item) =>
          item.idActividad === actividad.id && item.fecha === this.fechaActual,
      );

      if (registro) {
        actividad.cumplimiento = registro.cumplimiento;

        actividad.observaciones = registro.observaciones;

        actividad.registrado = true;

        actividad.horaRegistro = registro.hora;
      }
    });
  }

  // ========================================
  // CAMBIAR ENTRE DIARIAS E INTERDIARIAS
  // ========================================

  cambiarFrecuencia(frecuencia: 'D' | 'I' | 'P'): void {
    this.frecuenciaSeleccionada = frecuencia;

    this.mensaje = '';
  }

  // ========================================
  // GUARDAR VISTA PREFERIDA
  // ========================================

  async cambiarVistaPreferida(vista: VistaPreferida): Promise<void> {
    const vistaAnterior = this.vistaPreferida;

    try {
      await this.crudFirebase.guardarVistaPreferida(vista);

      this.vistaPreferida = vista;

      this.cargarVistaInicial();

      this.mensaje = 'Preferencia guardada correctamente.';
    } catch (error) {
      this.vistaPreferida = vistaAnterior;

      console.error(error);

      this.mensaje = 'No fue posible guardar la preferencia.';
    }
  }

  // ========================================
  // ACTIVIDADES FILTRADAS
  // ========================================

  get actividadesFiltradas(): ActividadChequeo[] {
    return this.actividades

      .filter((actividad) => {
        const programada = this.crudFirebase.actividadProgramadaParaFecha(
          actividad,
          this.fechaActual,
        );

        if (!programada) {
          return false;
        }

        // ACTIVIDADES PROGRAMADAS

        if (this.frecuenciaSeleccionada === 'P') {
          return ['U', 'LV', 'SD', 'P'].includes(actividad.frecuencia);
        }

        // ACTIVIDADES DIARIAS E INTERDIARIAS

        return actividad.frecuencia === this.frecuenciaSeleccionada;
      })

      .sort(
        (a, b) =>
          (a.orden ?? Number.MAX_SAFE_INTEGER) -
          (b.orden ?? Number.MAX_SAFE_INTEGER),
      );
  }

  // ACTIVIDADES PENDIENTES DEL DÍA
  get actividadesPendientes(): ActividadChequeo[] {
    return this.actividadesFiltradas.filter(
      (actividad) => !actividad.registrado,
    );
  }

  get totalProgramadasPendientes(): number {
    return this.actividades.filter(
      (actividad) =>
        ['U', 'LV', 'SD', 'P'].includes(actividad.frecuencia) &&
        !actividad.registrado &&
        this.crudFirebase.actividadProgramadaParaFecha(
          actividad,
          this.fechaActual,
        ),
    ).length;
  }

  // ========================================
  // SELECCIONAR CUMPLIMIENTO
  // ========================================

  seleccionarCumplimiento(actividad: ActividadChequeo, valor: 0 | 1): void {
    if (actividad.guardando) {
      return;
    }

    if (actividad.cumplimiento === valor) {
      actividad.cumplimiento = null;
    } else {
      actividad.cumplimiento = valor;
    }

    if (actividad.cumplimiento === 1) {
      actividad.observaciones = '';
    }

    actividad.registrado = false;

    this.mensaje = '';
  }

  // ========================================
  // GUARDAR CUMPLIMIENTO INDIVIDUAL
  // ========================================

  async guardarCumplimiento(actividad: ActividadChequeo): Promise<void> {
    if (actividad.guardando || actividad.registrado) {
      return;
    }

    // VALIDAR FECHA

    if (this.fechaActual !== this.crudFirebase.obtenerFechaActual()) {
      this.mensaje = 'La fecha ha cambiado. Recargue la página.';

      return;
    }

    // VALIDAR CUMPLIMIENTO

    if (actividad.cumplimiento === null) {
      this.mensaje = 'Seleccione si cumplió o no la actividad.';

      return;
    }

    // VALIDAR OBSERVACIONES

    if (actividad.cumplimiento === 0 && !actividad.observaciones.trim()) {
      this.mensaje = 'Debe indicar el motivo del incumplimiento.';

      return;
    }

    actividad.guardando = true;

    try {
      await this.crudFirebase.registrarCumplimiento(
        actividad,
        actividad.cumplimiento,
        actividad.observaciones,
      );

      // OCULTAR ACTIVIDAD DE LA LISTA DE PENDIENTES

      actividad.registrado = true;

      this.mensaje = 'Actividad registrada correctamente.';
    } catch (error) {
      console.error(error);

      this.mensaje = 'Error al registrar el cumplimiento.';
    } finally {
      actividad.guardando = false;
    }
  }

  // ========================================
  // INDICADORES DE LA LISTA DE CHEQUEO
  // ========================================

  get totalCumplidas(): number {
    return this.actividadesFiltradas.filter(
      (actividad) => actividad.registrado && actividad.cumplimiento === 1,
    ).length;
  }

  get totalNoCumplidas(): number {
    return this.actividadesFiltradas.filter(
      (actividad) => actividad.registrado && actividad.cumplimiento === 0,
    ).length;
  }

  get totalPendientes(): number {
    return (
      this.actividadesFiltradas.length -
      this.totalCumplidas -
      this.totalNoCumplidas
    );
  }

  // CONVERTIR EL TIEMPO A SEGUNDOS

  convertirASegundos(actividad: Actividad): number {
    const tiempo = Number(actividad.tiempoEstimado);

    switch (actividad.unidadTiempo) {
      case 'segundos':
        return tiempo;

      case 'horas':
        return tiempo * 3600;

      case 'minutos':
      default:
        return tiempo * 60;
    }
  }

  // CALCULAR EL TIEMPO TOTAL

  get tiempoTotalEstimado(): number {
    return this.actividadesFiltradas.reduce(
      (total, actividad) => total + this.convertirASegundos(actividad),
      0,
    );
  }

  formatearTiempoActividad(actividad: Actividad): string {
    const tiempo = actividad.tiempoEstimado;

    switch (actividad.unidadTiempo) {
      case 'segundos':
        return `${tiempo} ${tiempo === 1 ? 'segundo' : 'segundos'}`;

      case 'horas':
        return `${tiempo} ${tiempo === 1 ? 'hora' : 'horas'}`;

      case 'minutos':
      default:
        return `${tiempo} ${tiempo === 1 ? 'minuto' : 'minutos'}`;
    }
  }

  // FORMATEAR EL TIEMPO TOTAL

  get tiempoTotalFormateado(): string {
    const totalSegundos = this.tiempoTotalEstimado;

    const horas = Math.floor(totalSegundos / 3600);

    const minutos = Math.floor((totalSegundos % 3600) / 60);

    const segundos = totalSegundos % 60;

    const partes: string[] = [];

    if (horas > 0) {
      partes.push(`${horas} h`);
    }

    if (minutos > 0) {
      partes.push(`${minutos} min`);
    }

    if (segundos > 0) {
      partes.push(`${segundos} s`);
    }

    return partes.length > 0 ? partes.join(' ') : '0 s';
  }

  get porcentajeCumplimiento(): number {
    const total = this.actividadesFiltradas.length;

    return total > 0 ? Math.round((this.totalCumplidas * 100) / total) : 0;
  }
}
