import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createRelay, type ForwardRequest, type ForwardResponse } from "../src/relay.js";

type Stub = (request: ForwardRequest) => Promise<ForwardResponse> | ForwardResponse;

let server: http.Server;
let origin: string;

function response(body: string, headers: [string, string][] = []): ForwardResponse {
  return {
    status: 200,
    headers: [["content-type", "application/json"], ...headers],
    body: (async function* () {
      yield Buffer.from(body);
    })(),
  };
}

beforeEach(async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  vi.restoreAllMocks();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

async function start(stub: Stub): Promise<void> {
  server = http.createServer(createRelay((request) => Promise.resolve(stub(request))));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}

test("forwards the method, path, body and client headers, then returns the upstream response", async () => {
  let received: ForwardRequest | undefined;
  await start((request) => {
    received = request;
    return response('{"result":"ok"}', [["x-upstream", "sofa"]]);
  });

  const result = await fetch(`${origin}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-credential": "sentinel" },
    body: '{"jsonrpc":"2.0"}',
  });

  expect(result.status).toBe(200);
  expect(result.headers.get("x-upstream")).toBe("sofa");
  expect(await result.text()).toBe('{"result":"ok"}');
  expect(received?.method).toBe("POST");
  expect(received?.url).toBe("/mcp");
  expect(received?.body.toString()).toBe('{"jsonrpc":"2.0"}');
  expect(received?.headers["x-credential"]).toBe("sentinel");
});

test("drops headers the browser must compute from the forwarded request", async () => {
  let received: ForwardRequest | undefined;
  await start((request) => {
    received = request;
    return response("{}");
  });

  await fetch(`${origin}/mcp`, { method: "POST", body: "{}" });

  expect(received?.headers).not.toHaveProperty("host");
  expect(received?.headers).not.toHaveProperty("connection");
  expect(received?.headers).not.toHaveProperty("content-length");
  expect(received?.headers).not.toHaveProperty("transfer-encoding");
});

test("drops transport headers the browser rewrites from the upstream response", async () => {
  await start(() =>
    response("{}", [
      ["content-encoding", "gzip"],
      ["content-length", "2"],
      ["set-cookie", "a=1"],
      ["connection", "keep-alive"],
      ["transfer-encoding", "chunked"],
      ["mcp-session-id", "abc"],
    ]),
  );

  const result = await fetch(`${origin}/mcp`);

  expect(result.headers.get("mcp-session-id")).toBe("abc");
  expect(result.headers.has("content-encoding")).toBe(false);
  expect(result.headers.has("content-length")).toBe(false);
  expect(result.headers.has("set-cookie")).toBe(false);
});

test("streams upstream chunks to the client as they arrive", async () => {
  await start(() => ({
    status: 200,
    headers: [["content-type", "text/event-stream"]],
    body: (async function* () {
      yield Buffer.from("data: one\n\n");
      await new Promise((resolve) => setTimeout(resolve, 30));
      yield Buffer.from("data: two\n\n");
    })(),
  }));

  const result = await fetch(`${origin}/mcp`);
  const reader = result.body!.getReader();
  const decoder = new TextDecoder();
  const first = await reader.read();
  const second = await reader.read();

  expect(decoder.decode(first.value)).toBe("data: one\n\n");
  expect(decoder.decode(second.value)).toBe("data: two\n\n");
  await reader.cancel();
});

test("serves concurrent clients independently", async () => {
  await start((request) => response(`{"echo":"${request.body.toString()}"}`));

  const [first, second] = await Promise.all([
    fetch(`${origin}/mcp`, { method: "POST", body: "one" }),
    fetch(`${origin}/mcp`, { method: "POST", body: "two" }),
  ]);

  expect(await first.text()).toBe('{"echo":"one"}');
  expect(await second.text()).toBe('{"echo":"two"}');
});

test("returns a generic error without echoing credentials", async () => {
  await start(() => {
    throw new Error("credential=sentinel");
  });

  const result = await fetch(`${origin}/mcp`, {
    headers: { "x-credential": "sentinel" },
  });
  const body = await result.text();

  expect(result.status).toBe(502);
  expect(body).not.toContain("sentinel");
  expect(vi.mocked(console.error).mock.calls.flat().join(" ")).not.toContain("sentinel");
});

test("rejects paths other than /mcp without forwarding", async () => {
  const forward = vi.fn<() => Promise<ForwardResponse>>();
  server = http.createServer(createRelay(forward));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const result = await fetch(`${origin}/other`);

  expect(result.status).toBe(404);
  expect(forward).not.toHaveBeenCalled();
});
