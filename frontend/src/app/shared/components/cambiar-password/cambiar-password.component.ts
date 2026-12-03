import { Component, EventEmitter, Input, Output, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { AuthService } from '../../../core/services/auth.service';
import { UsuariosService } from '../../../core/services/usuarios.service';
import { ModalComponent } from '../modal/modal.component';

/**
 * Formulario "Cambiar mi contraseña" (HU-02).
 * Disponible para todo usuario autenticado (Propietario y Personal de atención):
 * cada uno solo puede cambiar la contraseña de su propia cuenta.
 */
@Component({
  selector: 'app-cambiar-password',
  standalone: true,
  imports: [ReactiveFormsModule, ModalComponent],
  template: `
    <app-modal
      [isOpen]="abierto"
      title="Cambiar mi contraseña"
      [subtitle]="'Actualiza la clave de acceso de tu cuenta (' + (authService.perfil()?.email ?? '') + ').'"
      mode="dialog"
      maxWidth="440px"
      (closeEvent)="cerrar()"
    >
      <form modal-body id="form-cambiar-password" [formGroup]="form" (ngSubmit)="guardar()">
        @if (mensaje()) {
          <div class="pwd-alert" [class.is-error]="esError()" role="status">{{ mensaje() }}</div>
        }
        <div class="form-group">
          <label for="pwd-actual">Contraseña actual <i>*</i></label>
          <input id="pwd-actual" type="password" class="form-control" formControlName="passwordActual"
                 autocomplete="current-password" placeholder="Ingresa tu contraseña actual" />
        </div>
        <div class="form-group">
          <label for="pwd-nueva">Nueva contraseña <i>*</i></label>
          <input id="pwd-nueva" type="password" class="form-control" formControlName="passwordNueva"
                 autocomplete="new-password" placeholder="Mínimo 6 caracteres" />
        </div>
        <div class="form-group">
          <label for="pwd-confirmar">Confirmar nueva contraseña <i>*</i></label>
          <input id="pwd-confirmar" type="password" class="form-control" formControlName="confirmarPassword"
                 autocomplete="new-password" placeholder="Repite la nueva contraseña" />
        </div>
      </form>
      <div modal-footer class="pwd-actions">
        <button type="button" class="btn btn-secondary" (click)="cerrar()">Cancelar</button>
        <button type="submit" form="form-cambiar-password" class="btn btn-primary" [disabled]="guardando() || form.invalid">
          {{ guardando() ? 'Actualizando…' : 'Actualizar contraseña' }}
        </button>
      </div>
    </app-modal>
  `,
  styles: [`
    .pwd-actions { display: flex; justify-content: flex-end; gap: 10px; }
    .pwd-alert {
      margin-bottom: 14px;
      padding: 10px 12px;
      border-radius: var(--radius-md, 8px);
      font-size: 13px;
      background: var(--state-success-bg);
      border: 1px solid var(--state-success-border);
      color: var(--state-success);
    }
    .pwd-alert.is-error {
      background: var(--state-danger-bg, #FEF3F2);
      border-color: var(--state-danger-border, #FECDCA);
      color: var(--state-danger, #B42318);
    }
  `],
})
export class CambiarPasswordComponent {
  @Input() abierto = false;
  @Output() cerrado = new EventEmitter<void>();

  readonly authService = inject(AuthService);
  private readonly usuariosApi = inject(UsuariosService);
  private readonly fb = inject(FormBuilder);

  readonly guardando = signal(false);
  readonly mensaje = signal('');
  readonly esError = signal(false);

  readonly form = this.fb.nonNullable.group({
    passwordActual: ['', [Validators.required]],
    passwordNueva: ['', [Validators.required, Validators.minLength(6)]],
    confirmarPassword: ['', [Validators.required, Validators.minLength(6)]],
  });

  cerrar(): void {
    this.form.reset();
    this.mensaje.set('');
    this.cerrado.emit();
  }

  guardar(): void {
    if (this.form.invalid || this.guardando()) return;
    const { passwordActual, passwordNueva, confirmarPassword } = this.form.getRawValue();
    if (passwordNueva !== confirmarPassword) {
      this.notificar('La nueva contraseña y su confirmación no coinciden.', true);
      return;
    }
    if (passwordNueva === passwordActual) {
      this.notificar('La nueva contraseña debe ser distinta de la actual.', true);
      return;
    }
    const id = this.authService.perfil()?.id;
    if (!id) {
      this.notificar('No se pudo identificar tu sesión. Vuelve a iniciar sesión.', true);
      return;
    }
    this.guardando.set(true);
    this.usuariosApi.cambiarPassword(id, passwordActual, passwordNueva).subscribe({
      next: () => {
        this.guardando.set(false);
        this.form.reset();
        this.notificar('Tu contraseña ha sido actualizada correctamente.');
      },
      error: (err) => {
        this.guardando.set(false);
        this.notificar(err?.error?.mensaje || err?.error?.message || 'No se pudo cambiar la contraseña.', true);
      },
    });
  }

  private notificar(texto: string, error = false): void {
    this.mensaje.set(texto);
    this.esError.set(error);
  }
}
