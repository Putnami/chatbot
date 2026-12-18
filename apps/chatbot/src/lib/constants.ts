import { generateDummyPassword } from "./db/utils";

export const isProductionEnvironment = process.env.NODE_ENV === "production";
export const isDevelopmentEnvironment = process.env.NODE_ENV === "development";
// The browser has no `process`: this module is also bundled for the client,
// where only process.env.NODE_ENV is replaced at build time.
const serverEnv = (name: string) =>
  typeof process === "undefined" ? undefined : process.env[name];

export const isTestEnvironment = Boolean(
  serverEnv("PLAYWRIGHT_TEST_BASE_URL") ||
    serverEnv("PLAYWRIGHT") ||
    serverEnv("CI_PLAYWRIGHT")
);

export const guestRegex = /^guest-\d+$/;

export const DUMMY_PASSWORD = generateDummyPassword();

export const suggestions = [
  "What are the advantages of using Next.js?",
  "Write code to demonstrate Dijkstra's algorithm",
  "Help me write an essay about Silicon Valley",
  "What is the weather in San Francisco?",
];
