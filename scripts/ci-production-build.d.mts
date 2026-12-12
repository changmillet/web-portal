export interface BuildIdentity {
  version: number;
  environmentFiles: Record<string, string>;
  head: string;
  source: string;
  environment: string;
  node: string;
  platform: string;
  arch: string;
}
export type BuildEnvironment = Readonly<Record<string, string | undefined>>;
export function buildIdentity(root: string, environment: BuildEnvironment): BuildIdentity;
export function packProductionBuild(
  root: string,
  environment: BuildEnvironment,
  expectedIdentity?: BuildIdentity,
): {
  identity: BuildIdentity;
  archiveSha256: string;
  archiveBytes: number;
};
export function restoreProductionBuild(root: string, environment: BuildEnvironment): void;
