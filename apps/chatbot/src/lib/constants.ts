import { generateDummyPassword } from "./db/utils";

// This module is shared with the browser bundle, where `process` may not
// exist (Next.js inlined these reads at build time).
const env = (name: string): string | undefined =>
  (globalThis as { process?: { env?: Record<string, string | undefined> } })
    .process?.env?.[name];

export const isProductionEnvironment = env("NODE_ENV") === "production";
export const isDevelopmentEnvironment = env("NODE_ENV") === "development";
export const isTestEnvironment = Boolean(
  env("PLAYWRIGHT_TEST_BASE_URL") || env("PLAYWRIGHT") || env("CI_PLAYWRIGHT")
);

export const guestRegex = /^guest-\d+$/;

export const DUMMY_PASSWORD = generateDummyPassword();

export const suggestions = [
  "What are the advantages of using Next.js?",
  "Write code to demonstrate Dijkstra's algorithm",
  "Help me write an essay about Silicon Valley",
  "What is the weather in San Francisco?",
];
