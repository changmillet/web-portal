import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const artifactDirectory = "test-results/ci-production-build";

export function buildIdentity(root, environment) {
  const git = (...args) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const files = git("ls-files", "-z").split("\0").filter(Boolean).sort();
  assert.ok(files.length > 0, "Build source inventory is empty");
  const source = digest(
    JSON.stringify(files.map((file) => [file, digest(readFileSync(join(root, file)))])),
  );
  const inputs = Object.fromEntries(
    Object.entries(environment)
      .filter(
        ([key]) =>
          (/^(PORTAL_|NEXT_PUBLIC_|SUPABASE_)/u.test(key) && key !== "PORTAL_SEO_EVIDENCE") ||
          ["SITE_URL", "BAIDU_SITE_VERIFICATION", "NODE_ENV", "NODE_OPTIONS", "CI"].includes(key),
      )
      .sort(([a], [b]) => a.localeCompare(b)),
  );
  const environmentFiles = Object.fromEntries(
    [".env", ".env.local", ".env.production", ".env.production.local"]
      .filter((file) => existsSync(join(root, file)))
      .map((file) => [file, digest(readFileSync(join(root, file)))]),
  );
  return {
    version: 1,
    environmentFiles,
    head: git("rev-parse", "HEAD").trim(),
    source,
    environment: digest(JSON.stringify(inputs)),
    node: process.version,
    platform: process.platform,
    arch: process.arch,
  };
}

export function packProductionBuild(root, environment, expectedIdentity) {
  const started = performance.now();
  const identity = buildIdentity(root, environment);
  if (expectedIdentity)
    assert.deepEqual(identity, expectedIdentity, "Build inputs changed during compilation");
  assert.ok(
    readFileSync(join(root, ".next/BUILD_ID"), "utf8").trim(),
    "Production build is missing",
  );
  const directory = join(root, artifactDirectory);
  mkdirSync(directory, { recursive: true });
  const archive = join(directory, "next-build.tar.gz");
  execFileSync("tar", ["--exclude=.next/cache", "-czf", archive, ".next"], { cwd: root });
  const bytes = readFileSync(archive);
  const manifest = { identity, archiveSha256: digest(bytes), archiveBytes: bytes.length };
  writeFileSync(join(directory, "manifest.json"), JSON.stringify(manifest) + "\n");
  console.log(
    `Production build packed: ${bytes.length} bytes in ${Math.round(performance.now() - started)} ms`,
  );
  return manifest;
}

export function restoreProductionBuild(root, environment) {
  const started = performance.now();
  const directory = join(root, artifactDirectory);
  const manifest = JSON.parse(readFileSync(join(directory, "manifest.json"), "utf8"));
  assert.deepEqual(
    manifest.identity,
    buildIdentity(root, environment),
    "Production build input mismatch",
  );
  const archive = join(directory, "next-build.tar.gz");
  const bytes = readFileSync(archive);
  assert.equal(bytes.length, manifest.archiveBytes, "Production archive size mismatch");
  assert.equal(digest(bytes), manifest.archiveSha256, "Production archive digest mismatch");
  const entries = execFileSync("tar", ["-tzf", archive], { encoding: "utf8" }).trim().split("\n");
  assert.ok(
    entries.length > 0 &&
      entries.every((entry) => entry.startsWith(".next/") && !entry.split("/").includes("..")),
    "Unexpected production archive path",
  );
  rmSync(join(root, ".next"), { recursive: true, force: true });
  execFileSync("tar", ["-xzf", archive], { cwd: root });
  console.log(
    `Production build restored and verified: ${bytes.length} bytes in ${Math.round(performance.now() - started)} ms`,
  );
}
