[![Validar FarmaStock](https://github.com/jeanbautista27-tech/FarmaStock-IS882/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/jeanbautista27-tech/FarmaStock-IS882/actions/workflows/ci-cd.yml)

# FarmaStock | IS-882 · Laboratorio 14

## Demostración rápida en Windows

1. Instala Node.js 22.14 o superior de la rama 22. Extrae todo el ZIP.
2. En FarmaStock abre Iniciar.bat o ejecuta `node inicio.cjs` en una terminal. Mantén la ventana abierta.
3. Visita http://127.0.0.1:4500 e ingresa **super14**. Para detener usa Ctrl+C. La API ocupa el puerto 3000. No inicies a la vez las otras modalidades.
4. Prueba «para», Analgésicos y Solo stock crítico. Debe quedar MED-4821. Limpia los filtros antes de crear un artículo.
5. Prueba MED-9000, barras 12345678, nombre Gasas pequeñas, Curaciones, costo 2, venta 4, mínimo 5, lote G-01 y el proveedor disponible. Guarda. Registra una entrada de 6 y una salida de 1. El saldo 5 activa la alerta. En Kardex aprueba el inverso de esa salida y revisa el saldo 6. La baja exige saldo 0.

La demostración utiliza la compilación incluida en demo/browser. El catálogo se guarda en api/db.json. Para repetir desde cero, detén la API y mueve ese archivo a una carpeta de respaldo. El siguiente arranque crea los datos de ejemplo.

## Desarrollo desde el código

En la raíz ejecuta `npm ci`. En terminales separadas usa `npm run api` y `npm start`. Abre http://localhost:4200. Para compilar usa `npm run build`. Si cambias el frontend, reemplaza demo/browser por dist/farmastock/browser para actualizar la demostración.
Con Chrome instalado ejecuta `npm test -- --watch=false --browsers=ChromeHeadless`. Para la prueba aislada de integración ejecuta `node api/test.cjs` (puerto 3414, datos temporales).
Con Docker Desktop y Compose usa `docker compose up --build` desde la raíz, luego http://localhost:4500. Detén con `docker compose down`. El contenedor api monta la carpeta para conservar las escrituras atómicas. El flujo de GitHub está en .github/workflows/ci-cd.yml.

## Operador móvil

Inicia solo una modalidad de API. Desde movil ejecuta `npm ci`. Para emulador Android se usa http://10.0.2.2:3000/api. En teléfono usa la misma red privada del PC, consulta la IPv4 con ipconfig y crea movil/.env con una línea como EXPO_PUBLIC_API=http://192.168.1.20:3000/api sustituyendo la IP. Permite acceso local al puerto 3000. Ejecuta `npx expo start -c` y abre en Expo Go compatible con SDK 54 o emulador compatible. El operador usa oper14. La exportación reproducible es `npx expo export --platform android`.
Espera «Sincronizado» antes de desconectar. Usa un código Code 128 con el valor 77500001 para MED-4821. Abre el lector dos veces y verifica dos lecturas en una fila. Conteo guarda la cantidad observada sin alterar existencias. Entrada, Salida y Merma usan el campo de unidades. Desconecta el teléfono, registra una entrada y una salida y vuelve a conectar. La cola intenta sincronizar cada 15 segundos con la aplicación abierta. Revisa el Kardex web. Si el servidor rechaza una operación revisa físicamente el saldo antes de volver a registrarla.

## Alcance

Laboratorio local con datos sintéticos. Un lote vigente por producto. Cambia de lote al agotar el anterior. Los ajustes inversos requieren el mismo lote y saldo suficiente. Un único proceso escribe el JSON. Los montos se expresan en soles. La valorización usa precios actuales. Las claves de demostración se pueden cambiar mediante ADMIN y OPERATOR en la API y EXPO_PUBLIC_OPERATOR en móvil. Usa valores distintos. No publiques esta configuración de laboratorio en Internet.

## Objetivos y arquitectura
Gestionar productos, existencias, movimientos y trazabilidad del inventario farmacéutico para el Laboratorio 14 de IS-882 (UNSCH).
Angular 19 y Material consumen la API REST Node.js; Expo SDK 54 y React Native permiten operar desde el móvil. La API persiste en JSON y comparte reglas con los clientes. Nginx sirve el frontend y redirige /api/ al backend.

## Estructura
- src/: frontend Angular y pruebas Jasmine.
- api/: servidor, inventario persistido y pruebas de integración aisladas.
- shared/: reglas de negocio compartidas.
- movil/: aplicación Expo y su lockfile independiente.
- demo/browser/: distribución incluida para Iniciar.bat; conservarla.
- .github/workflows/: automatización de integración continua.

## Reproducción y requisitos
Clona este repositorio privado con una cuenta autorizada y entra en la carpeta clonada. Instala Node.js 22.14 o posterior de la rama 22 para trabajar también con Expo, npm y Chrome. El pipeline web utiliza Node.js 20. Ejecuta npm ci en la raíz y sigue la modalidad de desarrollo o Docker descrita arriba. El móvil requiere ejecutar npm ci dentro de movil. No ejecutes simultáneamente modalidades que ocupen el puerto 3000.
Docker Desktop debe estar iniciado en modo contenedores Linux. Docker Compose expone web en http://localhost:4500 y API en http://localhost:3000/api. El desarrollo Angular usa 4200. No elimines api/db.json: contiene el inventario registrado.

## CI/CD
Cada push y pull_request hacia main ejecuta tres jobs encadenados: test (npm ci, Jasmine con ChromeHeadless e integración), build (compilación production) y docker (Buildx, imagen etiquetada con el SHA del commit, sin publicación). Un fallo bloquea las etapas dependientes. Consulta Actions para comprobar resultados reales.

## Seguridad y dependencias
Las claves super14 y oper14 son exclusivamente datos de demostración. No incluir credenciales reales en Git. La auditoría local de dependencias web reportó 61 vulnerabilidades (2 bajas, 39 moderadas, 17 altas, 3 críticas); requieren revisión separada sin aplicar actualizaciones incompatibles automáticamente.


Clonación: `git clone https://github.com/jeanbautista27-tech/FarmaStock-IS882.git` y `cd FarmaStock-IS882`.
