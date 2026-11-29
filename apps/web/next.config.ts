import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { legacyRedirects } from "./src/routing/legacy";

export default function nextConfig(phase: string): NextConfig {
  const useSyntheticRoutes = phase === PHASE_DEVELOPMENT_SERVER
    && process.env.PONTO_ALMA_TEST_LEGACY_FIXTURE === "1";

  return {
    output: "standalone",
    redirects: () => legacyRedirects(useSyntheticRoutes),
  };
}
