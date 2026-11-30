import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { createConnection } from "node:net";

const root = new URL("../", import.meta.url);
const packageJson = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));

assert.equal(packageJson.scripts.dev, "next dev -p 3000");
assert.equal(packageJson.scripts.graph, undefined);
assert.equal(existsSync(new URL("scripts/run-dev.mjs", root)), false);
assert.equal(existsSync(new URL("scripts/rbac-graph-server.ts", root)), false);
assert.equal(existsSync(new URL("public/rbac-3d.html", root)), false);

const port5000 = await new Promise((resolve) => {
  const socket = createConnection({ host: "127.0.0.1", port: 5000 });
  socket.once("connect", () => {
    socket.destroy();
    resolve(true);
  });
  socket.once("error", () => resolve(false));
  socket.setTimeout(1000, () => {
    socket.destroy();
    resolve(false);
  });
});
assert.equal(port5000, false, "port 5000 must remain unused");

console.log("Development command starts one Next.js service on port 3000; port 5000 stays unused.");
