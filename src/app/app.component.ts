import { Component, computed, effect, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AdminService } from './servicios/admin.service';
import { RecordatoriosService } from './servicios/recordatorios.service';
// importar header y footer
import { HeaderComponent } from './componentes/header/header.component';
import { FooterComponent } from './componentes/footer/footer.component';

import { ServicioCrudFirebaseService } from './servicios/crud-firebase.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, HeaderComponent, FooterComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  readonly admin = inject(AdminService);
  readonly router = inject(Router);
  readonly conSesion = computed(() => !!this.admin.usuario());
  title = 'ProyectoAngularMaquetadoBootstrap';

  constructor(private crudFirebase: ServicioCrudFirebaseService,
              private recordatorios: RecordatoriosService) {
    effect(onCleanup => {
      if (!this.conSesion()) return;
      this.crudFirebase.iniciarCierreAutomatico();
      this.recordatorios.iniciar();
      onCleanup(() => {
        this.crudFirebase.detenerCierreAutomatico();
        this.recordatorios.detener();
      });
    });
  }

  reintentar() {
    window.location.reload();
  }
}
