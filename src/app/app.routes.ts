import { adminGuard } from './admin.guard';
import { Routes } from '@angular/router';
import { LoginComponent } from './componentes/login/login.component';
import { RegistroComponent } from './componentes/registro/registro.component';
import { GestionEventosComponent } from './componentes/gestion-eventos/gestion-eventos.component';
import { DetalleEventoComponent } from './componentes/detalle-evento/detalle-evento.component';
import { RelationGameComponent } from './componentes/relation-game/relation-game.component';
import { CompletarPalabrasComponent } from './componentes/completar-palabras/completar-palabras.component';
import { AdministrarPalabrasComponent } from './componentes/administrar-palabras/administrar-palabras.component';

import { CrudCuestionarioComponent } from './componentes/crud-cuestionario/crud-cuestionario.component';
import { JuegoCuestionarioComponent } from './componentes/juego-cuestionario/juego-cuestionario.component';
import { PuntuacionComponent } from './componentes/puntuacion/puntuacion.component';
import { OrdenarPalabrasComponent } from './componentes/ordenar-palabras/ordenar-palabras.component';

import { ActividadesComponent } from './componentes/actividades/actividades.component';
import { CumplimientoComponent } from './componentes/cumplimiento/cumplimiento.component';
import { HistorialComponent } from './componentes/historial/historial.component';

export const routes: Routes = [
  { path: '', redirectTo: 'relacion-game', pathMatch: 'full' }, //Se carga el componente de inicio al entrar a la aplicación
  { path: 'relacion-game', component: RelationGameComponent },
  { path: 'login', component: LoginComponent },

  { path: 'actividades', component: ActividadesComponent },
  { path: 'cumplimiento', component: CumplimientoComponent },
  { path: 'historial', component: HistorialComponent },

  //   { path: 'registro', component: UsuariosComponent },
  { path: 'registro', component: RegistroComponent },
  { path: 'gestion-eventos', component: GestionEventosComponent },
  { path: 'detalle-evento/:id', component: DetalleEventoComponent },
  { path: 'relation-game', component: RelationGameComponent },
  { path: 'completar-palabras', component: CompletarPalabrasComponent },
  { path: 'ordenar-palabras', component: OrdenarPalabrasComponent },
  { path: 'administrar-palabras', canActivate: [adminGuard], component: AdministrarPalabrasComponent },
  { path: 'administrar-cuestionario', canActivate: [adminGuard], component: CrudCuestionarioComponent },
  { path: 'cuestionario-game', component: JuegoCuestionarioComponent },
  { path: 'puntuacion', component: PuntuacionComponent },
  { path: '**', pathMatch: 'full', redirectTo: '' },
];
