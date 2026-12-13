import { Injectable } from '@angular/core';

import {
  Database,
  ref,
  push,
  set,
  update,
  remove,
  onValue,
  get,
  runTransaction,
} from '@angular/fire/database';

// TIPOS DE FRECUENCIA

export type Frecuencia = 'D' | 'I';

export type VistaPreferida = 'A' | 'D' | 'I';

export type UnidadTiempo = 'segundos' | 'minutos' | 'horas';

// INTERFAZ ACTIVIDAD
export interface Actividad {
  id?: string;
  descripcion: string;
  tiempoEstimado: number;
  unidadTiempo: UnidadTiempo;
  frecuencia: Frecuencia;
  estado: boolean;
  fechaCreacion?: string;
  orden?: number;
}

// INTERFAZ REGISTRO DE CUMPLIMIENTO

export interface RegistroActividad {
  idActividad: string;
  frecuencia: Frecuencia;
  cumplimiento: 0 | 1;
  observaciones: string;
  fecha: string;
  dia: string;
  hora: string;
  automatico?: boolean;
}

// INTERFAZ ESTADÍSTICAS

export interface EstadisticaActividad {
  ultimaFechaCumplida: string;
  totalCumplidas: number;
  ultimaFechaNoCumplida: string;
  totalNoCumplidas: number;
  totalRegistros: number;
  porcentajeCumplimiento: number;
}

@Injectable({
  providedIn: 'root',
})
export class ServicioCrudFirebaseService {
  private rutaActividades = 'actividades';

  private rutaRegistros = 'registroActividades';

  private rutaConfiguracion = 'configuracion';

  // CONFIGURACIÓN DEL CIERRE AUTOMÁTICO

  private rutaCierreAutomatico = 'configuracion/cierreAutomatico';

  private ejecutandoCierre: boolean = false;

  private temporizadorCierre: ReturnType<typeof setInterval> | null = null;

  private fechaVerificada: string = '';

  constructor(private database: Database) {}

  // ========================================
  // REGISTRAR ACTIVIDAD
  // ========================================

  async registrarActividad(actividad: Actividad): Promise<void> {
    const actividadesRef = ref(this.database, this.rutaActividades);

    const nuevaActividadRef = push(actividadesRef);

    const actividadGuardar = {
      descripcion: actividad.descripcion.trim(),
      tiempoEstimado: actividad.tiempoEstimado,
      unidadTiempo: actividad.unidadTiempo,
      frecuencia: actividad.frecuencia,
      estado: actividad.estado,
      fechaCreacion: new Date().toISOString(),
    };

    await set(nuevaActividadRef, actividadGuardar);
  }

  // ========================================
  // INICIAR CIERRE AUTOMÁTICO
  // ========================================

  iniciarCierreAutomatico(): void {
    // Evitar múltiples temporizadores

    if (this.temporizadorCierre !== null) {
      return;
    }

    // Verificar inmediatamente al ingresar

    void this.verificarCierreAutomatico();

    // Verificar cada 30 segundos

    this.temporizadorCierre = setInterval(() => {
      void this.verificarCierreAutomatico();
    }, 30000);
  }

  // ========================================
  // DETENER TEMPORIZADOR
  // ========================================

  detenerCierreAutomatico(): void {
    if (this.temporizadorCierre !== null) {
      clearInterval(this.temporizadorCierre);

      this.temporizadorCierre = null;
    }
  }

  // ========================================
  // VERIFICAR CIERRE AUTOMÁTICO
  // ========================================

  async verificarCierreAutomatico(): Promise<void> {
    const fechaActual = this.obtenerFechaActual();

    if (this.ejecutandoCierre || this.fechaVerificada === fechaActual) {
      return;
    }

    this.ejecutandoCierre = true;

    try {
      await this.procesarCierresPendientes();

      this.fechaVerificada = fechaActual;
    } catch (error) {
      console.error('Error en el cierre automático:', error);
    } finally {
      this.ejecutandoCierre = false;
    }
  }

  // ========================================
  // PROCESAR CIERRES PENDIENTES
  // ========================================

  private async procesarCierresPendientes(): Promise<void> {
    const hoy = this.obtenerFechaActual();

    const configuracionRef = ref(this.database, this.rutaCierreAutomatico);

    // INICIALIZAR CONFIGURACIÓN UNA SOLA VEZ

    await runTransaction(configuracionRef, (configuracion) => {
      if (configuracion !== null) {
        return undefined;
      }

      return {
        fechaInicio: hoy,
        ultimoCierre: '',
      };
    });

    // CONSULTAR CONFIGURACIÓN

    const snapshot = await get(configuracionRef);

    const configuracion = snapshot.val();

    if (!configuracion?.fechaInicio) {
      throw new Error('No existe configuración del cierre automático.');
    }

    // DETERMINAR PRIMER DÍA PENDIENTE

    const fechaPendiente = configuracion.ultimoCierre
      ? this.sumarDias(configuracion.ultimoCierre, 1)
      : configuracion.fechaInicio;

    let fechaEvaluada = fechaPendiente;

    // PROCESAR ÚNICAMENTE DÍAS ANTERIORES

    while (fechaEvaluada < hoy) {
      await this.cerrarActividadesPorFecha(fechaEvaluada);

      const fechaCerrada = fechaEvaluada;

      // GUARDAR AVANCE SIN RETROCEDER
      // SI EXISTEN VARIAS PESTAÑAS ABIERTAS

      await runTransaction(
        ref(this.database, `${this.rutaCierreAutomatico}/ultimoCierre`),
        (ultimoCierre) => {
          if (
            typeof ultimoCierre === 'string' &&
            ultimoCierre >= fechaCerrada
          ) {
            return undefined;
          }

          return fechaCerrada;
        },
      );

      console.log('Cierre automático realizado:', fechaEvaluada);

      fechaEvaluada = this.sumarDias(fechaEvaluada, 1);
    }
  }

  // ========================================
  // SUMAR DÍAS A UNA FECHA
  // ========================================

  private sumarDias(fecha: string, cantidad: number): string {
    const [anio, mes, dia] = fecha.split('-').map(Number);

    const resultado = new Date(anio, mes - 1, dia, 12, 0, 0);

    resultado.setDate(resultado.getDate() + cantidad);

    return this.obtenerFechaActual(resultado);
  }

  // ========================================
  // CERRAR ACTIVIDADES POR FECHA
  // ========================================

  private async cerrarActividadesPorFecha(fecha: string): Promise<void> {
    const actividadesRef = ref(this.database, this.rutaActividades);

    const snapshot = await get(actividadesRef);

    if (!snapshot.exists()) {
      return;
    }

    const actividades = snapshot.val() as Record<string, Actividad>;

    const [anio, mes, numeroDia] = fecha.split('-').map(Number);

    const fechaEvaluada = new Date(anio, mes - 1, numeroDia, 12, 0, 0);

    const diaSemana = this.obtenerDiaActual(fechaEvaluada);

    let totalAutomaticas = 0;

    for (const [idActividad, actividad] of Object.entries(actividades)) {
      // IGNORAR ACTIVIDADES INACTIVAS

      if (actividad.estado === false) {
        continue;
      }

      // VALIDAR FECHA DE CREACIÓN

      if (!actividad.fechaCreacion) {
        console.warn('Actividad sin fecha de creación:', idActividad);

        continue;
      }

      const creacion = new Date(actividad.fechaCreacion);

      if (Number.isNaN(creacion.getTime())) {
        continue;
      }

      const fechaCreacion = this.obtenerFechaActual(creacion);

      if (fechaCreacion > fecha) {
        continue;
      }

      // VALIDAR FRECUENCIA

      const frecuencia = actividad.frecuencia ?? 'D';

      const correspondeActividad =
        frecuencia === 'D' || (frecuencia === 'I' && numeroDia % 2 === 0);

      if (!correspondeActividad) {
        continue;
      }

      // CONSTRUIR REGISTRO AUTOMÁTICO

      const registro: RegistroActividad = {
        idActividad: idActividad,

        frecuencia: frecuencia,

        cumplimiento: 0,

        observaciones:
          'Actividad no registrada por el usuario. ' +
          'Incumplimiento generado automáticamente ' +
          'durante el cierre diario.',

        fecha: fecha,

        dia: diaSemana,

        hora: '00:00:00',

        automatico: true,
      };

      // REFERENCIA DEL REGISTRO

      const registroRef = ref(
        this.database,

        `${this.rutaRegistros}/${idActividad}/${fecha}`,
      );

      // REGISTRAR SOLAMENTE SI NO EXISTE

      const resultado = await runTransaction(
        registroRef,

        (registroExistente) => {
          if (registroExistente !== null) {
            return undefined;
          }

          return registro;
        },
      );

      if (resultado.committed) {
        totalAutomaticas++;

        console.log('Incumplimiento automático:', actividad.descripcion, fecha);
      }
    }

    console.log('Total de incumplimientos automáticos:', totalAutomaticas);
  }

  // ========================================
  // OBTENER TODAS LAS ACTIVIDADES
  // ========================================

  obtenerActividades(callback: (actividades: Actividad[]) => void): () => void {
    const actividadesRef = ref(this.database, this.rutaActividades);

    return onValue(actividadesRef, (snapshot) => {
      const actividades: Actividad[] = [];

      snapshot.forEach((childSnapshot) => {
        const actividad = childSnapshot.val();

        actividades.push({
          id: childSnapshot.key!,
          descripcion: actividad.descripcion,
          tiempoEstimado: actividad.tiempoEstimado,
          unidadTiempo: actividad.unidadTiempo ?? 'minutos',
          frecuencia: actividad.frecuencia ?? 'D',
          estado: actividad.estado ?? true,
          fechaCreacion: actividad.fechaCreacion,
          orden: actividad.orden,
        });
      });

      callback(this.ordenarActividades(actividades));
    });
  }

  // ========================================
  // ACTUALIZAR ACTIVIDAD
  // ========================================

  async actualizarActividad(id: string, actividad: Actividad): Promise<void> {
    const actividadRef = ref(this.database, `${this.rutaActividades}/${id}`);

    await update(actividadRef, {
      descripcion: actividad.descripcion.trim(),
      tiempoEstimado: actividad.tiempoEstimado,
      unidadTiempo: actividad.unidadTiempo,
      frecuencia: actividad.frecuencia,
      estado: actividad.estado,
    });
  }

  // ========================================
  // ELIMINAR ACTIVIDAD
  // ========================================

  async eliminarActividad(id: string): Promise<void> {
    const registrosRef = ref(this.database, `${this.rutaRegistros}/${id}`);

    const snapshot = await get(registrosRef);

    // Si tiene historial, se inactiva.

    if (snapshot.exists()) {
      await update(ref(this.database, `${this.rutaActividades}/${id}`), {
        estado: false,
      });
    } else {
      // Si no tiene historial, se elimina.

      await remove(ref(this.database, `${this.rutaActividades}/${id}`));
    }
  }

  // ========================================
  // OBTENER FECHA LOCAL
  // ========================================

  obtenerFechaActual(fecha: Date = new Date()): string {
    const anio = fecha.getFullYear();

    const mes = String(fecha.getMonth() + 1).padStart(2, '0');

    const dia = String(fecha.getDate()).padStart(2, '0');

    return `${anio}-${mes}-${dia}`;
  }

  // ========================================
  // OBTENER DÍA DE LA SEMANA
  // ========================================

  obtenerDiaActual(fecha: Date = new Date()): string {
    return fecha.toLocaleDateString('es-CO', { weekday: 'long' });
  }

  // ========================================
  // OBTENER HORA ACTUAL
  // ========================================

  obtenerHoraActual(fecha: Date = new Date()): string {
    return fecha.toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
  }

  // ========================================
  // REGISTRAR CUMPLIMIENTO
  // ========================================

  async registrarCumplimiento(
    actividad: Actividad,
    cumplimiento: 0 | 1,
    observaciones: string,
  ): Promise<void> {
    if (!actividad.id || !actividad.estado) {
      throw new Error('Actividad no válida.');
    }

    if (cumplimiento !== 0 && cumplimiento !== 1) {
      throw new Error('Cumplimiento no válido.');
    }

    if (cumplimiento === 0 && !observaciones.trim()) {
      throw new Error('Debe indicar el motivo del incumplimiento.');
    }

    const ahora = new Date();

    const fecha = this.obtenerFechaActual(ahora);

    const registro: RegistroActividad = {
      idActividad: actividad.id,

      frecuencia: actividad.frecuencia,

      cumplimiento: cumplimiento,

      observaciones: cumplimiento === 0 ? observaciones.trim() : '',

      fecha: fecha,

      dia: this.obtenerDiaActual(ahora),

      hora: this.obtenerHoraActual(ahora),
      automatico: false,
    };

    const registroRef = ref(
      this.database,
      `${this.rutaRegistros}/${actividad.id}/${fecha}`,
    );

    const resultado = await runTransaction(registroRef, (registroExistente) => {
      if (registroExistente !== null) {
        return undefined;
      }

      return registro;
    });

    if (!resultado.committed) {
      throw new Error('La actividad ya tiene un registro para esta fecha.');
    }
  }

  // ========================================
  // OBTENER TODOS LOS REGISTROS
  // ========================================

  obtenerRegistros(
    callback: (registros: RegistroActividad[]) => void,
  ): () => void {
    const registrosRef = ref(this.database, this.rutaRegistros);

    return onValue(registrosRef, (snapshot) => {
      const registros: RegistroActividad[] = [];

      snapshot.forEach((actividadSnapshot) => {
        actividadSnapshot.forEach((registroSnapshot) => {
          const registro = registroSnapshot.val();

          registros.push(registro);
        });
      });

      callback(registros);
    });
  }

  ordenarActividades(actividades: Actividad[]): Actividad[] {
    return [...actividades].sort((a, b) => {
      const ordenA = a.orden ?? Number.MAX_SAFE_INTEGER;
      const ordenB = b.orden ?? Number.MAX_SAFE_INTEGER;

      return (
        ordenA - ordenB ||
        (a.fechaCreacion ?? '').localeCompare(b.fechaCreacion ?? '') ||
        (a.id ?? '').localeCompare(b.id ?? '')
      );
    });
  }

  async guardarActividadOrdenada(
    actividad: Actividad,
    idEditar?: string,
  ): Promise<void> {
    const actividadesRef = ref(this.database, this.rutaActividades);

    const id = idEditar ?? push(actividadesRef).key!;

    const fechaCreacion = new Date().toISOString();

    const resultado = await runTransaction(
      actividadesRef,
      (datos) => {
        const registros = datos ?? {};

        // VALIDAR ACTIVIDAD EXISTENTE

        if (idEditar && !registros[idEditar]) {
          return;
        }

        // OBTENER ACTIVIDADES EXISTENTES

        const actividades: Actividad[] = Object.keys(registros).map(
          (clave) => ({
            ...registros[clave],
            id: clave,
          }),
        );

        // ORDENAR Y RETIRAR LA ACTIVIDAD EDITADA

        const lista = this.ordenarActividades(actividades).filter(
          (item) => item.id !== id,
        );

        // DETERMINAR POSICIÓN

        const posicion = Math.max(
          1,
          Math.min(actividad.orden ?? lista.length + 1, lista.length + 1),
        );

        // REGISTRAR O ACTUALIZAR

        registros[id] = {
          ...registros[id],

          descripcion: actividad.descripcion.trim(),

          tiempoEstimado: actividad.tiempoEstimado,

          unidadTiempo: actividad.unidadTiempo,

          frecuencia: actividad.frecuencia,

          estado: actividad.estado,

          fechaCreacion: registros[id]?.fechaCreacion ?? fechaCreacion,
        };

        // INSERTAR EN LA POSICIÓN SELECCIONADA

        lista.splice(posicion - 1, 0, {
          ...registros[id],
          id,
        });

        // REORGANIZAR TODAS LAS POSICIONES

        lista.forEach((item, index) => {
          registros[item.id!].orden = index + 1;
        });

        return registros;
      },
      { applyLocally: false },
    );

    if (!resultado.committed) {
      throw new Error('No fue posible guardar la actividad.');
    }
  }

  async moverActividad(id: string, direccion: -1 | 1): Promise<void> {
    const actividadesRef = ref(this.database, this.rutaActividades);

    const resultado = await runTransaction(
      actividadesRef,
      (datos) => {
        if (!datos) {
          return;
        }

        const actividades: Actividad[] = Object.keys(datos).map((clave) => ({
          ...datos[clave],
          id: clave,
        }));

        const lista = this.ordenarActividades(actividades);

        const indice = lista.findIndex((actividad) => actividad.id === id);

        const nuevoIndice = indice + direccion;

        // VALIDAR POSICIÓN

        if (indice === -1 || nuevoIndice < 0 || nuevoIndice >= lista.length) {
          return;
        }

        // INTERCAMBIAR POSICIONES

        [lista[indice], lista[nuevoIndice]] = [
          lista[nuevoIndice],
          lista[indice],
        ];

        // ACTUALIZAR ORDEN

        lista.forEach((actividad, index) => {
          datos[actividad.id!].orden = index + 1;
        });

        return datos;
      },
      { applyLocally: false },
    );

    if (!resultado.committed) {
      throw new Error('No fue posible cambiar la posición.');
    }
  }

  // ========================================
  // OBTENER ESTADÍSTICAS DE UNA ACTIVIDAD
  // ========================================

  calcularEstadisticas(
    idActividad: string,
    registros: RegistroActividad[],
  ): EstadisticaActividad {
    const historial = registros
      .filter((registro) => registro.idActividad === idActividad)
      .sort((a, b) => b.fecha.localeCompare(a.fecha));

    const cumplidas = historial.filter(
      (registro) => registro.cumplimiento === 1,
    );

    const noCumplidas = historial.filter(
      (registro) => registro.cumplimiento === 0,
    );

    const total = historial.length;

    return {
      ultimaFechaCumplida: cumplidas[0]?.fecha || 'Sin registros',

      totalCumplidas: cumplidas.length,

      ultimaFechaNoCumplida: noCumplidas[0]?.fecha || 'Sin registros',

      totalNoCumplidas: noCumplidas.length,

      totalRegistros: total,

      porcentajeCumplimiento:
        total > 0 ? Math.round((cumplidas.length * 100) / total) : 0,
    };
  }

  // ========================================
  // OBTENER LOS ÚLTIMOS 10 REGISTROS
  // ========================================

  obtenerUltimosDiezRegistros(
    idActividad: string,
    registros: RegistroActividad[],
  ): RegistroActividad[] {
    return registros

      .filter((registro) => registro.idActividad === idActividad)

      .sort((a, b) => b.fecha.localeCompare(a.fecha))

      .slice(0, 10)

      .reverse();
  }

  // ========================================
  // GUARDAR PREFERENCIA DE VISTA
  // ========================================

  async guardarVistaPreferida(vista: VistaPreferida): Promise<void> {
    await set(
      ref(this.database, `${this.rutaConfiguracion}/vistaPreferida`),
      vista,
    );
  }

  // ========================================
  // OBTENER PREFERENCIA DE VISTA
  // ========================================

  async obtenerVistaPreferida(): Promise<VistaPreferida> {
    const snapshot = await get(
      ref(this.database, `${this.rutaConfiguracion}/vistaPreferida`),
    );

    const vista = snapshot.val();

    return vista === 'D' || vista === 'I' ? vista : 'A';
  }
}
