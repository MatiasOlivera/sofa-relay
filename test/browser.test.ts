import type { Page } from "playwright";
import { expect, test, vi } from "vitest";
import { createBrowserSession } from "../src/browser.js";
import type { ForwardRequest } from "../src/relay.js";

const request: ForwardRequest = {
  method: "POST",
  url: "/mcp",
  headers: { "x-credential": "sentinel", "content-type": "application/json" },
  body: Buffer.from('{"jsonrpc":"2.0"}'),
};

type Payload = Record<string, unknown>;
type Binding = (payload: Payload) => Promise<unknown>;

interface StubPage {
  page: Page;
  bindings: Map<string, Binding>;
  evaluate: ReturnType<typeof vi.fn>;
  goto: ReturnType<typeof vi.fn>;
}

function stubPage(
  respond: (globals: Record<string, unknown>, id: string) => Promise<void>,
): StubPage {
  const bindings = new Map<string, Binding>();
  const evaluate = vi.fn<
    (fn: (arg: Payload) => Promise<unknown>, arg: Payload) => Promise<unknown>
  >(async (fn, arg) => {
    const globals: Record<string, unknown> = {};
    const keys: string[] = [];
    for (const [name, binding] of bindings) {
      const key = `__sofaRelay${name}`;
      globals[key] = binding;
      (globalThis as Record<string, unknown>)[key] = binding;
      keys.push(key);
    }
    const controllers: Record<string, AbortController> = {};
    globals.__sofaRelayControllers = controllers;
    (globalThis as Record<string, unknown>).__sofaRelayControllers = controllers;
    keys.push("__sofaRelayControllers");
    try {
      await respond(globals, String(arg.id));
      return await fn(arg);
    } finally {
      for (const key of keys) delete (globalThis as Record<string, unknown>)[key];
    }
  });
  const goto = vi.fn<() => Promise<void>>(async () => {});
  const page = {
    goto,
    evaluate,
    exposeBinding: vi.fn<
      (name: string, callback: (source: unknown, payload: Payload) => unknown) => Promise<void>
    >(async (name, callback) => {
      bindings.set(name.replace("__sofaRelay", ""), (payload) =>
        Promise.resolve(callback({}, payload)),
      );
    }),
  } as unknown as Page;
  return { page, bindings, evaluate, goto };
}

async function createSession(page: Page) {
  return createBrowserSession(
    { upstream: "https://sofa.example/mcp", port: 3847, headed: false },
    page,
  );
}

async function collect(body: AsyncIterable<Buffer>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of body) chunks.push(chunk);
  return Buffer.concat(chunks);
}

test("navigates to the upstream origin and forwards the request through the page", async () => {
  const stub = stubPage(async (globals, id) => {
    const meta = globals.__sofaRelayMeta as Binding;
    const chunk = globals.__sofaRelayChunk as Binding;
    const end = globals.__sofaRelayEnd as Binding;
    await meta({
      id,
      status: 201,
      headers: [
        ["content-type", "application/json"],
        ["mcp-session-id", "abc"],
      ],
    });
    await chunk({ id, chunk: Buffer.from("ok").toString("base64") });
    await end({ id });
  });
  const session = await createSession(stub.page);

  const response = await session.forward(request, new AbortController().signal);

  expect(stub.goto).toHaveBeenCalledWith("https://sofa.example/mcp", {
    waitUntil: "domcontentloaded",
  });
  expect(stub.evaluate.mock.calls[0][1]).toMatchObject({
    url: "https://sofa.example/mcp",
    method: "POST",
    headers: request.headers,
    body: '{"jsonrpc":"2.0"}',
  });
  expect(response.status).toBe(201);
  expect(response.headers).toEqual([
    ["content-type", "application/json"],
    ["mcp-session-id", "abc"],
  ]);
  expect((await collect(response.body)).toString()).toBe("ok");
});

test("streams each upstream chunk as it arrives", async () => {
  const stub = stubPage(async (globals, id) => {
    const meta = globals.__sofaRelayMeta as Binding;
    const chunk = globals.__sofaRelayChunk as Binding;
    const end = globals.__sofaRelayEnd as Binding;
    await meta({ id, status: 200, headers: [] });
    await chunk({ id, chunk: Buffer.from("data: one\n\n").toString("base64") });
    await new Promise((resolve) => setTimeout(resolve, 20));
    await chunk({ id, chunk: Buffer.from("data: two\n\n").toString("base64") });
    await end({ id });
  });
  const session = await createSession(stub.page);
  const response = await session.forward(request, new AbortController().signal);

  const iterator = response.body[Symbol.asyncIterator]();
  const first = await iterator.next();
  const second = await iterator.next();

  expect(first.value?.toString()).toBe("data: one\n\n");
  expect(second.value?.toString()).toBe("data: two\n\n");
});

test("rejects a failed upstream request without echoing the failure", async () => {
  const stub = stubPage(async (globals, id) => {
    await (globals.__sofaRelayFail as Binding)({ id });
  });
  const session = await createSession(stub.page);

  let message = "";
  try {
    await session.forward(request, new AbortController().signal);
  } catch (error) {
    message = (error as Error).message;
  }

  expect(message).toBe("upstream request failed");
  expect(message).not.toContain("sentinel");
});

test("aborts the browser request when the client disconnects", async () => {
  const stub = stubPage(async (globals, id) => {
    const controllers = globals.__sofaRelayControllers as Record<string, AbortController>;
    controllers[id] = new AbortController();
    await (globals.__sofaRelayMeta as Binding)({ id, status: 200, headers: [] });
  });
  const session = await createSession(stub.page);
  const controller = new AbortController();
  const response = await session.forward(request, controller.signal);

  controller.abort();

  expect(stub.evaluate).toHaveBeenCalledTimes(2);
  expect(stub.evaluate.mock.calls[1][1]).toEqual({ id: expect.any(String) });
  expect(response.status).toBe(200);
});
