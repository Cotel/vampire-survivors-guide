interface GatewayEnv {
  readonly API: { readonly fetch: typeof fetch };
}

/**
 * The Worker that serves the app. It hands `/api` to the Api Worker, live
 * connections included, so the browser sees one origin and sends its cookie.
 */
export default {
  fetch: async (request: Request, { API }: GatewayEnv) =>
    await API.fetch(request),
};
