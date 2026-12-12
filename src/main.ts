import { Component, inject, ViewChild } from "@angular/core";
import { bootstrapApplication } from "@angular/platform-browser";
import { provideAnimations } from "@angular/platform-browser/animations";
import { provideHttpClient, withInterceptors } from "@angular/common/http";
import {
  provideRouter,
  RouterOutlet,
  RouterLink,
  RouterLinkActive,
  ActivatedRoute,
} from "@angular/router";
import { CommonModule } from "@angular/common";
import { FormsModule, ReactiveFormsModule, FormControl } from "@angular/forms";
import { MatTableModule, MatTableDataSource } from "@angular/material/table";
import {
  MatPaginator,
  MatPaginatorModule,
  MatPaginatorIntl,
} from "@angular/material/paginator";
import { MatSlideToggleModule } from "@angular/material/slide-toggle";
import { MatDialog, MatDialogModule } from "@angular/material/dialog";
import { MatProgressBarModule } from "@angular/material/progress-bar";
import {
  combineLatest,
  startWith,
  switchMap,
  catchError,
  of,
  Subject,
  debounceTime,
  distinctUntilChanged,
  finalize,
} from "rxjs";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Editor, categorias } from "./editor";
import { ProductosService } from "./productos.service";
import { validar } from "../shared/reglas";
const pages = ["Catálogo", "Kardex", "Proveedores", "Valorización"];
@Component({
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    MatTableModule,
    MatPaginatorModule,
    MatSlideToggleModule,
    MatDialogModule,
    MatProgressBarModule,
  ],
  templateUrl: "./panel.html",
})
class Panel {
  api = inject(ProductosService);
  dialog = inject(MatDialog);
  page = inject(ActivatedRoute).snapshot.data["page"];
  title = pages[this.page];
  cats = categorias;
  term = new FormControl("");
  cat = new FormControl("");
  crit = new FormControl(false);
  refresh = new Subject<void>();
  loading = false;
  error = "";
  providers: string[] = [];
  history: any[] = [];
  table = new MatTableDataSource<any>();
  cols = [
    "Producto",
    "Categoría",
    "Venta",
    "Mínimo",
    "Stock",
    "Estado",
    "Acciones",
  ];
  @ViewChild(MatPaginator) set paginator(p: MatPaginator) {
    if (p) this.table.paginator = p;
  }
  constructor() {
    if (this.page === 0 || this.page === 2) this.providersLoad();
    if (this.page === 1) this.historyLoad();
    if (this.page === 0 || this.page === 3)
      combineLatest([
        this.term.valueChanges.pipe(
          startWith(""),
          debounceTime(350),
          distinctUntilChanged(),
        ),
        this.cat.valueChanges.pipe(startWith("")),
        this.crit.valueChanges.pipe(startWith(false)),
        this.refresh.pipe(startWith(null)),
      ])
        .pipe(
          switchMap(([t, c, s]) => {
            this.loading = true;
            this.error = "";
            return this.api.buscarProductos(t.trim(), c, s).pipe(
              catchError((e) => {
                this.fail(e);
                return of([]);
              }),
              finalize(() => (this.loading = false)),
            );
          }),
          takeUntilDestroyed(),
        )
        .subscribe((rows) => {
          this.table.data = rows;
          this.table.paginator?.firstPage();
        });
  }
  fail = (e: any) => (this.error = e.error?.message || e.message);
  providersLoad() {
    this.api.http
      .get<string[]>("/api/proveedores")
      .subscribe({ next: (r) => (this.providers = r), error: this.fail });
  }
  historyLoad() {
    this.api.http
      .get<any[]>("/api/movimientos")
      .subscribe({ next: (r) => (this.history = r), error: this.fail });
  }
  total(key: string) {
    return this.table.data.reduce((s, p) => s + p.stockActual * p[key], 0);
  }
  get critical() {
    return this.table.data.filter((p) => p.stockActual <= p.stockMinimo).length;
  }
  add() {
    const nombre = prompt("Nombre del proveedor");
    if (nombre)
      this.api.http.post("/api/proveedores", { nombre }).subscribe({
        next: () => {
          this.error = "";
          this.providersLoad();
        },
        error: this.fail,
      });
  }
  edit(p?: any) {
    this.dialog
      .open(Editor, {
        data: { p, proveedores: this.providers },
        width: "660px",
        maxWidth: "96vw",
        disableClose: true,
      })
      .afterClosed()
      .subscribe((ok) => {
        if (ok) this.refresh.next();
      });
  }
  remove(p: any) {
    if (confirm("¿Dar de baja " + p.nombre + "?"))
      this.api
        .eliminar(p.id)
        .subscribe({ next: () => this.refresh.next(), error: this.fail });
  }
  move(p: any, tipo: string) {
    const raw = prompt(
      tipo + " · " + p.nombre + " · Lote " + p.lote + "\nCantidad en unidades",
    );
    if (!raw) return;
    const cantidad = Number(raw);
    this.error = validar(tipo, cantidad, p.stockActual, p.lote);
    if (!this.error)
      this.api.http
        .post("/api/movimientos", {
          producto: p.id,
          tipo,
          lote: p.lote,
          cantidad,
        })
        .subscribe({ next: () => this.refresh.next(), error: this.fail });
  }
  inverse(m: any) {
    if (confirm("¿Aprobar el ajuste inverso del movimiento " + m.id + "?"))
      this.api.http
        .post("/api/movimientos", {
          producto: m.producto,
          lote: m.lote,
          tipo: "Ajuste",
          referencia: m.id,
        })
        .subscribe({
          next: () => {
            this.error = "";
            this.historyLoad();
          },
          error: this.fail,
        });
  }
  adjusted(m: any) {
    return this.history.some((x) => x.referencia === m.id);
  }
}
@Component({
  selector: "app-root",
  imports: [RouterOutlet, RouterLink, RouterLinkActive, FormsModule],
  template: ` @if (ok) {
      <header>
        <b>✚　FarmaStock</b>
        <nav>
          @for (name of pages; track name; let i = $index) {
            <a [routerLink]="['/panel' + i]" routerLinkActive="active">{{
              name
            }}</a>
          }
        </nav>
        <button (click)="exit()">Salir</button>
      </header>
      <main><router-outlet /></main>
    } @else {
      <form class="login" (ngSubmit)="login()">
        <b>✚　FarmaStock</b>
        <h1>Acceso de supervisor</h1>
        <input
          type="password"
          name="clave"
          placeholder="Clave de acceso"
          [(ngModel)]="key"
        /><button>Ingresar</button><small>{{ error }}</small>
      </form>
    }`,
})
class App {
  pages = pages;
  key = "";
  ok = false;
  error = "";
  api = inject(ProductosService);
  login() {
    sessionStorage.setItem("key", this.key);
    this.api.http.get<any>("/api/sesion").subscribe({
      next: (r) => {
        this.ok = r.role === "Supervisor";
        if (!this.ok) this.error = "Use la aplicación de almacén";
      },
      error: () => (this.error = "Revise la clave y la conexión a la API"),
    });
  }
  exit() {
    sessionStorage.clear();
    location.reload();
  }
}
const intl = new MatPaginatorIntl();
intl.itemsPerPageLabel = "Filas";
intl.nextPageLabel = "Siguiente";
intl.previousPageLabel = "Anterior";
intl.getRangeLabel = (p, s, n) =>
  (n ? p * s + 1 : 0) + " – " + Math.min(n, (p + 1) * s) + " de " + n;
bootstrapApplication(App, {
  providers: [
    provideAnimations(),
    provideHttpClient(
      withInterceptors([
        (r, next) =>
          next(
            r.clone({
              setHeaders: { "X-Key": sessionStorage.getItem("key") || "" },
            }),
          ),
      ]),
    ),
    { provide: MatPaginatorIntl, useValue: intl },
    provideRouter([
      ...pages.map((_, page) => ({
        path: "panel" + page,
        component: Panel,
        data: { page },
      })),
      { path: "**", redirectTo: "panel0" },
    ]),
  ],
});
