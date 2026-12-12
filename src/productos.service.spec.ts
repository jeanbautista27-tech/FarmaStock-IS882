import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import {
  provideHttpClientTesting,
  HttpTestingController,
} from "@angular/common/http/testing";
import { ProductosService } from "./productos.service";
describe("ProductosService", () => {
  let api: ProductosService, http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    api = TestBed.inject(ProductosService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  it("unifica texto, categoría y alerta en un GET", () => {
    api
      .buscarProductos("para", "Analgésicos", true)
      .subscribe((r) => expect(r.length).toBe(1));
    const req = http.expectOne(
      (r) => r.url === "/api/productos" && r.method === "GET",
    );
    expect(req.request.params.keys().length).toBe(3);
    expect(req.request.params.get("termino")).toBe("para");
    expect(req.request.params.get("categoria")).toBe("Analgésicos");
    expect(req.request.params.get("soloCriticos")).toBe("true");
    req.flush([{ id: 1 }]);
  });
  for (const existe of [true, false])
    it("convierte existe en " + existe, () => {
      let resultado: boolean;
      api.verificarSku("MED-4821").subscribe((v) => (resultado = v));
      http
        .expectOne({ method: "GET", url: "/api/sku?sku=MED-4821" })
        .flush({ existe });
      expect(resultado).toBe(existe);
    });
  it("traduce un error 500 al crear", () => {
    let msg = "";
    api
      .crearProducto({})
      .subscribe({ next: () => fail(), error: (e) => (msg = e.message) });
    http
      .expectOne({ method: "POST", url: "/api/productos" })
      .flush(null, { status: 500, statusText: "Internal Server Error" });
    expect(msg).toBe("No se pudo guardar el producto");
  });
});
