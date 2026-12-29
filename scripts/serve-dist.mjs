import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname.replace(
    /^\/rolly-demo\//,
    "/",
  );
  const file = path === "/" ? "/index.html" : path;
  if (!/^\/(index\.html|assets\/[\w.-]+)$/.test(file)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const buf = await readFile("dist" + file);
    res.setHeader(
      "Content-Type",
      file.endsWith(".js")
        ? "text/javascript"
        : file.endsWith(".css")
          ? "text/css"
          : "text/html",
    );
    res.end(buf);
  } catch {
    res.writeHead(404).end();
  }
}).listen(4173, "127.0.0.1");
