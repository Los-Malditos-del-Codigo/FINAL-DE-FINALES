import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { environment } from '../../../environments/environment';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  // Solo aplicar autenticación a endpoints de nuestra propia API
  if (!req.url.includes(environment.apiUrl)) {
    return next(req);
  }

  const authService = inject(AuthService);
  const isLoginReq = req.url.includes('/auth/login');

  const sendWithToken = (token: string | null) => {
    const authReq = token
      ? req.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`,
          },
        })
      : req;
    return next(authReq);
  };

  const normalizeError = (error: HttpErrorResponse) => {
    if (error?.error && typeof error.error === 'object' && !error.error.mensaje) {
      const origen = error.error.message ?? error.error.detail;
      if (origen) {
        error.error.mensaje = origen;
      }
    }
    return throwError(() => error);
  };

  // Token vencido: no se envía la petición; se cierra la sesión y se vuelve al login.
  if (!isLoginReq && authService.token && !authService.isTokenValid()) {
    authService.cerrarSesionPorExpiracion();
    return throwError(
      () =>
        new HttpErrorResponse({
          status: 401,
          statusText: 'Unauthorized',
          url: req.url,
          error: { mensaje: 'Tu sesión expiró. Inicia sesión nuevamente.' },
        })
    );
  }

  return sendWithToken(authService.token).pipe(
    catchError((error: HttpErrorResponse) => {
      // El backend rechazó el token (vencido o inválido): cerrar sesión.
      if (error.status === 401 && !isLoginReq) {
        authService.cerrarSesionPorExpiracion();
      }
      return normalizeError(error);
    })
  );
};
