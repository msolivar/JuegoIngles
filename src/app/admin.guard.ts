import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map } from 'rxjs';
import { AdminService } from './servicios/admin.service';

export const adminGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AdminService).esAdmin$.pipe(
    map((autorizado) => autorizado || router.createUrlTree(['/login'])),
  );
};
