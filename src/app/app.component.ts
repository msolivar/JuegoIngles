import { Component, OnInit, OnDestroy } from '@angular/core';
import { RouterOutlet } from '@angular/router';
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
export class AppComponent implements OnInit, OnDestroy {
  title = 'ProyectoAngularMaquetadoBootstrap';

  constructor(private crudFirebase: ServicioCrudFirebaseService,
              private recordatorios: RecordatoriosService) {}

  ngOnInit(): void {
    this.crudFirebase.iniciarCierreAutomatico();
    this.recordatorios.iniciar();
  }

  ngOnDestroy(): void {
    this.crudFirebase.detenerCierreAutomatico();
  }
}
