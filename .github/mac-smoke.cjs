const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const http = require("node:http");

async function main() {
  const [binary, version] = process.argv.slice(2);
  assert.ok(binary && /^\d+\.\d+\.\d+$/.test(version), "Usage : mac-smoke.cjs <exécutable> <version>");
  let resolveReady;
  const ready = new Promise(resolve => { resolveReady = resolve; });
  const server = http.createServer((request, response) => {
    if (request.url === "/ready") {
      response.writeHead(204).end();
      resolveReady();
      return;
    }
    if (request.url !== "/monde/") {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(`<!doctype html><title>Kafmonde · contrôle Mac</title>
      <script>
        (async () => {
          const api = window.kafmondeApp;
          if (api?.version !== ${JSON.stringify(version)}) return;
          const state = await api.state();
          if (state?.wakeCount === 0 && state.displayHz > 0 && state.scaleFactor > 0)
            await fetch("/ready");
        })();
      </script>`);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const child = spawn(binary, [`--adresse=http://127.0.0.1:${server.address().port}/monde/`], { stdio: "inherit" });
  let timer;
  try {
    await Promise.race([
      ready,
      new Promise((_, reject) => {
        child.once("error", reject);
        child.once("exit", (code, signal) => reject(new Error(`Le lanceur s'est arrêté avant la réponse du jeu (${code ?? signal})`)));
        timer = setTimeout(() => reject(new Error("Le pont Electron n’a pas répondu dans les 35 secondes")), 35_000);
      }),
    ]);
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
