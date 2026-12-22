import { AdminService } from '../../servicios/admin.service';
import { Component, inject } from '@angular/core';
import { RouterModule } from '@angular/router'; // Importar RouterModule

@Component({
  selector: 'app-header',
  imports: [RouterModule], // Agregar RouterModule para que funcione routerLink
  templateUrl: './header.component.html',
  styleUrl: './header.component.css'
})
export class HeaderComponent {
  readonly admin = inject(AdminService);
  title = 'Aprende Inglés Jugando';
}
