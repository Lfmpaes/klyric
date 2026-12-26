import { afterEach, expect, test } from "bun:test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { connect, type Socket } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROTOCOL_VERSION, validStateFixture } from "@klyric/protocol";
import { PublisherTokenStore } from "../../src/auth/PublisherToken";
import { resolveBridgeConfig } from "../../src/config";
import { type BridgeServer, startBridge } from "../../src/server";

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function runtimeDirectory(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "klyric-feed-"));
  cleanups.push(() => rm(root, { force: true, recursive: true }));
  return root;
}

async function start(root: string) {
  const config = await resolveBridgeConfig({
    environment: {
      XDG_CONFIG_HOME: join(root, "config"),
      XDG_RUNTIME_DIR: root,
    },
  });
  const events: string[] = [];
  const record = (event: string) => events.push(event);
  const tokenStore = new PublisherTokenStore(config.tokenPath);
  let bridge: BridgeServer | undefined;
  for (let attempt = 0; bridge === undefined; attempt += 1) {
    try {
      bridge = await startBridge({
        bridgeVersion: "test",
        config: {
          ...config,
          port: 40_000 + Math.floor(Math.random() * 20_000),
        },
        logger: { error: record, info: record, warn: record },
        tokenStore,
      });
    } catch (error) {
      if (attempt === 4) throw error;
    }
  }
  const running = bridge;
  cleanups.push(() => running.stop());
  return {
    bridge: running,
    events,
    path: config.socketPath as string,
    token: await tokenStore.loadOrCreate(),
    url: `http://${running.host}:${running.port}`,
  };
}

function open(path: string) {
  const socket: Socket = connect(path);
  cleanups.push(() => socket.destroy());
  const lines: Record<string, unknown>[] = [];
  let rest = "";
  socket.on("data", (chunk) => {
    const parts = (rest + chunk.toString()).split("\n");
    rest = parts.pop() ?? "";
    for (const part of parts) lines.push(JSON.parse(part));
  });
  return { lines, socket };
}

async function until(condition: () => boolean): Promise<void> {
  const deadline = Date.now() + 2_000;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error("Timed out.");
    await Bun.sleep(5);
  }
}

test("the local feed sends hello, the cached state, updates, and clears", async () => {
  const { bridge, path, token, url } = await start(await runtimeDirectory());
  expect((await stat(join(path, ".."))).mode & 0o777).toBe(0o700);
  const publish = (sequence: number) =>
    fetch(`${url}/v1/state`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        ...validStateFixture,
        sequence,
        emittedAt: new Date().toISOString(),
        currentLine: { text: `Line\n${sequence}` },
      }),
    });
  await publish(1);
  const { lines, socket } = open(path);
  await until(() => lines.length === 2);
  expect(lines[0]).toEqual({
    type: "hello",
    protocolVersion: PROTOCOL_VERSION,
    bridgeVersion: "test",
  });
  expect(lines[1]).toMatchObject({ payload: { sequence: 1 }, type: "state" });

  // The feed is read-only, whatever a client sends.
  socket.write('{"type":"state"}\nnonsense\n');
  await publish(2);
  await until(() => lines.length === 3);
  expect(lines[2]).toMatchObject({
    payload: { currentLine: { text: "Line\n2" } },
  });
  expect(await (await fetch(`${url}/health`)).json()).toMatchObject({
    clients: 1,
  });

  bridge.stop();
  await until(() => socket.closed);
  expect(lines[3]).toEqual({
    type: "state-cleared",
    reason: "publisher-disconnected",
  });
  expect(await Bun.file(path).exists()).toBe(false);
});

test("the local feed replaces a leftover socket but not a live one", async () => {
  const root = await runtimeDirectory();
  const first = await start(root);
  const second = await start(root);
  expect(second.events).toContain("feed.already_served");
  second.bridge.stop();
  const { lines } = open(first.path);
  await until(() => lines.length === 1);
  first.bridge.stop();

  await Bun.write(first.path, "left over");
  const third = await start(root);
  const next = open(third.path);
  await until(() => next.lines.length === 1);
});

test("the bridge still starts when the local feed cannot", async () => {
  const root = await runtimeDirectory();
  await Bun.write(join(root, "klyric"), "not a directory");
  const { events, url } = await start(root);
  expect(events).toContain("feed.unavailable");
  expect((await fetch(`${url}/health`)).ok).toBe(true);
});

test("the local feed limits its clients", async () => {
  const { path } = await start(await runtimeDirectory());
  const clients = Array.from({ length: 8 }, () => open(path));
  await until(() => clients.every((client) => client.lines.length === 1));
  const extra = open(path);
  await until(() => extra.socket.closed);
  expect(extra.lines).toEqual([]);
});
