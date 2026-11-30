import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const cli = fileURLToPath(new URL("../dist/index.js", import.meta.url));

function run(args: string[]): { status: number; output: string } {
  try {
    const output = execFileSync(process.execPath, [cli, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { status: 0, output };
  } catch (error) {
    const failure = error as { status?: number; stdout: string; stderr: string };
    return { status: failure.status ?? 1, output: failure.stdout + failure.stderr };
  }
}

test("fails to start without an upstream", () => {
  const result = run([]);

  expect(result.status).not.toBe(0);
  expect(result.output).toContain("sofa-relay failed to start");
});

test("does not echo an invalid upstream", () => {
  const result = run(["--upstream", "file:///tmp/sofa?token=sentinel"]);

  expect(result.status).not.toBe(0);
  expect(result.output).not.toContain("sentinel");
});
