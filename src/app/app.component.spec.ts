import { AppComponent } from './app.component';
import { ServicioCrudFirebaseService } from './servicios/crud-firebase.service';
import { RecordatoriosService } from './servicios/recordatorios.service';

describe('AppComponent', () => {
  it('inicia los servicios y detiene el cierre automatico al destruirse', () => {
    const crud = jasmine.createSpyObj<ServicioCrudFirebaseService>('crud', [
      'iniciarCierreAutomatico',
      'detenerCierreAutomatico',
    ]);
    const recordatorios = jasmine.createSpyObj<RecordatoriosService>('recordatorios', ['iniciar']);
    const app = new AppComponent(crud, recordatorios);

    app.ngOnInit();
    expect(crud.iniciarCierreAutomatico).toHaveBeenCalledTimes(1);
    expect(recordatorios.iniciar).toHaveBeenCalledTimes(1);

    app.ngOnDestroy();
    expect(crud.detenerCierreAutomatico).toHaveBeenCalledTimes(1);
  });
});
