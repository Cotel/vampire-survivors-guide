import { X509Certificate } from "node:crypto";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import type { IncomingMessage } from "node:http";
import { createServer } from "node:https";
import { createServer as createProbe, isIP } from "node:net";

import { createProxyServer } from "http-proxy-3";

export const serveLan = async (origin: URL, target: string) => {
  const { GUIDE_CERT, GUIDE_KEY } = process.env;
  if (GUIDE_CERT === undefined || GUIDE_KEY === undefined) {
    throw new Error("HTTPS needs GUIDE_CERT and GUIDE_KEY");
  }

  const cert = readFileSync(GUIDE_CERT);
  const leaf = new X509Certificate(cert);
  const host = origin.hostname;
  const match = isIP(host) === 0 ? leaf.checkHost(host) : leaf.checkIP(host);
  if (match === undefined) {
    throw new Error("GUIDE_CERT does not cover APP_ORIGIN");
  }

  // Never publish an unrelated server already listening on the requested port.
  const probe = createProbe();
  probe.listen(Number(new URL(target).port), "localhost");
  await once(probe, "listening");
  probe.close();
  await once(probe, "close");

  const proxy = createProxyServer({ target, changeOrigin: true, ws: true });
  proxy.on("error", (_error, _request, stream) => {
    stream.destroy();
  });

  const accepts = ({ headers }: IncomingMessage) =>
    headers.host === origin.host &&
    (headers.origin === undefined || headers.origin === origin.origin);

  const server = createServer(
    { cert, key: readFileSync(GUIDE_KEY) },
    (request, response) => {
      if (!accepts(request)) {
        response.writeHead(403).end();
        return;
      }

      proxy.web(request, response, () => {
        if (!response.headersSent) {
          response.writeHead(503);
        }
        response.end();
      });
    }
  );
  server.on("upgrade", (request, socket, head) => {
    if (!accepts(request) || request.headers.origin !== origin.origin) {
      socket.destroy();
      return;
    }

    proxy.ws(request, socket, head, () => {
      socket.destroy();
    });
  });

  server.listen(Number(origin.port || 443), host);
  await once(server, "listening");

  return server;
};
