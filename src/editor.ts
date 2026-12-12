import { Component, inject } from "@angular/core";
import {
  FormBuilder,
  ReactiveFormsModule,
  Validators as V,
} from "@angular/forms";
import {
  MatDialogRef,
  MAT_DIALOG_DATA,
  MatDialogModule,
} from "@angular/material/dialog";
import { MatCheckboxModule } from "@angular/material/checkbox";
import {
  merge,
  filter,
  Subject,
  debounceTime,
  switchMap,
  take,
  map,
  of,
  catchError,
} from "rxjs";
import { ProductosService } from "./productos.service";

export const categorias = ["Analgésicos", "Higiene", "Curaciones"];
@Component({
  imports: [ReactiveFormsModule, MatDialogModule, MatCheckboxModule],
  template: ` <h2 mat-dialog-title>
      {{ p ? "Editar Producto" : "Nuevo Producto" }}
    </h2>
    <form [formGroup]="form" (ngSubmit)="guardar()">
      <mat-dialog-content>
        @for (group of groups; track group.title) {
          <h4>{{ group.title }}</h4>
          <div class="grid">
            @for (k of group.fields; track k) {
              <label
                >{{ labels[k] }}
                @if (k === "categoria" || k === "proveedor") {
                  <select [formControlName]="k">
                    <option value="">Seleccionar</option>
                    @for (
                      o of k === "categoria" ? cats : data.proveedores;
                      track o
                    ) {
                      <option>{{ o }}</option>
                    }
                  </select>
                } @else if (types[k] === "number") {
                  <input type="number" [formControlName]="k" step="any" />
                } @else {
                  <input
                    [formControlName]="k"
                    [placeholder]="k === 'sku' ? 'MED-0000' : ''"
                  />
                }
                @if (form.get(k).pending) {
                  <small>Consultando…</small>
                }
                @if (
                  form.get(k).invalid &&
                  (form.get(k).dirty || form.get(k).touched)
                ) {
                  <small>{{
                    form.get(k).hasError("ocupado")
                      ? "SKU registrado"
                      : form.get(k).hasError("red")
                        ? "Sin conexión"
                        : errors[k] || "Campo obligatorio"
                  }}</small>
                }
                @if (k === "precioVenta" && form.hasError("margen")) {
                  <small>La venta debe superar el costo.</small>
                }
              </label>
            }
          </div>
        }
        <mat-checkbox formControlName="esPerecedero"
          >Producto perecedero</mat-checkbox
        >
        @if (form.value.esPerecedero) {
          <label
            >Vencimiento<input type="date" formControlName="fechaVencimiento" />
            @if (form.get("fechaVencimiento").invalid) {
              <small>Indique una fecha.</small>
            }
          </label>
        }
        <small>{{ error }}</small>
      </mat-dialog-content>
      <mat-dialog-actions align="end"
        ><button type="button" class="light" (click)="cancelar()">
          Cancelar
        </button>
        <button [disabled]="busy || form.pending">
          {{ p ? "Guardar cambios" : "Guardar Producto" }}
        </button></mat-dialog-actions
      >
    </form>`,
})
export class Editor {
  data = inject(MAT_DIALOG_DATA);
  p = this.data.p;
  ref = inject(MatDialogRef);
  api = inject(ProductosService);
  cats = categorias;
  busy = false;
  error = "";
  groups = [
    {
      title: "Identificación",
      fields: ["sku", "barras", "nombre", "categoria"],
    },
    { title: "Precios en soles", fields: ["costoCompra", "precioVenta"] },
    {
      title: "Control de inventario",
      fields: ["stockMinimo", "lote", "proveedor"],
    },
  ];
  labels = {
    sku: "SKU",
    barras: "Código de barras",
    nombre: "Nombre del producto",
    categoria: "Categoría",
    costoCompra: "Costo de compra",
    precioVenta: "Precio de venta",
    stockMinimo: "Stock mínimo",
    lote: "Lote",
    proveedor: "Proveedor",
  };
  types = {
    costoCompra: "number",
    precioVenta: "number",
    stockMinimo: "number",
  };
  errors = {
    sku: "Use MED-0000",
    barras: "De 8 a 14 dígitos",
    nombre: "De 4 a 80 caracteres",
    costoCompra: "Importe positivo",
    precioVenta: "Importe positivo",
    stockMinimo: "Entero positivo",
    lote: "2 a 24 letras mayúsculas, números o guiones",
  };
  form = inject(FormBuilder).group(
    {
      sku: [
        "",
        [V.required, V.pattern(/^MED-\d{4}$/)],
        (c) => {
          const s = new Subject<string>();
          const result = s.pipe(
            debounceTime(350),
            switchMap((v) => this.api.verificarSku(v)),
            map((v) => (v ? { ocupado: true } : null)),
            catchError(() => of({ red: true })),
            take(1),
          );
          queueMicrotask(() => s.next(c.value));
          return result;
        },
      ],
      barras: ["", [V.required, V.pattern(/^\d{8,14}$/)]],
      nombre: [
        "",
        [
          V.required,
          V.minLength(4),
          V.maxLength(80),
          V.pattern(/^\s*\S.{2,}\S\s*$/),
        ],
      ],
      categoria: ["", V.required],
      proveedor: ["", V.required],
      lote: ["", [V.required, V.pattern(/^[A-Z0-9-]{2,24}$/)]],
      costoCompra: [null, [V.required, V.min(0.01)]],
      precioVenta: [null, [V.required, V.min(0.01)]],
      stockMinimo: [null, [V.required, V.pattern(/^[1-9]\d*$/)]],
      esPerecedero: false,
      fechaVencimiento: [""],
    },
    {
      validators: (g) =>
        g.value.precioVenta != null &&
        g.value.precioVenta <= g.value.costoCompra
          ? { margen: true }
          : null,
    },
  );
  constructor() {
    const c = this.form.controls;
    c.fechaVencimiento.disable();
    c.esPerecedero.valueChanges.subscribe((on) => {
      const f = c.fechaVencimiento;
      if (on) {
        f.enable();
        f.setValidators(V.required);
      } else {
        f.clearValidators();
        f.reset("");
        f.disable();
      }
      f.updateValueAndValidity();
    });
    if (this.p) {
      c.sku.disable();
      this.form.patchValue(this.p);
    }
    merge(
      this.ref.backdropClick(),
      this.ref
        .keydownEvents()
        .pipe(filter((e: KeyboardEvent) => e.key === "Escape")),
    ).subscribe(() => this.cancelar());
  }
  cancelar() {
    if (!this.busy && (!this.form.dirty || confirm("¿Descartar los cambios?")))
      this.ref.close();
  }
  guardar() {
    this.form.markAllAsTouched();
    if (!this.form.valid || this.busy) return;
    this.busy = true;
    const v = this.form.getRawValue();
    (this.p
      ? this.api.actualizarProducto(this.p.id, v)
      : this.api.crearProducto(v)
    ).subscribe({
      next: () => this.ref.close(true),
      error: (e) => {
        this.busy = false;
        this.error = e.message;
      },
    });
  }
}
