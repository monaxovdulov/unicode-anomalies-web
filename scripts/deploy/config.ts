export type DeploymentConfig = Readonly<{
  slug: string;
  productionUrl: string;
  projectRoot: string;
  dataRoot: string;
  webOutput: string;
}>;

export const PRODUCTION_CONFIG: DeploymentConfig = Object.freeze({
  slug: "unicode-anomalies",
  productionUrl: "https://unicode-anomalies.apps.botops.ru",
  projectRoot: "/home/devuser/unicode-anomalies-web",
  dataRoot: "/home/devuser/codex-vibe-data",
  webOutput: "/home/devuser/unicode-anomalies-web/apps/web/dist"
});

export function previewUrlFor(config: DeploymentConfig, buildId: string): string {
  return `https://${config.slug}-${buildId}.preview.botops.ru`;
}
