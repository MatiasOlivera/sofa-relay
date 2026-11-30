#!/usr/bin/env node

import http from "node:http";
import { createBrowserSession } from "./browser.js";
import { parseConfig } from "./config.js";
import { createRelay } from "./relay.js";

try {
  const config = parseConfig(process.argv.slice(2), process.env);
  const session = await createBrowserSession(config);
  const server = http.createServer(createRelay(session.forward));
  server.listen(config.port, "127.0.0.1", () => {
    console.log(`sofa-relay listening on http://127.0.0.1:${config.port}/mcp`);
  });
} catch {
  console.error("sofa-relay failed to start");
  process.exitCode = 1;
}
