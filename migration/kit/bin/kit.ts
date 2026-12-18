#!/usr/bin/env bun
// The command line of the kit: `bun bin/kit.ts <command> <repository> [options]`.
import { main } from "../src/cli";

process.exitCode = await main(process.argv.slice(2));
