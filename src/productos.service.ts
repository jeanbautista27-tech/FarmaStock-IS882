import { Injectable, inject } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { catchError, map, throwError } from "rxjs";

@Injectable({ providedIn: "root" })
export class ProductosService {
  http = inject(HttpClient);
  url = "/api/productos";
  buscarProductos(termino = "", categoria = "", soloCriticos = false) {
    return this.http.get<any[]>(this.url, {
      params: { termino, categoria, soloCriticos },
    });
  }
  verificarSku(sku: string) {
    return this.http
      .get<{ existe: boolean }>("/api/sku", { params: { sku } })
      .pipe(map((r) => r.existe));
  }
  crearProducto(data: any) {
    return this.http.post(this.url, data).pipe(catchError(this.error));
  }
  actualizarProducto(id: number, data: any) {
    return this.http
      .put(this.url + "/" + id, data)
      .pipe(catchError(this.error));
  }
  eliminar(id: number) {
    return this.http.delete(this.url + "/" + id).pipe(catchError(this.error));
  }
  error(e: any) {
    return throwError(
      () => new Error(e.error?.message || "No se pudo guardar el producto"),
    );
  }
}
