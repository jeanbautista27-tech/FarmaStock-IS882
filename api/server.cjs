const fs = require("node:fs"),
  http = require("node:http"),
  { validar } = require("../shared/reglas");
const file = process.env.DB || __dirname + "/db.json";
const keys = new Map([
  [process.env.ADMIN || "super14", "Supervisor"],
  [process.env.OPERATOR || "oper14", "Operador"],
]);
const names = [
  "Paracetamol 500 mg",
  "Alcohol 70 %",
  "Gasas estériles",
  "Ibuprofeno 400 mg",
  "Jabón líquido",
  "Venda elástica",
  "Naproxeno 550 mg",
  "Gel antibacterial",
  "Algodón hidrófilo",
  "Paracetamol en gotas",
  "Solución salina",
  "Cinta médica",
];
const seed = {
  proveedores: ["Distribuidora Andina"],
  productos: names.map((nombre, i) => ({
    id: i + 1,
    nombre,
    sku: "MED-" + (4821 + i),
    barras: String(77500001 + i),
    categoria: ["Analgésicos", "Higiene", "Curaciones"][i % 3],
    lote: "L-" + (100 + i),
    proveedor: "Distribuidora Andina",
    costoCompra: 4.5 + i,
    precioVenta: 8 + i,
    stockMinimo: 20,
    esPerecedero: i % 3 !== 2,
    fechaVencimiento: i % 3 !== 2 ? "2027-08-15" : "",
    activo: true,
  })),
  movimientos: names.map((_, i) => ({
    id: i + 1,
    producto: i + 1,
    tipo: "Entrada",
    delta: [12, 35, 22, 20, 45, 6, 38, 51, 13, 25, 27, 33][i],
    lote: "L-" + (100 + i),
    autor: "Inicial",
    fecha: new Date().toISOString(),
  })),
};
let db = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : seed;
function save(d) {
  fs.writeFileSync(file + ".tmp", JSON.stringify(d, null, 2));
  fs.renameSync(file + ".tmp", file);
  db = d;
}
if (db === seed) save(seed);
function check(ok, message, status = 422) {
  if (!ok) throw { message, status };
}
function route(req, body) {
  const role = keys.get(req.headers["x-key"]);
  check(role, "Clave incorrecta", 401);
  const admin = role === "Supervisor",
    method = req.method,
    u = new URL(req.url, "http://localhost"),
    q = u.searchParams;
  const [, prefix, path, id] = u.pathname.split("/");
  check(prefix === "api", "Ruta desconocida", 404);
  const d = structuredClone(db),
    ps = d.productos,
    ms = d.movimientos;
  const stock = (p) =>
    ms.reduce((s, m) => s + (m.producto === p.id ? m.delta : 0), 0);
  if (method === "GET") {
    if (path === "sesion") return { role };
    if (path === "sku")
      return { existe: ps.some((p) => p.sku === q.get("sku")) };
    if (path === "productos")
      return ps
        .filter((p) => p.activo)
        .map((p) => ({ ...p, stockActual: stock(p) }))
        .filter(
          (p) =>
            [p.sku, p.nombre, p.barras]
              .join(" ")
              .toLowerCase()
              .includes((q.get("termino") || "").toLowerCase()) &&
            (!q.get("categoria") || p.categoria === q.get("categoria")) &&
            (q.get("soloCriticos") !== "true" ||
              p.stockActual <= p.stockMinimo),
        );
    check(admin, "Solo supervisor", 403);
    if (path === "proveedores") return d.proveedores;
    if (path === "movimientos")
      return ms
        .reverse()
        .map((m) => ({ ...m, sku: ps.find((p) => p.id === m.producto).sku }));
    check(false, "Ruta desconocida", 404);
  }
  if (path === "movimientos" && method === "POST") {
    let { producto, tipo, cantidad, lote, referencia, token } = body;
    if (token && ms.some((m) => m.token === token)) return { ok: true };
    const p = ps.find((p) => p.id === producto && p.activo);
    check(p, "Producto inactivo", 409);
    check(lote === p.lote, "El lote ha cambiado", 409);
    let delta;
    if (tipo === "Ajuste") {
      check(admin, "Solo supervisor", 403);
      const orig = ms.find(
        (m) => m.id === referencia && m.producto === producto,
      );
      check(
        orig &&
          orig.delta &&
          orig.tipo !== "Ajuste" &&
          !ms.some((m) => m.referencia === referencia),
        "Ajuste inválido o ya realizado",
        409,
      );
      delta = -orig.delta;
    } else {
      referencia = undefined;
      const error = validar(tipo, cantidad, stock(p), lote);
      check(!error, error, 409);
      delta = tipo === "Conteo" ? 0 : tipo === "Entrada" ? cantidad : -cantidad;
    }
    check(
      Number.isSafeInteger(stock(p) + delta) && stock(p) + delta >= 0,
      "Saldo inválido",
      409,
    );
    ms.push({
      id: ms.length + 1,
      fecha: new Date().toISOString(),
      producto,
      tipo,
      lote,
      delta,
      cantidad,
      referencia,
      autor: role,
      token,
    });
  } else {
    check(admin, "Solo supervisor", 403);
    if (path === "proveedores" && method === "POST") {
      const n = body.nombre?.trim();
      check(
        n && n.length >= 3 && !d.proveedores.includes(n),
        "Proveedor inválido o repetido",
      );
      d.proveedores.push(n);
    } else {
      check(
        path === "productos" && ["POST", "PUT", "DELETE"].includes(method),
        "Ruta inválida",
        404,
      );
      const old = ps.find((p) => p.id === Number(id) && p.activo);
      check(method === "POST" ? !id : old, "Producto no encontrado", 404);
      if (method === "DELETE") {
        check(!stock(old), "Retire las existencias antes de dar de baja");
        old.activo = false;
      } else {
        const {
          sku,
          barras,
          nombre,
          categoria,
          lote,
          costoCompra,
          precioVenta,
          stockMinimo,
          esPerecedero,
          fechaVencimiento,
          proveedor,
        } = body;
        check(
          /^MED-\d{4}$/.test(sku) &&
            /^\d{8,14}$/.test(barras) &&
            (!old || old.sku === sku),
          "Identificación inválida",
        );
        check(
          !ps.some((p) => p !== old && (p.sku === sku || p.barras === barras)),
          "SKU o barras duplicados",
          409,
        );
        check(
          nombre?.trim().length >= 4 &&
            nombre.length <= 80 &&
            ["Analgésicos", "Higiene", "Curaciones"].includes(categoria) &&
            d.proveedores.includes(proveedor),
          "Revise nombre, categoría y proveedor",
        );
        check(
          /^[A-Z0-9-]{2,24}$/.test(lote) &&
            (!old || !stock(old) || old.lote === lote),
          "Lote inválido o con saldo",
        );
        check(
          Number.isFinite(costoCompra) &&
            Number.isFinite(precioVenta) &&
            precioVenta > costoCompra &&
            costoCompra > 0 &&
            Number.isSafeInteger(stockMinimo) &&
            stockMinimo > 0,
          "Revise precios y mínimo",
        );
        check(
          typeof esPerecedero === "boolean" &&
            (!esPerecedero ||
              (/^\d{4}-\d{2}-\d{2}$/.test(fechaVencimiento) &&
                Number.isFinite(Date.parse(fechaVencimiento)) &&
                new Date(fechaVencimiento)
                  .toISOString()
                  .startsWith(fechaVencimiento))),
          "Fecha inválida",
        );
        const p = {
          id: old?.id || ps.length + 1,
          sku,
          barras,
          nombre: nombre.trim(),
          categoria,
          lote,
          costoCompra,
          precioVenta,
          stockMinimo,
          esPerecedero,
          fechaVencimiento: esPerecedero ? fechaVencimiento : "",
          proveedor,
          activo: true,
        };
        if (old) Object.assign(old, p);
        else ps.push(p);
      }
    }
  }
  save(d);
  return { ok: true };
}
http
  .createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    try {
      let raw = "";
      for await (const chunk of req) {
        raw += chunk;
        check(raw.length < 20000, "Datos demasiado largos");
      }
      // La lectura del saldo y la escritura se ejecutan sin esperas intermedias.
      res.end(JSON.stringify(route(req, JSON.parse(raw || "{}"))));
    } catch (e) {
      res.statusCode = e.status || 400;
      res.end(
        JSON.stringify({
          message: e.status ? e.message : "No se pudo procesar la operación",
        }),
      );
    }
  })
  .listen(process.env.PORT || 3000);
