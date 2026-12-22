import { Injectable, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Auth, authState } from '@angular/fire/auth';
import { signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { Router } from '@angular/router';
import { map } from 'rxjs';

const ADMIN_UID = 'rsCU2HT7raOQTFHcIBj0IjqJXb83';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly usuario$ = authState(this.auth);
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

  async entrar(correo: string, clave: string): Promise<boolean> {
    const { user } = await signInWithEmailAndPassword(this.auth, correo.trim(), clave);
    if (user.uid === ADMIN_UID) return true;
    await this.salir();
    return false;
  }

  salir() {
    return signOut(this.auth);
  }
}
