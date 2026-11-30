import { randomUUID } from "node:crypto";
import { PassThrough } from "node:stream";
import { chromium, type Page } from "playwright";
import type { RelayConfig } from "./config.js";
import type { Forwarder, ForwardRequest, ForwardResponse } from "./relay.js";

interface IdPayload {
  id: string;
}

interface MetaPayload extends IdPayload {
  status: number;
  headers: [string, string][];
}

interface ChunkPayload extends IdPayload {
  chunk: string;
}

interface BrowserRequest extends IdPayload {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
}

type RelayGlobals = {
  __sofaRelayMeta?: (payload: MetaPayload) => Promise<void>;
  __sofaRelayChunk?: (payload: ChunkPayload) => Promise<void>;
  __sofaRelayEnd?: (payload: IdPayload) => Promise<void>;
  __sofaRelayFail?: (payload: IdPayload) => Promise<void>;
  __sofaRelayControllers?: Record<string, AbortController>;
};

interface Pending {
  body: PassThrough;
  promise: Promise<ForwardResponse>;
  resolve: (response: ForwardResponse) => void;
  reject: (error: Error) => void;
  settled: boolean;
  onAbort?: () => void;
  signal?: AbortSignal;
}

export interface BrowserSession {
  forward: Forwarder;
  close: () => Promise<void>;
}

export async function createBrowserSession(
  config: RelayConfig,
  injectedPage?: Page,
): Promise<BrowserSession> {
  const browser = injectedPage ? undefined : await chromium.launch({ headless: !config.headed });
  const page = injectedPage ?? (await browser?.newPage());
  if (!page) throw new Error("browser session unavailable");
  await page.goto(new URL(config.upstream).origin, { waitUntil: "networkidle" });

  const pending = new Map<string, Pending>();

  const cleanup = (id: string) => {
    const entry = pending.get(id);
    entry?.signal?.removeEventListener("abort", entry.onAbort ?? (() => {}));
    pending.delete(id);
  };

  const fail = (id: string) => {
    const entry = pending.get(id);
    if (!entry) return;
    if (!entry.settled) {
      entry.settled = true;
      entry.reject(new Error("upstream request failed"));
    } else {
      entry.body.destroy();
    }
    cleanup(id);
  };

  await page.exposeBinding("__sofaRelayMeta", (_source, payload: MetaPayload) => {
    const entry = pending.get(payload.id);
    if (!entry || entry.settled) return;
    entry.settled = true;
    entry.resolve({ status: payload.status, headers: payload.headers, body: entry.body });
  });
  await page.exposeBinding("__sofaRelayChunk", (_source, payload: ChunkPayload) => {
    pending.get(payload.id)?.body.write(Buffer.from(payload.chunk, "base64"));
  });
  await page.exposeBinding("__sofaRelayEnd", (_source, payload: IdPayload) => {
    pending.get(payload.id)?.body.end();
    cleanup(payload.id);
  });
  await page.exposeBinding("__sofaRelayFail", (_source, payload: IdPayload) => fail(payload.id));

  const forward: Forwarder = async (request: ForwardRequest, signal: AbortSignal) => {
    const id = randomUUID();
    const body = new PassThrough();
    let resolve!: (response: ForwardResponse) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<ForwardResponse>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const entry: Pending = { body, promise, resolve, reject, settled: false, signal };
    pending.set(id, entry);

    entry.onAbort = () => {
      void page
        .evaluate(
          ({ id: requestId }) => {
            const globals = globalThis as RelayGlobals;
            globals.__sofaRelayControllers?.[requestId]?.abort();
          },
          { id },
        )
        .catch(() => {});
      fail(id);
    };
    signal.addEventListener("abort", entry.onAbort, { once: true });

    const payload: BrowserRequest = {
      id,
      url: new URL(request.url, config.upstream).toString(),
      method: request.method,
      headers: request.headers,
      body: request.body.toString("utf8"),
    };

    void page
      .evaluate(async (args: BrowserRequest) => {
        const globals = globalThis as RelayGlobals;
        const controller = new AbortController();
        globals.__sofaRelayControllers ??= {};
        globals.__sofaRelayControllers[args.id] = controller;
        try {
          const response = await fetch(args.url, {
            method: args.method,
            headers: args.headers,
            body: args.body,
            credentials: "include",
            signal: controller.signal,
          });
          await globals.__sofaRelayMeta?.({
            id: args.id,
            status: response.status,
            headers: [...response.headers.entries()],
          });
          if (!response.body) throw new Error("upstream response has no body");
          const reader = response.body.getReader();
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            let binary = "";
            for (const byte of value) binary += String.fromCharCode(byte);
            await globals.__sofaRelayChunk?.({ id: args.id, chunk: btoa(binary) });
          }
          await globals.__sofaRelayEnd?.({ id: args.id });
        } catch {
          await globals.__sofaRelayFail?.({ id: args.id });
        } finally {
          delete globals.__sofaRelayControllers?.[args.id];
        }
      }, payload)
      .catch(() => fail(id));

    return promise;
  };

  return {
    forward,
    close: async () => {
      await browser?.close();
    },
  };
}
