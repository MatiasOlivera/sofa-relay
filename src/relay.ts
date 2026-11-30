import type { IncomingMessage, ServerResponse } from "node:http";

const droppedHeaders = new Set([
  "connection",
  "content-encoding",
  "content-length",
  "host",
  "keep-alive",
  "proxy-connection",
  "set-cookie",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
]);

export interface ForwardRequest {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: Buffer;
}

export interface ForwardResponse {
  status: number;
  headers: [string, string][];
  body: AsyncIterable<Buffer>;
}

export type Forwarder = (request: ForwardRequest, signal: AbortSignal) => Promise<ForwardResponse>;

export function createRelay(forward: Forwarder) {
  return async function handleRequest(
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> {
    if (request.url?.split("?")[0] !== "/mcp") {
      response.writeHead(404).end();
      return;
    }

    try {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));

      const headers: Record<string, string> = {};
      for (const [name, value] of Object.entries(request.headers)) {
        if (!droppedHeaders.has(name) && value !== undefined) {
          headers[name] = Array.isArray(value) ? value.join(", ") : value;
        }
      }

      const controller = new AbortController();
      response.on("close", () => controller.abort());
      const upstream = await forward(
        {
          method: request.method ?? "GET",
          url: request.url ?? "/mcp",
          headers,
          body: Buffer.concat(chunks),
        },
        controller.signal,
      );

      const responseHeaders: Record<string, string> = {};
      for (const [name, value] of upstream.headers) {
        if (!droppedHeaders.has(name.toLowerCase())) responseHeaders[name] = value;
      }
      response.writeHead(upstream.status, responseHeaders);
      for await (const chunk of upstream.body) {
        if (response.destroyed) break;
        response.write(chunk);
      }
      response.end();
    } catch {
      console.error("relay request failed");
      if (!response.headersSent) {
        response.writeHead(502, { "content-type": "text/plain" }).end("relay request failed");
      } else {
        response.end();
      }
    }
  };
}
