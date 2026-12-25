import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("worker:dev rebuilds edited UI, reloads clients and keeps development assets separate from ordinary builds", { timeout: 120_000 }, async () => {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const directory = await mkdtemp(join(tmpdir(), "compass-worker-watch-"));
  let child: ReturnType<typeof spawn> | undefined;
  let socket: WebSocket | undefined;
  let output = "";
  try {
    for (const folder of ["scripts", "server/src/web", "packages", "roles", "skills", "knowledge", "policies"]) await mkdir(join(directory, folder), { recursive: true });
    await symlink(join(root, "node_modules"), join(directory, "node_modules"), "dir");
    await writeFile(join(directory, "package.json"), await readFile(join(root, "package.json")));
    await writeFile(join(directory, "wrangler.jsonc"), await readFile(join(root, "wrangler.jsonc")));
    await writeFile(join(directory, "scripts/prepare-worker.mjs"), await readFile(join(root, "scripts/prepare-worker.mjs")));
    await writeFile(join(directory, "server/src/web/vite.config.ts"), await readFile(join(root, "server/src/web/vite.config.ts")));
    await writeFile(join(directory, "server/package.json"), JSON.stringify({ name: "@compass/server", type: "module", scripts: { build: "vite build --config src/web/vite.config.ts" } }));
    await writeFile(join(directory, "server/src/web/index.html"), '<html><body><div id="root"></div><script type="module" src="/main.tsx"></script></body></html>');
    const page = (version: string) => `document.querySelector('#root').textContent = '${version}';`;
    await writeFile(join(directory, "server/src/web/main.tsx"), page("before-edit"));
    await writeFile(join(directory, "server/src/worker.ts"), `export const createWorker = () => ({ fetch(request, env) {
      const url = new URL(request.url);
      return env.ASSETS.fetch(new Request(new URL(url.pathname === '/login' ? '/index.html' : url.pathname, url), request));
    } });`);
    const server = createServer();
    await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const port = address.port;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    const origin = `http://127.0.0.1:${port}`;
    const environment = { ...process.env, CI: "true", WRANGLER_SEND_METRICS: "false" };
    child = spawn("npm", ["run", "worker:dev", "--", "--port", String(port), "--ip", "127.0.0.1", "--inspector-port", "0"], { cwd: directory, env: environment, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    child.stdout?.on("data", (chunk) => { output += chunk; });
    child.stderr?.on("data", (chunk) => { output += chunk; });
    const waitFor = async <T>(check: () => Promise<T | null>): Promise<T> => {
      const deadline = Date.now() + 45_000;
      while (Date.now() < deadline) {
        assert.equal(child?.exitCode, null, output);
        const result = await check().catch(() => null);
        if (result !== null) return result;
        await delay(100);
      }
      throw new Error(`Worker did not update:\n${output}`);
    };
    const html = await waitFor(async () => {
      const response = await fetch(`${origin}/login`);
      return response.ok ? response.text() : null;
    });
    assert.match(html, /WebSocket|live.?reload|reload/i, "Wrangler must inject the live reload client");
    assert.match(html, /location\.reload/);
    const assetOf = (value: string) => value.match(/src="([^"]+\.js)"/)?.[1];
    const before = assetOf(html);
    assert.ok(before, html);
    assert.match(await (await fetch(`${origin}${before}`)).text(), /before-edit/);
    socket = new WebSocket(`${origin.replace("http:", "ws:")}/cdn-cgi/live-reload`, "WRANGLER_PROXYWORKER_LIVE_RELOAD_PROTOCOL");
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Live reload WebSocket did not connect")), 5000);
      socket!.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
      socket!.addEventListener("error", () => { clearTimeout(timer); reject(new Error("Live reload WebSocket failed")); }, { once: true });
    });
    let reloadReceived = false;
    socket.addEventListener("message", () => { reloadReceived = true; });

    await writeFile(join(directory, "server/src/web/main.tsx"), page("after-edit"));
    const after = await waitFor(async () => {
      const response = await fetch(`${origin}/login`);
      if (!response.ok) return null;
      const asset = assetOf(await response.text());
      if (!asset || asset === before) return null;
      const script = await fetch(`${origin}${asset}`);
      return script.ok && (await script.text()).includes("after-edit") ? asset : null;
    });
    assert.notEqual(after, before);
    await waitFor(async () => reloadReceived ? true : null);
    assert.equal((await fetch(`${origin}${before}`)).status, 200, "Already-loaded HTML must retain its old hashed asset");

    // Agent validation commonly runs an ordinary build while worker:dev stays up.
    execFileSync("npm", ["run", "build"], { cwd: directory, env: environment, stdio: "pipe" });
    assert.equal((await fetch(`${origin}${after}`)).status, 200);
    assert.match(await readFile(join(directory, "server/public/index.html"), "utf8"), /assets\//);
    assert.match(await readFile(join(directory, "server/.generated/dev-public/index.html"), "utf8"), /assets\//);
    const completedBuilds = (output.match(/Prepared \d+ deployed Agent documents/g) ?? []).length;
    await delay(1500);
    assert.equal((output.match(/Prepared \d+ deployed Agent documents/g) ?? []).length, completedBuilds, "Generated assets must not trigger a build loop");
  } finally {
    socket?.close();
    if (child?.pid) {
      try { process.kill(-child.pid, "SIGTERM"); } catch { /* The dev process may already have exited. */ }
      await new Promise<void>((resolve) => {
        if (child?.exitCode !== null || child?.signalCode !== null) return resolve();
        child.once("exit", () => resolve());
      });
    }
    await rm(directory, { recursive: true, force: true });
  }
});
