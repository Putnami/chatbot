import { generateDummyPassword } from "./db/utils";

export const isProductionEnvironment = process.env.NODE_ENV === "production";
export const isDevelopmentEnvironment = process.env.NODE_ENV === "development";
// Server values: the browser has no process, and Next.js left them
// undefined in the client bundle too.
export const isTestEnvironment =
  typeof process === "undefined"
    ? false
    : Boolean(
        process.env.PLAYWRIGHT_TEST_BASE_URL ||
          process.env.PLAYWRIGHT ||
          process.env.CI_PLAYWRIGHT
      );

export const guestRegex = /^guest-\d+$/;

export const DUMMY_PASSWORD = generateDummyPassword();

export const suggestions = [
  "What are the advantages of using Next.js?",
  "Write code to demonstrate Dijkstra's algorithm",
  "Help me write an essay about Silicon Valley",
  "What is the weather in San Francisco?",
];
