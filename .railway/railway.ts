import { defineRailway, preserve, project, service, volume } from "railway/iac";

// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = "condenser-unified";

export default defineRailway(() => {
  const uploads = volume("condenser-unified-volume", {
    region: "us-west2",
    sizeMB: 5000,
  });

  const condenser_unified = service("condenser-unified", {
    build: "npm install && npm run build",
    start: "npm run start:railway",
    healthcheck: "/api/health",
    env: {
      ANTHROPIC_API_KEY: preserve(),
      BEEHIIV_API_KEY: preserve(),
      BEEHIIV_PUBLICATION_ID: preserve(),
      CORS_ORIGIN: preserve(),
      DATABASE_URL: preserve(),
      JWT_SECRET: preserve(),
      NODE_ENV: preserve(),
      UPLOADS_DIR: preserve(),
    },
    volumeMounts: {
      "/data": uploads,
    },
  });

  return project("condenser-unified", {
    resources: [condenser_unified, uploads],
  });
});
