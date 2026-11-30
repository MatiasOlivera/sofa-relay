export interface RelayConfig {
  upstream: string;
  port: number;
  headed: boolean;
}

export function parseConfig(argv: readonly string[], env: NodeJS.ProcessEnv): RelayConfig {
  let upstream = env.SOFA_RELAY_UPSTREAM;
  let portText = env.SOFA_RELAY_PORT ?? "3847";
  let headed = false;

  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index];
    if (argument === "--upstream") {
      upstream = argv[++index];
      if (!upstream) throw new Error("A valid upstream URL is required");
    } else if (argument === "--port") {
      portText = argv[++index];
      if (!portText) throw new Error("A valid port is required");
    } else if (argument === "--headed") {
      headed = true;
    } else {
      throw new Error("Unknown argument");
    }
  }

  if (!upstream) throw new Error("A valid upstream URL is required");
  let url: URL;
  try {
    url = new URL(upstream);
  } catch {
    throw new Error("A valid upstream URL is required");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("A valid upstream URL is required");
  }

  const port = Number(portText);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("A valid port is required");
  }

  return { upstream, port, headed };
}
