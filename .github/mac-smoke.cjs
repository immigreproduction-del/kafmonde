const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const http = require("node:http");

async function main() {
  const [binary, version] = process.argv.slice(2);
  assert.ok(binary && /^\d+\.\d+\.\d+$/.test(version), "Usage : mac-smoke.cjs <exécutable> <version>");
  let resolveReady;
  const ready = new Promise(resolve => { resolveReady = resolve; });
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    console.log("Contrôle local", request.method, url.pathname, url.searchParams.get("state") ?? "");
    if (url.pathname === "/ready") {
      response.writeHead(204).end();
      resolveReady(JSON.parse(url.searchParams.get("state") ?? "null"));
      return;
    }
    if (url.pathname === "/api/community") {
      response.writeHead(200, { "Content-Type": "application/json" }).end('{"authenticated":true}');
      return;
    }
    if (url.pathname !== "/monde/") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(`<!doctype html><title>Kafmonde · contrôle Mac</title>
      <script>
        (async () => {
          const api = window.kafmondeApp;
          const result = { version: api?.version ?? null };
          try {
            result.window = await api?.state();
            if (api?.mini) {
              result.memory = await api.memory();
              result.compact = await api.mini(true);
              result.restored = await api.mini(false);
            }
          }
          catch (error) { result.error = error.message; }
          await fetch("/ready?state=" + encodeURIComponent(JSON.stringify(result)));
        })();
      </script>`);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const child = spawn(binary, [
    "--enable-logging=stderr",
    `--adresse=http://127.0.0.1:${server.address().port}/monde/`,
  ], { stdio: "inherit" });
  let timer;
  try {
    const result = await Promise.race([
      ready,
      new Promise((_, reject) => {
        child.once("error", reject);
        child.once("exit", (code, signal) => reject(new Error(`Le lanceur s'est arrêté avant la réponse du jeu (${code ?? signal})`)));
        timer = setTimeout(() => reject(new Error("Le pont Electron n’a pas répondu dans les 55 secondes")), 55_000);
      }),
    ]);
    assert.equal(result?.version, version, "Version annoncée par le pont Electron");
    assert.ok(result.window?.displayHz > 0 && result.window.scaleFactor > 0 &&
      Number.isInteger(result.window.wakeCount), result.error || "État de la fenêtre Electron");
    if (Number(version.split(".")[0]) >= 2) {
      assert.equal(result.compact?.mini, true, result.error);
      assert.equal(result.restored?.mini, false);
      assert.ok(result.memory > 0);
    }
    console.log(`Kafmonde ${version} a démarré depuis le DMG et renvoyé l’état de sa fenêtre.`);
  } finally {
    clearTimeout(timer);
    child.kill();
    server.closeAllConnections();
    server.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
