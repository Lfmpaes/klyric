import { join } from "node:path";

/** Serves the packaged release the way the GitHub Releases API does. */
const releaseRoot = join(import.meta.dir, "../../dist/release");
const { version } = (await Bun.file(
  join(import.meta.dir, "../../package.json"),
).json()) as { version: string };
const names = [`klyric-${version}.tar.gz`, "SHA256SUMS"];

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 8099,
  fetch(request) {
    const { origin, pathname } = new URL(request.url);
    if (pathname === "/repos/Lfmpaes/klyric/releases/latest")
      return Response.json({
        tag_name: `v${version}`,
        assets: names.map((name) => ({
          name,
          browser_download_url: `${origin}/${name}`,
        })),
      });
    const name = names.find((candidate) => pathname === `/${candidate}`);
    return name === undefined
      ? new Response(null, { status: 404 })
      : new Response(Bun.file(join(releaseRoot, name)));
  },
});
console.info(`Serving KLyric ${version} on port ${server.port}.`);
