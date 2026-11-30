import { expect, test } from "vitest";
import { parseConfig } from "../src/config.js";

test("defaults the port and runs headless", () => {
  const config = parseConfig(["--upstream", "https://sofa.example/mcp"], {});

  expect(config.upstream).toBe("https://sofa.example/mcp");
  expect(config.port).toBe(3847);
  expect(config.headed).toBe(false);
});

test("reads upstream and port from the environment", () => {
  const config = parseConfig([], {
    SOFA_RELAY_UPSTREAM: "https://env.example/mcp",
    SOFA_RELAY_PORT: "4000",
  });

  expect(config.upstream).toBe("https://env.example/mcp");
  expect(config.port).toBe(4000);
});

test("arguments override the environment", () => {
  const config = parseConfig(
    ["--upstream", "https://cli.example/mcp", "--port", "4001", "--headed"],
    { SOFA_RELAY_UPSTREAM: "https://env.example/mcp", SOFA_RELAY_PORT: "4000" },
  );

  expect(config.upstream).toBe("https://cli.example/mcp");
  expect(config.port).toBe(4001);
  expect(config.headed).toBe(true);
});

test("rejects a missing upstream without echoing configuration", () => {
  expect(() => parseConfig([], {})).toThrow("A valid upstream URL is required");
});

test("rejects a non-HTTP upstream without echoing configuration", () => {
  expect(() => parseConfig(["--upstream", "file:///tmp/sofa?token=sentinel"], {})).toThrow(
    "A valid upstream URL is required",
  );
});

test("rejects an invalid port without echoing configuration", () => {
  expect(() =>
    parseConfig(["--upstream", "https://sofa.example/mcp?token=sentinel", "--port", "0"], {}),
  ).toThrow("A valid port is required");

  let message = "";
  try {
    parseConfig(["--upstream", "https://sofa.example/mcp?token=sentinel", "--port", "0"], {});
  } catch (error) {
    message = (error as Error).message;
  }
  expect(message).not.toContain("sentinel");
});
