const http = require("node:http"),
  fs = require("node:fs"),
  path = require("node:path");
require("./api/server.cjs");
http
  .createServer((req, res) => {
    if (req.url.startsWith("/api/")) {
      const proxy = http.request(
        {
          hostname: "127.0.0.1",
          port: process.env.PORT || 3000,
          path: req.url,
          method: req.method,
          headers: req.headers,
        },
        (r) => {
          res.writeHead(r.statusCode, r.headers);
          r.pipe(res);
        },
      );
      proxy.on("error", () => {
        res.writeHead(502);
        res.end();
      });
      return req.pipe(proxy);
    }
    const name = req.url.split("?")[0].slice(1);
    const file = /^[\w-]+\.(css|js)$/.test(name) ? name : "index.html";
    res.setHeader(
      "Content-Type",
      file.endsWith(".css")
        ? "text/css"
        : file.endsWith(".js")
          ? "text/javascript"
          : "text/html; charset=utf-8",
    );
    fs.readFile(path.join(__dirname, "demo/browser", file), (e, b) => {
      if (e) res.writeHead(404);
      res.end(b);
    });
  })
  .listen(4500, "127.0.0.1", () =>
    console.log("FarmaStock disponible en http://127.0.0.1:4500"),
  );
