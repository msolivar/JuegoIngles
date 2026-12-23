import { Injectable, OnDestroy, inject } from '@angular/core';
import { Database, get, ref, remove, runTransaction } from '@angular/fire/database';
import { Actividad, ServicioCrudFirebaseService } from './crud-firebase.service';
import { correoConfigurado, emailjs } from './emailjs.config';

@Injectable({ providedIn: 'root' })
export class RecordatoriosService implements OnDestroy {
  private db = inject(Database);
  private crud = inject(ServicioCrudFirebaseService);
  private cancelar?: () => void;
  private reloj?: ReturnType<typeof setInterval>;
  private actividades: Actividad[] = [];
  private enviados = new Map<string, string>();
  private ocupado = false;

  iniciar(): void {
    if (!correoConfigurado || this.cancelar) return;
    this.cancelar = this.crud.obtenerActividades(lista => {
      this.actividades = lista;
      void this.revisar();
    });
    this.reloj = setInterval(() => void this.revisar(), 60000);
  }

  ngOnDestroy(): void {
    this.detener();
  }

  detener(): void {
    this.cancelar?.();
    this.cancelar = undefined;
    clearInterval(this.reloj);
    this.actividades = [];
  }

  private corresponde(a: Actividad, fecha: string): boolean {
    return !!a.notificarCorreo && ['U', 'LV', 'SD', 'P'].includes(a.frecuencia)
      && this.crud.actividadProgramadaParaFecha(a, fecha);
  }

  async revisar(): Promise<void> {
    if (this.ocupado) return;
    this.ocupado = true;
    try {
      const fecha = this.crud.obtenerFechaActual();
      for (const a of this.actividades) {
        if (!a.id || this.enviados.get(a.id) === fecha || !this.corresponde(a, fecha)) continue;
        try {
          await this.recordar(a.id, fecha);
        } catch (error) {
          console.error('No se pudo procesar el recordatorio', error);
        }
      }
    } finally {
      this.ocupado = false;
    }
  }

  private async recordar(id: string, fecha: string): Promise<void> {
    const registro = ref(this.db, `registroActividades/${id}/${fecha}`);
    if ((await get(registro)).exists()) return;

    // Solo una instancia puede reservar el envío para esta actividad y fecha.
    const marca = ref(this.db, `recordatorios/${id}/${fecha}`);
    const reserva = await runTransaction(marca, valor => valor === null ? true : undefined);
    if (!reserva.committed) {
      if ((await get(marca)).exists()) this.enviados.set(id, fecha);
      return;
    }

    let aceptado = false;
    try {
      const actual = this.actividades.find(a => a.id === id);
      if ((await get(registro)).exists() || !actual || !this.corresponde(actual, fecha)
          || this.crud.obtenerFechaActual() !== fecha) return;

      const respuesta = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...emailjs,
          template_params: { actividad: actual.descripcion, fecha },
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (!respuesta.ok) throw new Error(`EmailJS HTTP ${respuesta.status}`);
      aceptado = true;
      this.enviados.set(id, fecha);
    } finally {
      if (!aceptado) await remove(marca);
      await new Promise(resolve => setTimeout(resolve, 1100));
    }
  }
}
