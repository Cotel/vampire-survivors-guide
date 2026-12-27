import { Config, Schema } from "effect";

const isWeb = ({ hostname, protocol }: URL) =>
  protocol === "https:" || (protocol === "http:" && hostname === "localhost");

/** `APP_ORIGIN`: where players open the app, such as `https://example.com`. */
export const AppOrigin = Config.schema(
  Schema.URL.check(
    Schema.makeFilter(isWeb, {
      expected: "an https address, or http on localhost",
    })
  ),
  "APP_ORIGIN"
).pipe(Config.map(({ origin }) => origin));
