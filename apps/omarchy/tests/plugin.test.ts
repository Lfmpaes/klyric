import { expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const plugin = join(import.meta.dir, "../plugin");
const plasmoidJs = join(
  import.meta.dir,
  "../../plasmoid/package/contents/ui/js",
);
const read = (...path: string[]) => readFileSync(join(...path), "utf8");
const qmlFiles = readdirSync(plugin).filter((name) => name.endsWith(".qml"));

test("the Omarchy plugin shares its helpers with the Plasma widget", () => {
  // Omarchy refuses symbolic links inside a plugin, so these are copies.
  for (const name of ["Formatting.js", "Protocol.js"])
    expect(read(plugin, "js", name)).toBe(read(plasmoidJs, name));
});

test("the manifest matches the release and points at existing files", () => {
  const manifest = JSON.parse(read(plugin, "manifest.json"));
  const { version } = JSON.parse(
    read(import.meta.dir, "../../../package.json"),
  );
  expect(manifest).toMatchObject({
    id: "dev.luizpaes.klyric",
    schemaVersion: 1,
    version,
  });
  for (const entry of Object.values(manifest.entryPoints))
    expect(qmlFiles).toContain(entry as string);
  for (const option of manifest.barWidget.schema)
    expect(manifest.barWidget.defaults[option.key]).toBe(option.defaultValue);
});

test("every catalog translates every message", () => {
  const messages = [
    ...read(plugin, "js/Formatting.js").matchAll(/i18n\("([^"]+)"\)/g),
  ].map((match) => match[1] as string);
  expect(messages.length).toBeGreaterThan(5);
  for (const name of readdirSync(join(plugin, "i18n"))) {
    const catalog = JSON.parse(read(plugin, "i18n", name));
    expect(Object.keys(catalog).sort()).toEqual([...new Set(messages)].sort());
  }
});

test("song and lyric text is never read as markup", () => {
  for (const name of qmlFiles) {
    const source = read(plugin, name);
    const texts = source.match(/(?:^|\s)Text \{/g)?.length ?? 0;
    const plain = source.match(/textFormat: Text\.PlainText/g)?.length ?? 0;
    expect({ name, plain }).toEqual({ name, plain: texts });
  }
});

test("colors, fonts, and motion come from the Omarchy theme", () => {
  for (const name of qmlFiles) {
    const source = read(plugin, name);
    expect(source).not.toMatch(/#[0-9a-fA-F]{6}\b/);
    expect(source).not.toMatch(/font\.pixelSize: \d/);
    expect(source).not.toMatch(/font\.family: "/);
  }
});
