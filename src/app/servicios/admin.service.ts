import { Injectable, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, authState } from '@angular/fire/auth';
import { signInAnonymously, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { Router } from '@angular/router';
import { map, shareReplay } from 'rxjs';

const ADMIN_UID = 'rsCU2HT7raOQTFHcIBj0IjqJXb83';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly usuario$ = authState(this.auth).pipe(shareReplay({ bufferSize: 1, refCount: true }));
  readonly usuario = toSignal(this.usuario$);
  readonly errorSesion = signal('');
  private accesoPendiente?: Promise<void>;
  readonly correo = toSignal(this.usuario$.pipe(map(user => user?.email ?? '')));
  readonly esAdmin$ = this.usuario$.pipe(map(user => user?.uid === ADMIN_UID));
  readonly esAdmin = toSignal(this.esAdmin$);

  constructor() {
    // También cubre el cierre de sesión desde otra pestaña.
    effect(() => {
      if (this.esAdmin() === false && this.router.url.startsWith('/administrar-')) {
        void this.router.navigateByUrl('/');
      }
    });
  }

  async iniciar(): Promise<void> {
    await this.auth.authStateReady();
    await this.iniciarSesionAnonima();
    // Recuperar el acceso también si otra pestaña cierra la sesión.
    this.usuario$.subscribe(user => {
      if (user) this.errorSesion.set('');
      else if (!this.errorSesion()) void this.iniciarSesionAnonima();
    });
  }

  private iniciarSesionAnonima(): Promise<void> {
    if (this.auth.currentUser) return Promise.resolve();
    return this.accesoPendiente ??= signInAnonymously(this.auth)
      .then(() => this.errorSesion.set(''))
      .catch(error => {
        console.error('Error de acceso anónimo', error.code);
        this.errorSesion.set(error.code === 'auth/operation-not-allowed'
          ? 'El acceso anónimo está deshabilitado en Firebase Authentication.'
          : 'No se pudo iniciar la sesión de visitante. Comprueba tu conexión.');
      })
      .finally(() => { this.accesoPendiente = undefined; });
  }

  async entrar(correo: string, clave: string): Promise<boolean> {
    const { user } = await signInWithEmailAndPassword(this.auth, correo.trim(), clave);
    if (user.uid === ADMIN_UID) return true;
    await this.salir();
    return false;
  }

  async salir() {
    await signOut(this.auth);
    await this.iniciarSesionAnonima();
  }
}
