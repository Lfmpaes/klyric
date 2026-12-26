import { access, chmod, cp, mkdir, rename, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { copyFile, run } from "./release-utils";
import {
  assertSupportedEnvironment,
  hasCommand,
  isOmarchySession,
} from "./verify-environment";

const PLASMOID_ID = "dev.luizpaes.klyric";
const RELEASE_VERSION = (
  await Bun.file(join(import.meta.dir, "../package.json")).json()
).version as string;

export interface LocalPaths {
  readonly binHome: string;
  readonly bridge: string;
  /** Current Cider first, then the profile Cider 3 used. */
  readonly ciderPlugins: readonly [string, ...string[]];
  readonly cli: string;
  readonly configHome: string;
  readonly dataHome: string;
  readonly managedRoot: string;
  readonly omarchyPlugin: string;
  readonly plasmoid: string;
  readonly service: string;
}

export function localPaths(environment = process.env): LocalPaths {
  const home = environment.HOME ?? homedir();
  const configHome = environment.XDG_CONFIG_HOME ?? join(home, ".config");
  const dataHome = environment.XDG_DATA_HOME ?? join(home, ".local", "share");
  const binHome = environment.XDG_BIN_HOME ?? join(home, ".local", "bin");
  const customCiderHome = environment.KLYRIC_CIDER_PLUGIN_HOME;
  const ciderPlugins: [string, ...string[]] =
    customCiderHome === undefined
      ? [
          join(configHome, "cider", "plugins", PLASMOID_ID),
          join(configHome, "sh.cider.genten", "plugins", PLASMOID_ID),
        ]
      : [join(customCiderHome, PLASMOID_ID)];
  const managedRoot = join(dataHome, "klyric", "installer");
  return {
    binHome,
    bridge: join(binHome, "klyric-bridge"),
    ciderPlugins,
    cli: join(binHome, "klyric"),
    configHome,
    dataHome,
    managedRoot,
    // Omarchy reads this path whatever XDG_CONFIG_HOME says.
    omarchyPlugin: join(home, ".config", "omarchy", "plugins", PLASMOID_ID),
    plasmoid: join(dataHome, "plasma", "plasmoids", PLASMOID_ID),
    service: join(configHome, "systemd", "user", "klyric-bridge.service"),
  };
}

export interface InstallOptions {
  readonly dryRun: boolean;
  readonly source: string;
}

export function parseInstallOptions(
  arguments_: readonly string[],
  defaultSource: string,
): InstallOptions {
  let source = defaultSource;
  let dryRun = false;
  for (let index = 0; index < arguments_.length; index += 1) {
    const argument = arguments_[index];
    if (argument === "--source") {
      source = arguments_[++index] ?? "";
    } else if (argument === "--dry-run") {
      dryRun = true;
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  return { dryRun, source: resolve(source) };
}

export async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function backup(path: string, destination: string): Promise<void> {
  if (await exists(path)) await cp(path, destination, { recursive: true });
}

async function replaceExecutable(
  source: string,
  destination: string,
): Promise<void> {
  const temporary = `${destination}.new-${process.pid}`;
  try {
    await copyFile(source, temporary);
    await chmod(temporary, 0o755);
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
}

async function replaceWithArchive(
  archive: string,
  destination: string,
): Promise<void> {
  await rm(destination, { force: true, recursive: true });
  await mkdir(destination, { recursive: true });
  await run(["unzip", "-q", "-o", archive, "-d", destination]);
}

/** A shell that is not running reads the plugin when it starts. */
async function reloadOmarchyPlugins(): Promise<void> {
  if (hasCommand("omarchy-shell"))
    await run(["omarchy-shell", "-q", "shell", "reloadPlugins"]);
}

/** An older installed CLI can install a newer release, so ask the target. */
export async function releaseVersion(source: string): Promise<string> {
  const manifest = Bun.file(join(source, "package.json"));
  const version: unknown = (await manifest.exists())
    ? (await manifest.json())?.version
    : undefined;
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+[\w.-]*$/u.test(version))
    throw new Error("Release artifact is missing: package.json");
  return version;
}

export async function installLocal(options: InstallOptions): Promise<void> {
  const paths = localPaths();
  const version = await releaseVersion(options.source);
  const required = [
    "klyric-bridge",
    "klyric-bridge.service",
    "install.sh",
    "package.json",
    "scripts/klyric.ts",
    "scripts/local-installation.ts",
    "scripts/release-download.ts",
    "scripts/release-utils.ts",
    "scripts/verify-environment.ts",
    `klyric-cider-plugin-${version}.zip`,
    `klyric-omarchy-${version}.zip`,
    `klyric-plasmoid-${version}.plasmoid`,
  ];
  for (const filename of required) {
    if (!(await exists(join(options.source, filename)))) {
      throw new Error(`Release artifact is missing: ${filename}`);
    }
  }
  if (options.dryRun) {
    console.info(`Validated release artifacts in ${options.source}.`);
    return;
  }
  assertSupportedEnvironment();

  const backupRoot = join(
    paths.dataHome,
    "klyric",
    "backups",
    new Date().toISOString().replaceAll(":", "-"),
  );
  await mkdir(backupRoot, { recursive: true });
  await Promise.all([
    backup(paths.bridge, join(backupRoot, "klyric-bridge")),
    backup(paths.service, join(backupRoot, "klyric-bridge.service")),
    ...paths.ciderPlugins.map((path, index) =>
      backup(
        path,
        join(backupRoot, index === 0 ? "cider-plugin" : "cider-3-plugin"),
      ),
    ),
    backup(paths.omarchyPlugin, join(backupRoot, "omarchy-plugin")),
    backup(paths.plasmoid, join(backupRoot, "plasmoid")),
  ]);

  await replaceExecutable(join(options.source, "klyric-bridge"), paths.bridge);
  await rm(paths.managedRoot, { force: true, recursive: true });
  await mkdir(paths.managedRoot, { recursive: true });
  await cp(
    join(options.source, "scripts"),
    join(paths.managedRoot, "scripts"),
    {
      recursive: true,
    },
  );
  await copyFile(
    join(options.source, "package.json"),
    join(paths.managedRoot, "package.json"),
  );
  await copyFile(
    join(options.source, "install.sh"),
    join(paths.managedRoot, "install.sh"),
  );
  await Bun.write(
    paths.cli,
    `#!/bin/sh\nexec bun "${join(paths.managedRoot, "scripts", "klyric.ts")}" "$@"\n`,
  );
  await chmod(paths.cli, 0o755);
  const unit = (
    await Bun.file(join(options.source, "klyric-bridge.service")).text()
  ).replace("%h/.local/bin/klyric-bridge", paths.bridge);
  await mkdir(join(paths.configHome, "systemd", "user"), { recursive: true });
  await Bun.write(paths.service, unit);
  for (const [index, ciderPlugin] of paths.ciderPlugins.entries()) {
    // Only refresh an older Cider profile that already has the plugin.
    if (index > 0 && !(await exists(ciderPlugin))) continue;
    await replaceWithArchive(
      join(options.source, `klyric-cider-plugin-${version}.zip`),
      ciderPlugin,
    );
  }
  // The current desktop gets its widget. The other one, on a computer with
  // both, is only refreshed so that it keeps matching the bridge.
  const omarchy = isOmarchySession();
  // kpackagetool6 refuses to upgrade a widget that is not installed yet.
  const widgetInstalled = await exists(join(paths.plasmoid, "metadata.json"));
  if (!omarchy || (widgetInstalled && hasCommand("kpackagetool6"))) {
    if (!widgetInstalled)
      await rm(paths.plasmoid, { force: true, recursive: true });
    await run([
      "kpackagetool6",
      "--type",
      "Plasma/Applet",
      widgetInstalled ? "--upgrade" : "--install",
      join(options.source, `klyric-plasmoid-${version}.plasmoid`),
    ]);
  }
  const omarchyPluginInstalled = await exists(paths.omarchyPlugin);
  if (omarchy || omarchyPluginInstalled) {
    await replaceWithArchive(
      join(options.source, `klyric-omarchy-${version}.zip`),
      paths.omarchyPlugin,
    );
    await reloadOmarchyPlugins();
  }
  // The sandboxed unit cannot start until its writable config folder exists,
  // and creating the token creates that folder.
  const tokenCreation = Bun.spawn([paths.bridge, "token", "show"], {
    env: process.env,
    stderr: "inherit",
    stdout: "ignore",
  });
  if ((await tokenCreation.exited) !== 0) {
    throw new Error("Could not generate or confirm the publisher token.");
  }
  await run(["systemctl", "--user", "daemon-reload"]);
  await run(["systemctl", "--user", "enable", "klyric-bridge.service"]);
  await run(["systemctl", "--user", "restart", "klyric-bridge.service"]);
  if (process.env.KLYRIC_INSTALL_SKIP_HEALTHCHECK !== "1") {
    await verifyBridgeHealth();
  }
  console.info(
    `KLyric is installed. Restart Cider, enable KLyric in its plugin settings, and paste the token from \`klyric-bridge token show\` when asked. ${
      omarchy
        ? `Then add the widget to the bar with \`omarchy plugin enable ${PLASMOID_ID}\`.`
        : "Then add the widget from the Plasma panel menu."
    }`,
  );
  // Reloading plugins keeps the QML that the shell has already compiled.
  if (omarchyPluginInstalled)
    console.info(
      "The Omarchy bar still runs the previous widget. Run `omarchy restart shell` to load the new one.",
    );
}

export async function verifyBridgeHealth(
  url = "http://127.0.0.1:37654/health",
): Promise<void> {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The user service may still be starting.
    }
    await Bun.sleep(250);
  }
  throw new Error("KLyric bridge did not pass its post-install health check.");
}

export async function uninstallLocal(purge: boolean): Promise<void> {
  const paths = localPaths();
  // An interrupted installation can lack the service or the widget.
  if (await exists(paths.service))
    await run([
      "systemctl",
      "--user",
      "disable",
      "--now",
      "klyric-bridge.service",
    ]);
  await rm(paths.service, { force: true });
  await run(["systemctl", "--user", "daemon-reload"]);
  if (await exists(join(paths.plasmoid, "metadata.json")))
    await run([
      "kpackagetool6",
      "--type",
      "Plasma/Applet",
      "--remove",
      PLASMOID_ID,
    ]);
  if (await exists(paths.omarchyPlugin)) {
    // Takes the widget off the bar, which needs a running shell.
    if (hasCommand("omarchy-plugin-disable"))
      await run(["omarchy-plugin-disable", PLASMOID_ID]).catch(() =>
        console.warn(
          "Could not take KLyric off the Omarchy bar. Its entry in ~/.config/omarchy/shell.json can be removed.",
        ),
      );
    await rm(paths.omarchyPlugin, { force: true, recursive: true });
    await reloadOmarchyPlugins();
  }
  await rm(paths.bridge, { force: true });
  for (const ciderPlugin of paths.ciderPlugins)
    await rm(ciderPlugin, { force: true, recursive: true });
  await rm(paths.cli, { force: true });
  await rm(paths.managedRoot, { force: true, recursive: true });
  if (purge)
    await rm(join(paths.configHome, "klyric"), {
      force: true,
      recursive: true,
    });
  console.info(
    purge
      ? "KLyric was uninstalled and its settings were purged."
      : "KLyric was uninstalled. Settings were preserved.",
  );
}

export function defaultReleaseSource(): string {
  const root = resolve(import.meta.dir, "..");
  return join(root, "dist", "release", `klyric-${RELEASE_VERSION}`);
}

export function parseUninstallOptions(arguments_: readonly string[]): boolean {
  if (arguments_.length === 0) return false;
  if (arguments_.length === 1 && arguments_[0] === "--purge") return true;
  throw new Error(`Unknown argument: ${arguments_.join(" ")}`);
}
