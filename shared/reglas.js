function validar(tipo, n, stock, lote) {
  if (!["Entrada", "Salida", "Merma", "Conteo"].includes(tipo))
    return "Tipo desconocido";
  if (!Number.isSafeInteger(n) || n < (tipo === "Conteo" ? 0 : 1))
    return "Revise la cantidad entera";
  if (!/^[A-Z0-9-]{2,24}$/.test(lote)) return "Lote inválido";
  if (["Salida", "Merma"].includes(tipo) && n > stock)
    return "Stock insuficiente. Revise el inventario físico.";
  return "";
}
function escanear(lista, codigo) {
  return { ...lista, [codigo]: (lista[codigo] || 0) + 1 };
}
module.exports = { validar, escanear };
