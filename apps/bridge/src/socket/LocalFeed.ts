import { mkdir, rm } from "node:fs/promises";
import { connect, createServer, type Server, type Socket } from "node:net";
import { dirname } from "node:path";
import {
  type KLyricState,
  PROTOCOL_VERSION,
  type ServerMessage,
  type StateClearReason,
} from "@klyric/protocol";
import type { Logger } from "../logging/logger";

/** A client this far behind has stopped reading. */
const MAX_BACKLOG_BYTES = 1024 * 1024;

export interface LocalFeedOptions {
  readonly path: string;
  readonly maxClients: number;
  readonly bridgeVersion: string;
  readonly logger: Logger;
  readonly getCurrentState: () => KLyricState | null;
}

/** Tells a running bridge's socket from a file left by a crash. */
function isAnswering(path: string): Promise<boolean> {
  return new Promise((resolve) => {
    const probe = connect(path);
    probe.once("connect", () => {
      probe.destroy();
      resolve(true);
    });
    probe.once("error", () => resolve(false));
  });
}

/**
 * Sends the bridge's messages as JSON lines over a Unix socket in the user's
 * runtime directory, for widgets whose host has no WebSocket client. The feed
 * is read-only: whatever a client writes is ignored.
 */
export class LocalFeed {
  private readonly clients = new Set<Socket>();
  private server: Server | null = null;

  public constructor(private readonly options: LocalFeedOptions) {}

  /** Never fails the bridge, because WebSocket clients do not need the feed. */
  public async start(): Promise<void> {
    const { logger, path } = this.options;
    try {
      await mkdir(dirname(path), { mode: 0o700, recursive: true });
      if (await isAnswering(path)) {
        logger.warn("feed.already_served");
        return;
      }
      await rm(path, { force: true });
      const server = createServer((socket) => this.open(socket));
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(path, () => {
          server.off("error", reject);
          resolve();
        });
      });
      server.on("error", () => logger.warn("feed.failed"));
      this.server = server;
    } catch {
      logger.warn("feed.unavailable");
    }
  }

  public count(): number {
    return this.clients.size;
  }

  public broadcastState(state: KLyricState): void {
    this.broadcast({ type: "state", payload: state });
  }

  public broadcastCleared(reason: StateClearReason): void {
    this.broadcast({ type: "state-cleared", reason });
  }

  public stop(): void {
    // Closing the server also removes its socket file.
    this.server?.close();
    this.server = null;
    for (const client of this.clients) client.end();
    this.clients.clear();
  }

  private open(socket: Socket): void {
    if (this.clients.size >= this.options.maxClients) {
      socket.destroy();
      return;
    }
    this.clients.add(socket);
    socket.on("close", () => this.clients.delete(socket));
    socket.on("error", () => socket.destroy());
    socket.resume();
    this.send(socket, {
      type: "hello",
      protocolVersion: PROTOCOL_VERSION,
      bridgeVersion: this.options.bridgeVersion,
    });
    const state = this.options.getCurrentState();
    if (state !== null) this.send(socket, { type: "state", payload: state });
  }

  private broadcast(message: ServerMessage): void {
    for (const client of this.clients) this.send(client, message);
  }

  private send(socket: Socket, message: ServerMessage): void {
    if (socket.writableLength > MAX_BACKLOG_BYTES) {
      this.options.logger.warn("feed.client_dropped");
      socket.destroy();
      return;
    }
    socket.write(`${JSON.stringify(message)}\n`);
  }
}
