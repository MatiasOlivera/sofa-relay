import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";

const cli = fileURLToPath(new URL("../dist/index.js", import.meta.url));

test("CLI entry point starts", () => {
  const output = execFileSync(process.execPath, [cli], { encoding: "utf8" });
  expect(output).toBe("sofa-relay\n");
});
