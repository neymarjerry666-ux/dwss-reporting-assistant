import http from "node:http";
import { readFile, realpath, writeFile, mkdir, unlink } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
if (Number(process.versions.node.split(".")[0]) < 20)
  throw new Error("Node.js 20+ is required.");
const base = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = await realpath(path.join(base, "dist"));
const runtime = path.join(base, ".runtime");
await mkdir(runtime, { recursive: true });
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i < 0 ? fallback : args[i + 1];
};
const requested = Number(option("--port", "8080"));
if (!Number.isInteger(requested) || requested < 1024 || requested > 65525)
  throw new Error("Port must be 1024..65525");
const instance = option("--instance", randomUUID());
const stateFile = path.join(runtime, "server.json");
const mime = {
  ".csv": "text/csv; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};
const server = http.createServer(async (req, res) => {
  const send = (status, body, type = "text/plain; charset=utf-8") => {
    res.writeHead(status, {
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    });
    res.end(req.method === "HEAD" ? undefined : body);
  };
  if (!["GET", "HEAD"].includes(req.method)) {
    res.setHeader("Allow", "GET, HEAD");
    return send(405, "Method not allowed");
  }
  // No CORS; reject requests addressed to other hosts, including rebinding domains.
  if (req.headers.host !== `127.0.0.1:${server.address().port}`)
    return send(403, "Use the printed 127.0.0.1 address");
  let name;
  try {
    name = decodeURIComponent(req.url.split("?")[0]);
  } catch {
    return send(400, "Invalid URL");
  }
  if (name === "/health")
    return send(
      200,
      JSON.stringify({
        app: "dwss-reporting-workspace",
        instance,
        pid: process.pid,
        listening: server.address(),
      }),
      "application/json",
    );
  if (
    name.includes("\\") ||
    name.includes("\0") ||
    name.split("/").some((x) => x === ".." || x.startsWith("."))
  )
    return send(403, "Forbidden");
  try {
    const target = await realpath(
      path.resolve(root, "." + (name === "/" ? "/index.html" : name)),
    );
    if (!target.startsWith(root + path.sep)) return send(403, "Forbidden");
    const body = await readFile(target);
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    );
    send(200, body, mime[path.extname(target)] || "application/octet-stream");
  } catch (err) {
    send(
      err.code === "ENOENT" || err.code === "EISDIR" ? 404 : 500,
      "File unavailable",
    );
  }
});
let port = requested;
for (;;) {
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "127.0.0.1", () => {
        server.removeListener("error", reject);
        resolve();
      });
    });
    break;
  } catch (err) {
    if (err.code === "EADDRINUSE" && port < requested + 10) {
      port++;
      continue;
    }
    throw err;
  }
}
const state = {
  app: "dwss-reporting-workspace",
  pid: process.pid,
  instance,
  url: `http://127.0.0.1:${port}/`,
  node: process.execPath,
  script: fileURLToPath(import.meta.url),
  started_at: new Date().toISOString(),
};
await writeFile(stateFile, JSON.stringify(state, null, 2));
console.log(`Local: ${state.url}\nPID: ${process.pid}\nStop: Ctrl+C.`);
async function shutdown() {
  server.close();
  try {
    const current = JSON.parse(await readFile(stateFile, "utf8"));
    if (current.instance === instance) await unlink(stateFile);
  } catch {}
  process.exit(0);
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
