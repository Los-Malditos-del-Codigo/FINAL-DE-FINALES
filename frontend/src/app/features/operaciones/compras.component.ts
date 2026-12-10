import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ReactiveFormsModule, FormBuilder, Validators } from '@angular/forms';
import { CompraService } from '../../core/services/compra.service';
import { ProductoService } from '../../core/services/producto.service';
import { ProveedorService } from '../../core/services/proveedor.service';
import { ReniecService } from '../../core/services/reniec.service';
import { CompraResumen } from '../../core/models/compra.model';
import { Producto } from '../../core/models/producto.model';
import { Proveedor } from '../../core/models/proveedor.model';
import { DocumentoLocal, LineaOperacion } from './operaciones-local.service';

interface CompraVista {
  id: string;
  fecha: string;
  proveedor: string;
  proveedorId: string;
  cantidadItems: number;
  total: number;
  estado: 'pendiente' | 'recibida' | 'anulada';
  documentos: DocumentoLocal[];
}

@Component({
  selector: 'app-compras',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  template: `
    <div class="page-container operations-page">
      <header class="page-header">
        @if (vista() === 'proveedores') {
          <div>
            
            <h1 class="page-title">Directorio de proveedores</h1>
            <p class="page-subtitle">Empresas que abastecen al taller: datos de contacto, documento y estado.</p>
          </div>
        } @else {
          <div>
            
            <h1 class="page-title">Órdenes de compra</h1>
            <p class="page-subtitle">Reposiciones registradas a proveedores. Al confirmar la recepción se generan las entradas de stock.</p>
          </div>
        }
      </header>

      @if (mensaje()) {
        <div class="notice" [class.notice-error]="esError()">{{ mensaje() }}@if (vista() === 'compras' && !proveedoresActivosLista.length && proveedoresCargadosVista()) { <a routerLink="/proveedores" class="notice-link">Ir a Proveedores →</a> }</div>
      }

      @if (vista() === 'proveedores') {
        <section class="metric-row" aria-label="Resumen de proveedores">
          <div class="metric"><span>Proveedores registrados</span><strong>{{ proveedores().length }}</strong></div>
          <div class="metric"><span>Activos</span><strong>{{ proveedoresActivos }}</strong></div>
          <div class="metric"><span>Inactivos</span><strong>{{ proveedores().length - proveedoresActivos }}</strong></div>
        </section>
        <div class="filters-card operation-filters">
          <form class="operation-search" role="search" (submit)="aplicarBusqueda($event, 'proveedores')">
            <svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path></svg>
            <input class="search-input" type="search" aria-label="Buscar proveedores" placeholder="Nombre, RUC, correo o teléfono" [value]="textoProveedor()" (input)="textoProveedor.set($any($event.target).value)" />
            @if (textoProveedor() || busquedaProveedor()) { <button class="clear-search" type="button" aria-label="Limpiar búsqueda" title="Limpiar búsqueda" (click)="limpiarBusqueda('proveedores')"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button> }
            <button class="search-submit" type="submit"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path></svg><span>Buscar</span></button>
          </form>
          <label class="checkbox-label"><input type="checkbox" [checked]="mostrarInactivos()" (change)="mostrarInactivos.set($any($event.target).checked)" /> <span>Incluir inactivos</span></label>
        </div>
        <div class="table-container">
          <table class="data-table">
            <thead><tr><th>PROVEEDOR</th><th>RUC / DOC.</th><th>CONTACTO</th><th>DIRECCIÓN</th><th>ESTADO</th><th class="text-right">ACCIONES</th></tr></thead>
            <tbody>
              @for (item of proveedoresFiltrados; track item.id) {
                <tr [class.row-inactive]="!item.activo">
                  <td><strong>{{ item.nombre }}</strong></td><td class="font-mono">{{ item.ruc || '—' }}</td>
                  <td><span>{{ item.telefono || 'Sin teléfono' }}</span><small>{{ item.email || 'Sin correo' }}</small></td>
                  <td>{{ item.direccion || '—' }}</td>
                  <td><span class="badge" [class.badge-success]="item.activo" [class.badge-neutral]="!item.activo">{{ item.activo ? 'Activo' : 'Inactivo' }}</span></td>
                  <td class="text-right"><div class="row-actions"><button class="btn-action action-edit" type="button" (click)="abrirProveedor(item)">Editar</button><button class="btn-action" [class.action-danger]="item.activo" [class.action-enable]="!item.activo" type="button" (click)="cambiarEstadoProveedor(item)">{{ item.activo ? 'Desactivar' : 'Activar' }}</button></div></td>
                </tr>
              } @empty {
                <tr><td colspan="6" class="empty-cell">No hay proveedores que coincidan con la búsqueda.</td></tr>
              }
            </tbody>
          </table>
        </div>
      } @else {
        <section class="metric-row" aria-label="Resumen de compras">
          <div class="metric"><span>Órdenes registradas</span><strong>{{ compras().length }}</strong></div>
          <div class="metric"><span>Pendientes de recepción</span><strong>{{ comprasPendientes }}</strong></div>
          <div class="metric"><span>Recibidas</span><strong>{{ comprasRecibidas }}</strong></div>
        </section>
        <div class="filters-card operation-filters">
          <form class="operation-search" role="search" (submit)="aplicarBusqueda($event, 'compras')">
            <svg class="search-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path></svg>
            <input class="search-input" type="search" aria-label="Buscar órdenes" placeholder="Número de orden o proveedor" [value]="textoCompra()" (input)="textoCompra.set($any($event.target).value)" />
            @if (textoCompra() || busquedaCompra()) { <button class="clear-search" type="button" aria-label="Limpiar búsqueda" title="Limpiar búsqueda" (click)="limpiarBusqueda('compras')"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button> }
            <button class="search-submit" type="submit"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path></svg><span>Buscar</span></button>
          </form>
          <select class="form-control filter-select" aria-label="Filtrar por estado" [value]="estadoCompra()" (change)="estadoCompra.set($any($event.target).value)">
            <option value="">Todos los estados</option><option value="pendiente">Pendiente</option><option value="recibida">Recibida</option><option value="anulada">Anulada</option>
          </select>
        </div>
        <div class="table-container">
          <table class="data-table">
            <thead><tr><th>ORDEN</th><th>FECHA</th><th>PROVEEDOR</th><th>ARTÍCULOS</th><th class="text-right">TOTAL</th><th>ESTADO</th><th class="text-right">ACCIONES</th></tr></thead>
            <tbody>
              @for (item of comprasFiltradas; track item.id) {
                <tr>
                  <td class="font-mono text-strong">{{ item.id }}</td><td>{{ item.fecha | date:'dd/MM/yyyy' }}</td><td>{{ item.proveedor }}</td><td>{{ item.cantidadItems }} productos</td>
                  <td class="text-right font-mono text-strong">{{ item.total | currency:'PEN':'symbol':'1.2-2' }}</td><td><span class="badge" [class.badge-warning]="item.estado === 'pendiente'" [class.badge-success]="item.estado === 'recibida'" [class.badge-neutral]="item.estado === 'anulada'">{{ etiquetaEstado(item.estado) }}</span></td>
                  <td class="text-right"><div class="row-actions">
                    <button type="button" class="btn-action" (click)="abrirSustentoCompra(item)">
                      {{ item.documentos.length ? 'Facturas / Guías (' + item.documentos.length + ')' : '+ Adjuntar factura/guía' }}
                    </button>
                    @if (item.estado === 'pendiente') { <button type="button" class="btn-action action-receive" [disabled]="guardando()" (click)="recibirCompra(item)">Confirmar recepción</button><button type="button" class="btn-action action-danger" (click)="anularCompra(item)">Anular</button> }
                  </div></td>
                </tr>
              } @empty {
                <tr><td colspan="7" class="empty-cell">No hay órdenes para mostrar. Registra una compra para comenzar.</td></tr>
              }
            </tbody>
          </table>
        </div>
      }
    </div>

    @if (modalProveedor()) {
      <div class="modal-backdrop" (click)="cerrarModales()">
        <section class="operation-modal" role="dialog" aria-modal="true" aria-labelledby="provider-title" (click)="$event.stopPropagation()">
          <header class="modal-heading"><div><h2 id="provider-title">{{ proveedorEditando ? 'Editar proveedor' : 'Nuevo proveedor' }}</h2><p>Ingresa el RUC (11 dígitos) para autocompletar con SUNAT. Un DNI solo sirve para consultar el nombre en RENIEC.</p></div><button class="icon-close" type="button" aria-label="Cerrar" (click)="cerrarModales()"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button></header>
          <form [formGroup]="proveedorForm" (ngSubmit)="guardarProveedor()">
            <div class="form-grid-2">
              <div class="form-group">
                <label for="provider-doc">RUC <i>*</i> <span class="optional-label">(11 dígitos SUNAT; 8 dígitos consulta DNI)</span></label>
                <div class="doc-lookup-row">
                  <input id="provider-doc" class="form-control" formControlName="documento" inputmode="numeric" maxlength="11" autocomplete="off" [attr.aria-invalid]="!!estadoReniec() && !reniecExito()" [attr.aria-describedby]="estadoReniec() ? 'provider-doc-status' : null" placeholder="11 dígitos (RUC) u 8 (consulta DNI)" (input)="alCambiarDocumentoProveedor($event)" />
                  <button type="button" class="btn btn-secondary btn-lookup" [disabled]="consultandoDoc() || (proveedorForm.controls.documento.value.length !== 8 && proveedorForm.controls.documento.value.length !== 11)" (click)="buscarDocumentoProveedorManual()">
                    {{ consultandoDoc() ? 'Buscando…' : 'SUNAT / RENIEC' }}
                  </button>
                </div>
                @if (estadoReniec()) {
                  <small id="provider-doc-status" class="reniec-status" [class.reniec-ok]="reniecExito()" [class.reniec-warn]="!reniecExito() && !errorRucProveedor()" [class.reniec-error]="errorRucProveedor()" role="status">{{ estadoReniec() }}</small>
                }
              </div>
              <div class="form-group"><label for="provider-phone">Teléfono</label><input id="provider-phone" class="form-control" formControlName="telefono" placeholder="Teléfono de contacto" /></div>
              <div class="form-group span-two"><label for="provider-name">Razón social / Nombres y apellidos <i>*</i></label><input id="provider-name" class="form-control" formControlName="nombre" placeholder="Se autocompleta con el DNI/RUC o escríbelo" /></div>
              <div class="form-group span-two"><label for="provider-email">Correo electrónico</label><input id="provider-email" type="email" class="form-control" formControlName="correo" placeholder="compras@proveedor.pe" /></div>
              <div class="form-group span-two"><label for="provider-address">Dirección</label><input id="provider-address" class="form-control" formControlName="direccion" placeholder="Dirección fiscal o comercial" /></div>
            </div>
            <footer class="modal-actions"><button type="button" class="btn btn-secondary" (click)="cerrarModales()">Cancelar</button><button type="submit" class="btn btn-primary" [disabled]="proveedorForm.invalid">{{ proveedorEditando ? 'Guardar cambios' : 'Crear proveedor' }}</button></footer>
          </form>
        </section>
      </div>
    }

    @if (modalCompra()) {
      <div class="modal-backdrop" (click)="cerrarModales()">
        <section class="operation-modal purchase-modal" role="dialog" aria-modal="true" aria-labelledby="purchase-title" (click)="$event.stopPropagation()">
          <header class="modal-heading"><div><h2 id="purchase-title">Registrar compra</h2><p>La recepción confirmada genera movimientos de entrada.</p></div><button class="icon-close" type="button" aria-label="Cerrar" (click)="cerrarModales()"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg></button></header>
          <div class="form-group"><label for="purchase-supplier">Proveedor <i>*</i></label><select id="purchase-supplier" class="form-control" [value]="proveedorSeleccionado()" (change)="proveedorSeleccionado.set($any($event.target).value)"><option value="">Seleccionar proveedor activo</option>@for (provider of proveedoresActivosLista; track provider.id) {<option [value]="provider.id">{{ provider.nombre }}</option>}</select></div>
          <div class="item-entry-grid">
            <div class="form-group"><label for="purchase-product">Producto</label><select id="purchase-product" class="form-control" [value]="productoSeleccionado()" (change)="productoSeleccionado.set($any($event.target).value)"><option value="">Seleccionar producto</option>@for (product of productosActivos; track product.id) {<option [value]="product.id">{{ product.codigo }} · {{ product.nombre }}</option>}</select></div>
            <div class="form-group"><label for="purchase-quantity">Cantidad</label><input id="purchase-quantity" class="form-control" type="number" min="1" step="1" [value]="cantidadItem()" (input)="cantidadItem.set(+$any($event.target).value)" /></div>
            <div class="form-group"><label for="purchase-cost">Costo unitario (S/)</label><input id="purchase-cost" class="form-control" type="number" min="0" step="0.01" [value]="costoItem()" (input)="costoItem.set(+$any($event.target).value)" /></div>
            <button class="btn btn-secondary add-line" type="button" (click)="agregarLineaCompra()"><svg class="btn-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"></path><path d="M5 12h14"></path></svg>Agregar</button>
          </div>
          <div class="lines-table-wrap"><table class="data-table compact-table"><thead><tr><th>PRODUCTO</th><th>CANT.</th><th class="text-right">COSTO</th><th class="text-right">IMPORTE</th><th></th></tr></thead><tbody>@for (line of lineasCompra(); track line.productoId) {<tr><td>{{ line.codigo }} · {{ line.producto }}</td><td>{{ line.cantidad }}</td><td class="text-right">{{ line.costoUnitario | currency:'PEN':'symbol':'1.2-2' }}</td><td class="text-right">{{ line.cantidad * line.costoUnitario | currency:'PEN':'symbol':'1.2-2' }}</td><td><button class="btn-action text-danger" type="button" aria-label="Quitar producto" (click)="quitarLineaCompra(line.productoId)">Quitar</button></td></tr>} @empty {<tr><td colspan="5" class="empty-cell">Agrega productos a la orden.</td></tr>}</tbody></table></div>
          <div class="attachment-box"><label for="purchase-documents">Documentos de sustento (Factura / Guía de remisión)</label><input id="purchase-documents" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx" (change)="cargarDocumentos($event)" /><p>PDF, imágenes u Office. Máximo 1 MB por archivo.</p>@if (documentos().length) {<ul>@for (doc of documentos(); track doc.nombre) {<li>{{ doc.nombre }} <button class="btn-action text-danger" type="button" (click)="quitarDocumento(doc.nombre)">Quitar</button></li>}</ul>}</div>
          <footer class="modal-actions purchase-footer"><strong>Total de orden <span>{{ totalBorradorCompra | currency:'PEN':'symbol':'1.2-2' }}</span></strong><div><button type="button" class="btn btn-secondary" (click)="cerrarModales()">Cancelar</button><button type="button" class="btn btn-primary" [disabled]="guardando() || !proveedorSeleccionado() || !lineasCompra().length" (click)="guardarCompra()">{{ guardando() ? 'Guardando…' : 'Registrar orden' }}</button></div></footer>
        </section>
      </div>
    }

    @if (modalSustento()) {
      <div class="modal-backdrop" (click)="cerrarModales()">
        <section class="operation-modal" role="dialog" aria-modal="true" (click)="$event.stopPropagation()">
          <header class="modal-heading">
            <div>
              <h2>Factura o guía de compra · {{ compraSustentoSeleccionada()?.id }}</h2>
              <p>Adjunta, descarga o revisa los documentos de sustento de esta orden de compra.</p>
            </div>
            <button class="icon-close" type="button" aria-label="Cerrar" (click)="cerrarModales()">✕</button>
          </header>

          <div class="attachment-box">
            <label for="sustento-files">+ Agregar factura o guía de remisión</label>
            <input id="sustento-files" type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx" (change)="adjuntarACompraExistente($event)" />
            <p>PDF, imágenes (PNG/JPG) u Office. Máximo 1 MB por archivo.</p>

            @if (compraSustentoSeleccionada()?.documentos?.length) {
              <ul>
                @for (doc of compraSustentoSeleccionada()!.documentos; track doc.nombre) {
                  <li>
                    <span><strong>{{ doc.nombre }}</strong></span>
                    <div class="row-actions">
                      <a class="btn-action document-link" [href]="doc.dataUrl" [download]="doc.nombre" target="_blank" rel="noopener">Ver / Descargar</a>
                      <button type="button" class="btn-action action-danger" (click)="eliminarDocumentoDeCompra(doc.nombre)">Eliminar</button>
                    </div>
                  </li>
                }
              </ul>
            } @else {
              <p style="margin-top:12px;">Aún no hay facturas ni guías adjuntas a esta orden de compra.</p>
            }
          </div>

          <footer class="modal-actions">
            <button type="button" class="btn btn-primary" (click)="cerrarModales()">Listo</button>
          </footer>
        </section>
      </div>
    }
  `,
  styles: [`
    .operations-page { max-width: 1360px; margin: 0 auto; }
    .section-tabs { display:flex; gap:4px; border-bottom:1px solid var(--border-color); margin:0 0 20px; }
    .section-tabs button { display:flex; gap:9px; align-items:center; padding:12px 15px; border:0; border-bottom:2px solid transparent; background:none; color:var(--text-secondary); cursor:pointer; }
    .section-tabs button.active { color:var(--accent-primary); border-bottom-color:var(--accent-primary); font-weight:600; }
    .section-tabs span { min-width:20px; padding:1px 6px; border-radius:10px; background:var(--surface-subtle); font:11px var(--font-mono); text-align:center; }
    .metric-row { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; margin-bottom:16px; }
    .metric { padding:14px 16px; border:1px solid var(--border-color); border-radius:var(--radius-md); background:var(--surface-card); display:flex; flex-direction:column; gap:6px; }
    .metric span { color:var(--text-secondary); font-size:12px; }.metric strong { font:600 22px var(--font-mono); }
    .operation-filters { display:flex; justify-content:space-between; align-items:center; gap:16px; margin-bottom:14px; }
    .operation-search { display:flex; align-items:center; gap:9px; flex:1; min-width:0; max-width:620px; height:44px; padding:4px 5px 4px 12px; background:#fff; border:1px solid var(--border-strong); border-radius:var(--radius-md); transition:border-color var(--transition-fast),box-shadow var(--transition-fast),background-color var(--transition-fast); }
    .operation-search:focus-within { border-color:var(--accent-primary); box-shadow:0 0 0 3px var(--focus-ring); }
    .search-icon { flex:0 0 18px; width:18px; height:18px; fill:none; stroke:currentColor; stroke-width:1.8; color:var(--text-muted); }
    .search-input { flex:1; min-width:0; width:100%; height:100%; padding:0; border:0; outline:none; background:transparent; color:var(--text-primary); font-size:13px; }
    .search-input::placeholder { color:var(--text-muted); opacity:1; }.search-input::-webkit-search-cancel-button { display:none; }
    .clear-search { display:grid; place-items:center; flex:0 0 28px; width:28px; height:28px; padding:0; border:0; border-radius:4px; background:transparent; color:var(--text-secondary); font-size:20px; line-height:1; cursor:pointer; }.clear-search:hover { background:var(--surface-subtle); color:var(--text-primary); }
    .search-submit { display:inline-flex; align-items:center; justify-content:center; gap:7px; flex:0 0 auto; height:34px; padding:0 13px; border:1px solid var(--accent-primary); border-radius:4px; background:var(--accent-primary); color:#fff; font-size:12px; font-weight:600; cursor:pointer; transition:background-color var(--transition-fast),border-color var(--transition-fast); }.search-submit:hover { background:var(--accent-hover); border-color:var(--accent-hover); }.search-submit:active { background:var(--accent-active); }.search-submit svg { width:15px; height:15px; fill:none; stroke:currentColor; stroke-width:2; }
    .operation-filters .filter-select { width:min(220px,45%); }
    .data-table small { display:block; color:var(--text-muted); font-size:12px; }
    .row-actions { display:flex; justify-content:flex-end; flex-wrap:wrap; gap:6px; }
    .row-actions .btn-action, .compact-table .btn-action, .attachment-box .btn-action { display:inline-flex; min-height:30px; align-items:center; justify-content:center; padding:5px 9px; border:1px solid var(--border-color); border-radius:4px; background:#fff; color:var(--text-secondary); font-size:11px; font-weight:600; line-height:1.2; text-decoration:none; white-space:nowrap; cursor:pointer; transition:background-color var(--transition-fast),border-color var(--transition-fast),color var(--transition-fast),box-shadow var(--transition-fast); }
    .row-actions .btn-action:hover, .compact-table .btn-action:hover, .attachment-box .btn-action:hover { border-color:var(--accent-border); background:var(--accent-subtle); color:var(--accent-primary); }
    .row-actions .btn-action:focus-visible, .compact-table .btn-action:focus-visible, .attachment-box .btn-action:focus-visible { outline:2px solid var(--accent-primary); outline-offset:2px; }
    .row-actions .btn-action:disabled { opacity:.5; cursor:wait; }
    .row-actions .action-danger, .compact-table .action-danger, .attachment-box .action-danger { color:var(--state-danger); border-color:var(--state-danger-border); }
    .row-actions .action-danger:hover, .compact-table .action-danger:hover, .attachment-box .action-danger:hover { color:var(--state-danger); border-color:var(--state-danger); background:var(--state-danger-bg); }
    .row-actions .action-enable { color:var(--state-success); border-color:var(--state-success-border); }
    .row-actions .action-enable:hover { color:var(--state-success); border-color:var(--state-success); background:var(--state-success-bg); }
    .row-actions .action-receive { color:var(--accent-primary); border-color:var(--accent-border); background:var(--accent-subtle); }
    .document-link { display:inline-flex; align-items:center; }
    .empty-cell { padding:32px!important; text-align:center; color:var(--text-secondary); }.notice { padding:11px 14px; margin-bottom:14px; border:1px solid var(--state-success-border); background:var(--state-success-bg); color:var(--state-success); border-radius:var(--radius-sm); }.notice-link { margin-left:10px; font-weight:700; color:inherit; text-decoration:underline; }.notice-error { color:var(--state-danger); border-color:var(--state-danger-border); background:var(--state-danger-bg); }
    .modal-backdrop { position:fixed; inset:0; z-index:1200; display:grid; place-items:center; padding:20px; background:rgba(18,28,34,.46); }
    .operation-modal { width:min(620px,100%); max-height:min(92vh,900px); overflow:auto; padding:22px; background:var(--surface-card); border:1px solid var(--border-color); border-radius:var(--radius-md); box-shadow:0 18px 48px rgba(16,24,40,.2); }
    .purchase-modal { width:min(850px,100%); }.modal-heading { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:20px; }.modal-heading h2 { margin:0; font-size:20px; }.modal-heading p { margin-top:5px; color:var(--text-secondary); font-size:13px; }
    .icon-close { width:32px; height:32px; border:1px solid var(--border-color); border-radius:4px; background:#fff; font-size:22px; cursor:pointer; }.optional-label { color:var(--text-muted); font-weight:400; }.doc-lookup-row { display:flex; gap:6px; align-items:center; }.doc-lookup-row input { flex:1; min-width:0; }.btn-lookup { height:38px; padding:0 12px; white-space:nowrap; font-size:12px; font-weight:600; }.reniec-status { display:block; margin-top:4px; font-size:11.5px; font-weight:600; }.reniec-ok { color:var(--state-success); }.reniec-warn { color:var(--text-secondary); }.reniec-error { color:var(--state-danger); }.form-grid-2 { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:0 14px; }.span-two { grid-column:span 2; }.form-group i { color:var(--state-danger); font-style:normal; }
    .modal-actions { display:flex; justify-content:flex-end; gap:9px; padding-top:16px; border-top:1px solid var(--border-color); margin-top:16px; }.item-entry-grid { display:grid; grid-template-columns:minmax(180px,1fr) 100px 150px auto; align-items:end; gap:10px; }.add-line { height:38px; margin-bottom:16px; white-space:nowrap; }
    .lines-table-wrap { overflow:auto; max-height:200px; border:1px solid var(--border-color); border-radius:var(--radius-sm); }.compact-table { min-width:550px; }.compact-table th,.compact-table td { padding:9px 10px; }.attachment-box { padding:14px 0; }.attachment-box label { display:block; margin-bottom:7px; font-weight:600; }.attachment-box input { max-width:100%; }.attachment-box p { margin-top:5px; color:var(--text-muted); font-size:12px; }.attachment-box ul { margin:8px 0 0; list-style:none; }.attachment-box li { display:flex; justify-content:space-between; gap:10px; padding:5px 0; border-bottom:1px solid var(--border-color); font-size:12px; }
    .purchase-footer { justify-content:space-between; align-items:center; }.purchase-footer strong { display:flex; flex-direction:column; gap:3px; font-size:12px; color:var(--text-secondary); }.purchase-footer strong span { color:var(--text-primary); font:600 19px var(--font-mono); }.purchase-footer div { display:flex; gap:8px; }
    @media(max-width:760px) { .metric-row { grid-template-columns:1fr; }.operation-filters { align-items:stretch; flex-direction:column; }.operation-search { width:100%; max-width:none; }.operation-filters .filter-select { width:100%; }.item-entry-grid { grid-template-columns:1fr 1fr; }.item-entry-grid .form-group:first-child { grid-column:span 2; }.add-line { margin:0 0 16px; }.table-container { overflow-x:auto; }.data-table { min-width:790px; }.operation-modal { padding:16px; }.purchase-footer { align-items:stretch; flex-direction:column; }.purchase-footer div { justify-content:flex-end; }.row-actions { justify-content:flex-start; gap:5px; }.row-actions .btn-action { min-height:34px; padding:6px 9px; } }
    @media(max-width:460px) { .form-grid-2 { grid-template-columns:1fr; }.span-two { grid-column:auto; }.page-header { align-items:flex-start; flex-direction:column; }.page-header .btn { width:100%; } }
  `],
})
export class ComprasComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly proveedoresApi = inject(ProveedorService);
  private readonly comprasApi = inject(CompraService);
  private readonly productosApi = inject(ProductoService);
  private readonly reniecApi = inject(ReniecService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private proveedoresCargados = false;
  private abrirCompraAlCargar = false;

  readonly vista = signal<'proveedores' | 'compras'>(this.route.snapshot.data['vista'] === 'proveedores' ? 'proveedores' : 'compras');
  readonly proveedores = signal<Proveedor[]>([]);
  readonly compras = signal<CompraVista[]>([]);
  readonly productos = signal<Producto[]>([]);
  readonly modalProveedor = signal(false);
  readonly modalCompra = signal(false);
  readonly modalSustento = signal(false);
  readonly compraSustentoSeleccionada = signal<CompraVista | null>(null);
  readonly consultandoDoc = signal(false);
  readonly estadoReniec = signal('');
  readonly reniecExito = signal(false);
  readonly errorRucProveedor = signal(false);
  readonly proveedorSeleccionado = signal('');
  readonly productoSeleccionado = signal('');
  readonly cantidadItem = signal(1);
  readonly costoItem = signal(0);
  readonly lineasCompra = signal<LineaOperacion[]>([]);
  readonly documentos = signal<DocumentoLocal[]>([]);
  readonly busquedaProveedor = signal('');
  readonly busquedaCompra = signal('');
  readonly textoProveedor = signal('');
  readonly textoCompra = signal('');
  readonly estadoCompra = signal('');
  readonly mostrarInactivos = signal(false);
  readonly mensaje = signal('');
  readonly esError = signal(false);
  readonly guardando = signal(false);
  proveedorEditando?: Proveedor;

  readonly proveedorForm = this.fb.nonNullable.group({
    nombre: ['', [Validators.required, Validators.maxLength(120)]],
    documento: ['', [Validators.maxLength(20)]],
    telefono: ['', [Validators.maxLength(30)]],
    correo: ['', [Validators.email, Validators.maxLength(120)]],
    direccion: ['', [Validators.maxLength(180)]],
  });

  ngOnInit(): void {
    this.refrescarListas();
    // Accesos directos desde el menú lateral (?nuevo=1)
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((params) => {
      if (params.get('nuevo') !== '1') return;
      this.router.navigate([], { relativeTo: this.route, queryParams: { nuevo: null }, queryParamsHandling: 'merge', replaceUrl: true });
      if (this.vista() === 'proveedores') this.abrirProveedor();
      else if (this.proveedoresCargados) this.abrirCompra();
      else this.abrirCompraAlCargar = true;
    });
    this.productosApi.listar().subscribe({ next: (items) => this.productos.set(items), error: () => this.notificar('No fue posible cargar el catálogo de productos.', true) });
  }

  proveedoresCargadosVista(): boolean { return this.proveedoresCargados; }
  get proveedoresActivos(): number { return this.proveedores().filter((item) => item.activo).length; }
  get proveedoresActivosLista(): Proveedor[] { return this.proveedores().filter((item) => item.activo); }
  get productosActivos(): Producto[] { return this.productos().filter((item) => item.activo); }
  get comprasPendientes(): number { return this.compras().filter((item) => item.estado === 'pendiente').length; }
  get comprasRecibidas(): number { return this.compras().filter((item) => item.estado === 'recibida').length; }
  get totalBorradorCompra(): number { return this.lineasCompra().reduce((sum, line) => sum + line.cantidad * line.costoUnitario, 0); }
  get proveedoresFiltrados(): Proveedor[] {
    const query = this.busquedaProveedor().trim().toLowerCase();
    return this.proveedores().filter((item) => (this.mostrarInactivos() || item.activo) && `${item.nombre} ${item.ruc ?? ''} ${item.email ?? ''} ${item.telefono ?? ''}`.toLowerCase().includes(query));
  }
  get comprasFiltradas(): CompraVista[] {
    const query = this.busquedaCompra().trim().toLowerCase();
    return this.compras().filter((item) => (!this.estadoCompra() || item.estado === this.estadoCompra()) && `${item.id} ${item.proveedor}`.toLowerCase().includes(query));
  }

  aplicarBusqueda(event: Event, tipo: 'proveedores' | 'compras'): void {
    event.preventDefault();
    if (tipo === 'proveedores') this.busquedaProveedor.set(this.textoProveedor().trim());
    else this.busquedaCompra.set(this.textoCompra().trim());
  }

  limpiarBusqueda(tipo: 'proveedores' | 'compras'): void {
    if (tipo === 'proveedores') { this.textoProveedor.set(''); this.busquedaProveedor.set(''); }
    else { this.textoCompra.set(''); this.busquedaCompra.set(''); }
  }

  abrirProveedor(item?: Proveedor): void {
    this.proveedorEditando = item;
    this.estadoReniec.set('');
    this.reniecExito.set(false);
    this.errorRucProveedor.set(false);
    this.consultandoDoc.set(false);
    this.proveedorForm.reset(item ? {
      nombre: item.nombre,
      documento: item.ruc ?? '',
      telefono: item.telefono ?? '',
      correo: item.email ?? '',
      direccion: item.direccion ?? '',
    } : { nombre: '', documento: '', telefono: '', correo: '', direccion: '' });
    this.modalProveedor.set(true);
  }

  async alCambiarDocumentoProveedor(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const limpio = input.value.replace(/\D+/g, '').slice(0, 11);
    input.value = limpio;
    this.proveedorForm.controls.documento.setValue(limpio);
    this.estadoReniec.set('');
    this.errorRucProveedor.set(false);
    if (limpio.length === 8 || limpio.length === 11) {
      await this.consultarReniecProveedor(limpio);
    }
  }

  async buscarDocumentoProveedorManual(): Promise<void> {
    const doc = this.proveedorForm.controls.documento.value.replace(/\D+/g, '');
    if (doc.length === 8 || doc.length === 11) {
      await this.consultarReniecProveedor(doc);
    }
  }

  private async consultarReniecProveedor(doc: string): Promise<void> {
    this.consultandoDoc.set(true);
    this.estadoReniec.set(doc.length === 8 ? 'Consultando DNI en RENIEC…' : 'Consultando RUC en SUNAT…');
    this.reniecExito.set(false);
    const res = await this.reniecApi.consultarDocumento(doc);
    this.consultandoDoc.set(false);
    if (this.proveedorForm.controls.documento.value !== doc) return;
    if (res) {
      this.proveedorForm.controls.nombre.setValue(res.nombreCompleto);
      if (res.direccion && !this.proveedorForm.controls.direccion.value.trim()) {
        this.proveedorForm.controls.direccion.setValue(res.direccion);
      }
      this.reniecExito.set(true);
      this.estadoReniec.set(`✓ ${res.tipo} verificado: ${res.nombreCompleto}`);
    } else {
      this.reniecExito.set(false);
      this.estadoReniec.set(`No se encontró el ${doc.length === 8 ? 'DNI' : 'RUC'}; puedes ingresar la razón social manualmente.`);
    }
  }

  guardarProveedor(): void {
    if (this.proveedorForm.invalid) return;
    const values = this.proveedorForm.getRawValue();
    const documento = values.documento.trim();
    if (!/^\d{11}$/.test(documento)) {
      this.reniecExito.set(false);
      this.errorRucProveedor.set(true);
      this.estadoReniec.set(
        !documento
          ? 'El RUC de 11 dígitos es obligatorio para registrar al proveedor.'
          : 'Para registrar al proveedor ingresa su RUC de 11 dígitos (el DNI solo sirve para consultar el nombre).'
      );
      document.getElementById('provider-doc')?.focus();
      return;
    }
    if (this.proveedores().some((p) => p.id !== this.proveedorEditando?.id && p.ruc === documento)) {
      this.reniecExito.set(false);
      this.errorRucProveedor.set(true);
      this.estadoReniec.set('Ya existe un proveedor registrado con este RUC.');
      document.getElementById('provider-doc')?.focus();
      return;
    }
    this.errorRucProveedor.set(false);
    const dto = {
      nombre: values.nombre.trim(),
      ruc: documento,
      telefono: values.telefono.trim() || null,
      email: values.correo.trim() || null,
      direccion: values.direccion.trim() || null,
    };
    const request$ = this.proveedorEditando
      ? this.proveedoresApi.actualizar(this.proveedorEditando.id, dto)
      : this.proveedoresApi.crear(dto);

    request$.subscribe({
      next: () => {
        this.refrescarListas();
        this.modalProveedor.set(false);
        this.notificar(this.proveedorEditando ? 'Proveedor actualizado.' : 'Proveedor agregado al directorio.');
      },
      error: (error) => {
        const msg = error?.error?.mensaje ?? 'No se pudo guardar el proveedor.';
        this.reniecExito.set(false);
        this.errorRucProveedor.set(true);
        this.estadoReniec.set(msg);
        this.notificar(msg, true);
      },
    });
  }

  cambiarEstadoProveedor(item: Proveedor): void {
    if (item.activo && this.compras().some((compra) => compra.proveedorId === item.id && compra.estado === 'pendiente')) {
      this.notificar('No puedes desactivar un proveedor con compras pendientes.', true);
      return;
    }
    this.proveedoresApi.cambiarEstado(item.id).subscribe({
      next: () => {
        this.refrescarListas();
        this.notificar(`Proveedor ${item.activo ? 'desactivado' : 'activado'}.`);
      },
      error: (error) => this.notificar(error?.error?.mensaje ?? 'No se pudo actualizar el estado del proveedor.', true),
    });
  }

  abrirCompra(): void {
    if (!this.proveedoresActivosLista.length) {
      this.notificar('Registra o activa un proveedor en el módulo Proveedores antes de crear una compra.', true);
      return;
    }
    this.proveedorSeleccionado.set('');
    this.productoSeleccionado.set('');
    this.cantidadItem.set(1);
    this.costoItem.set(0);
    this.lineasCompra.set([]);
    this.documentos.set([]);
    this.modalCompra.set(true);
  }

  agregarLineaCompra(): void {
    const product = this.productosActivos.find((item) => item.id === this.productoSeleccionado());
    const quantity = this.cantidadItem();
    const cost = this.costoItem();
    if (!product || !Number.isInteger(quantity) || quantity < 1 || cost < 0 || !Number.isFinite(cost)) {
      this.notificar('Selecciona un producto e indica cantidad y costo válidos.', true);
      return;
    }
    const line: LineaOperacion = { productoId: product.id, codigo: product.codigo, producto: product.nombre, cantidad: quantity, costoUnitario: cost, precioUnitario: product.precioVenta, devuelta: 0 };
    this.lineasCompra.update((lines) => [...lines.filter((item) => item.productoId !== line.productoId), line]);
    this.productoSeleccionado.set('');
    this.cantidadItem.set(1);
    this.costoItem.set(0);
  }

  quitarLineaCompra(productId: string): void { this.lineasCompra.update((lines) => lines.filter((line) => line.productoId !== productId)); }

  async cargarDocumentos(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    for (const file of files) {
      if (file.size > 1024 * 1024) { this.notificar(`${file.name} supera el límite de 1 MB.`, true); continue; }
      try {
        const dataUrl = await this.leerArchivo(file);
        this.documentos.update((items) => [...items.filter((item) => item.nombre !== file.name), { nombre: file.name, dataUrl, tipo: file.type, bytes: file.size }]);
      } catch { this.notificar(`No se pudo leer ${file.name}.`, true); }
    }
    input.value = '';
  }

  quitarDocumento(name: string): void { this.documentos.update((items) => items.filter((item) => item.nombre !== name)); }

  guardarCompra(): void {
    const provider = this.proveedoresActivosLista.find((item) => item.id === this.proveedorSeleccionado());
    if (!provider || !this.lineasCompra().length) return;
    const dto = {
      proveedorId: provider.id,
      items: this.lineasCompra().map((line) => ({
        productoId: line.productoId,
        cantidad: line.cantidad,
        precioUnitario: line.costoUnitario,
      })),
    };
    this.guardando.set(true);
    const adjuntos = [...this.documentos()];
    this.comprasApi.crear(dto, crypto.randomUUID()).subscribe({
      next: (item) => {
        this.guardando.set(false);
        if (adjuntos.length) {
          this.guardarDocumentosLocal(item.id, adjuntos);
        }
        this.refrescarListas();
        this.modalCompra.set(false);
        this.notificar(`Orden ${item.id} registrada${adjuntos.length ? ' con su factura/guía adjunta' : ''}.`);
      },
      error: (error) => {
        this.guardando.set(false);
        this.notificar(error?.error?.mensaje ?? 'No se pudo registrar la compra.', true);
      },
    });
  }

  abrirSustentoCompra(item: CompraVista): void {
    this.compraSustentoSeleccionada.set(item);
    this.modalSustento.set(true);
  }

  async adjuntarACompraExistente(event: Event): Promise<void> {
    const compra = this.compraSustentoSeleccionada();
    if (!compra) return;
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    const actuales = [...compra.documentos];
    for (const file of files) {
      if (file.size > 1024 * 1024) {
        this.notificar(`${file.name} supera el límite de 1 MB.`, true);
        continue;
      }
      try {
        const dataUrl = await this.leerArchivo(file);
        const idx = actuales.findIndex((d) => d.nombre === file.name);
        if (idx >= 0) actuales.splice(idx, 1);
        actuales.push({ nombre: file.name, dataUrl, tipo: file.type, bytes: file.size });
      } catch {
        this.notificar(`No se pudo leer ${file.name}.`, true);
      }
    }
    input.value = '';
    this.guardarDocumentosLocal(compra.id, actuales);
    const actualizada = { ...compra, documentos: actuales };
    this.compraSustentoSeleccionada.set(actualizada);
    this.compras.update((lista) => lista.map((c) => (c.id === compra.id ? actualizada : c)));
    this.notificar('Factura / guía adjuntada a la orden de compra.');
  }

  eliminarDocumentoDeCompra(nombre: string): void {
    const compra = this.compraSustentoSeleccionada();
    if (!compra) return;
    const nuevos = compra.documentos.filter((d) => d.nombre !== nombre);
    this.guardarDocumentosLocal(compra.id, nuevos);
    const actualizada = { ...compra, documentos: nuevos };
    this.compraSustentoSeleccionada.set(actualizada);
    this.compras.update((lista) => lista.map((c) => (c.id === compra.id ? actualizada : c)));
  }

  private obtenerDocumentosLocal(compraId: string): DocumentoLocal[] {
    try {
      const raw = localStorage.getItem(`srv_compra_docs:${compraId}`);
      return raw ? (JSON.parse(raw) as DocumentoLocal[]) : [];
    } catch {
      return [];
    }
  }

  private guardarDocumentosLocal(compraId: string, docs: DocumentoLocal[]): void {
    try {
      if (docs.length) localStorage.setItem(`srv_compra_docs:${compraId}`, JSON.stringify(docs));
      else localStorage.removeItem(`srv_compra_docs:${compraId}`);
    } catch {
      this.notificar('No se pudo guardar el archivo en el almacenamiento local (límite de tamaño excedido).', true);
    }
  }

  recibirCompra(item: CompraVista): void {
    if (!confirm(`¿Confirmas la recepción completa de ${item.id}? Se registrarán entradas para sus productos.`)) return;
    this.guardando.set(true);
    this.comprasApi.recibir(item.id, crypto.randomUUID()).subscribe({
      next: () => {
        this.guardando.set(false);
        this.refrescarListas();
        this.notificar(`Compra ${item.id} recibida y entradas registradas.`);
      },
      error: (error) => {
        this.guardando.set(false);
        this.notificar(error?.error?.mensaje ?? 'No se pudo completar la recepción. Revisa el stock y vuelve a intentarlo.', true);
      },
    });
  }

  anularCompra(item: CompraVista): void {
    const motivo = window.prompt(`Motivo de anulación de ${item.id}:`);
    if (!motivo || !motivo.trim()) return;
    this.comprasApi.anular(item.id, motivo.trim(), crypto.randomUUID()).subscribe({
      next: () => {
        this.refrescarListas();
        this.notificar(`Compra ${item.id} anulada.`);
      },
      error: (error) => this.notificar(error?.error?.mensaje ?? 'No se pudo anular la compra.', true),
    });
  }

  etiquetaEstado(estado: CompraVista['estado']): string { return estado === 'pendiente' ? 'Pendiente' : estado === 'recibida' ? 'Recibida' : 'Anulada'; }
  cerrarModales(): void { this.modalProveedor.set(false); this.modalCompra.set(false); this.modalSustento.set(false); }

  private refrescarListas(): void {
    this.proveedoresApi.listar({ size: 100 }).subscribe({
      next: (items) => {
        this.proveedores.set(items);
        this.proveedoresCargados = true;
        if (this.abrirCompraAlCargar) {
          this.abrirCompraAlCargar = false;
          this.abrirCompra();
        }
      },
      error: () => this.notificar('No fue posible cargar los proveedores.', true),
    });
    this.comprasApi.listar({ size: 100 }).subscribe({
      next: (page) => this.compras.set(page.content.map((item) => this.aCompraVista(item))),
      error: () => this.notificar('No fue posible cargar las compras.', true),
    });
  }

  private aCompraVista(item: CompraResumen): CompraVista {
    const estado = item.estado === 'REGISTRADA' ? 'pendiente' : item.estado === 'RECIBIDA' ? 'recibida' : 'anulada';
    return {
      id: item.id,
      fecha: item.fecha,
      proveedor: item.proveedorNombre,
      cantidadItems: item.cantidadItems,
      total: item.total,
      estado,
      proveedorId: item.proveedorId,
      documentos: this.obtenerDocumentosLocal(item.id),
    };
  }
  private notificar(text: string, error = false): void { this.mensaje.set(text); this.esError.set(error); window.setTimeout(() => { if (this.mensaje() === text) this.mensaje.set(''); }, 5000); }
  private leerArchivo(file: File): Promise<string> { return new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(); reader.onerror = () => reject(); reader.readAsDataURL(file); }); }
}