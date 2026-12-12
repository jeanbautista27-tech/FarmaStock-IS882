const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  os = require("node:os"),
  path = require("node:path");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fs14-"));
const child = require("node:child_process").spawn(
  process.execPath,
  [__dirname + "/server.cjs"],
  {
    env: {
      ...process.env,
      DB: path.join(dir, "test.json"),
      PORT: "3414",
      ADMIN: "super14",
      OPERATOR: "oper14",
    },
  },
);
async function call(url, method = "GET", body, code = 200, key = "super14") {
  const r = await fetch("http://127.0.0.1:3414/api/" + url, {
    method,
    headers: { "X-Key": key },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (code) assert.equal(r.status, code, JSON.stringify(data));
  return code ? data : r.status;
}
async function run() {
  await new Promise((r) => setTimeout(r, 500));
  const [p] = await call("productos?termino=MED-4821");
  const a = { ...p, sku: "MED-9999", barras: "12345678", stockActual: 99 };
  await call("productos", "POST", a, 403, "oper14");
  await call("productos", "POST", a);
  await call("productos", "POST", a, 409);
  await call("productos", "POST", { ...a, sku: "MED-9998" }, 409);
  const get = async () => (await call("productos?termino=MED-9999"))[0];
  assert.equal((await get()).stockActual, 0);
  await call("productos/13", "PUT", { ...a, precioVenta: 1 }, 422);
  await call("productos/13", "PUT", { ...a, precioVenta: 25 });
  assert.equal((await get()).precioVenta, 25);
  console.log("OK permisos, duplicados, saldo derivado y edición");
  const m = {
    producto: 13,
    lote: p.lote,
    tipo: "Entrada",
    cantidad: 1,
    token: "a",
  };
  const send = (body, code = 200) =>
    call("movimientos", "POST", body, code, "oper14");
  await send(m);
  await send(m);
  assert.equal((await get()).stockActual, 1);
  const codes = await Promise.all(
    ["b", "c"].map((token) => send({ ...m, tipo: "Salida", token }, 0)),
  );
  assert.deepEqual(codes.sort(), [200, 409]);
  assert.equal((await get()).stockActual, 0);
  console.log("OK reintento único y dos salidas concurrentes:", codes);
  const inv = { producto: 13, lote: p.lote, tipo: "Ajuste", referencia: 14 };
  await send(inv, 403);
  await call("movimientos", "POST", inv);
  await call("movimientos", "POST", inv, 409);
  assert.equal((await get()).stockActual, 1);
  await call("productos/13", "DELETE", undefined, 422);
  await send({ ...m, token: "d", tipo: "Merma" });
  await call("productos/13", "DELETE");
  assert.equal(await get(), undefined);
  assert.equal(
    (await call("movimientos")).filter((x) => x.producto === 13).length,
    4,
  );
  const { escanear } = require("../shared/reglas");
  assert.deepEqual(escanear(escanear({}, p.barras), p.barras), {
    [p.barras]: 2,
  });
  console.log("OK ajuste, baja, conservación de historial y escaneo acumulado");
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    child.kill();
    child.on("exit", () => fs.rmSync(dir, { recursive: true, force: true }));
  });
