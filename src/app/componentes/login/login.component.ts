import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AdminService } from '../../servicios/admin.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css',
})
export class LoginComponent {
  mostrarClave = false;
  private readonly admin = inject(AdminService);
  private readonly router = inject(Router);
  correo = '';
  clave = '';
  error = '';
  pendiente = false;

  async ingresar() {
    if (this.pendiente) return;
    this.pendiente = true;
    this.error = '';
    try {
      if (await this.admin.entrar(this.correo, this.clave)) {
        await this.router.navigateByUrl('/');
      } else {
        this.error = 'Esta cuenta no tiene permisos de administración.';
      }
    } catch {
      this.error =
        'No se pudo iniciar sesión. Revisa el correo, la contraseña y tu conexión.';
    } finally {
      this.clave = '';
      this.pendiente = false;
    }
  }
}
