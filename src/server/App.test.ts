import * as Domain from "@alchemy.run/domain";
import { NodeHttpServer, NodeWS } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Array, Effect, Layer, Redacted, Stream } from "effect";
import { SecureRandom } from "effect/crypto";
import {
  Cookies,
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpServer,
} from "effect/http";
import { Socket } from "effect/socket";

import { Ids } from "#contracts";
import { AchievementSource, GuideApi, sessionClient } from "#domain";

import { GuideLive, makeApp } from "./App.ts";
import * as SessionTokens from "./SessionTokens.ts";
import * as SteamOpenId from "./SteamOpenId.ts";
import { fakeSteam } from "./testing/steam.ts";

const player = Ids.ProfileId.make("76561190000000001");
const stranger = Ids.ProfileId.make("76561190000000002");
const secret = "secret:exdash";
const origin = "https://guide.test";

const Tokens = SessionTokens.layerSecret(
  Redacted.make("a secret only for these tests")
);

const Achievements = Layer.succeed(AchievementSource, {
  read: () => Effect.succeed({ achieved: ["GARLIC"], tracked: ["GARLIC"] }),
});

/** The whole server over HTTP, with Steam answering `isValid`. */
const servedWith = (isValid: boolean) => {
  const Steam = Layer.unwrap(
    Effect.map(
      fakeSteam(
        () =>
          new Response(
            `ns:http://specs.openid.net/auth/2.0\nis_valid:${isValid}\n`
          )
      ),
      ({ layer }) => SteamOpenId.layerOrigin(origin).pipe(Layer.provide(layer))
    )
  );
  const Services = Layer.mergeAll(Steam, SecureRandom.layerWebCrypto).pipe(
    Layer.provideMerge(
      GuideLive.pipe(
        Layer.provide([Achievements, Domain.InMemory]),
        Layer.provideMerge(Tokens)
      )
    )
  );

  return Layer.unwrap(
    Effect.map(makeApp, ({ fetch }) => HttpServer.serve()(fetch))
  ).pipe(
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provideMerge(Services)
  );
};

const Served = servedWith(true);

/** As the browser does: live reads over a WebSocket, the rest over HTTP. */
const connect = Effect.fn("App.test.connect")(function* (token: string) {
  const server = yield* HttpServer.HttpServer;
  const Protocol = Domain.protocolWebSocket(
    `${HttpServer.formatAddress(server.address)}/api/rpc`
  ).pipe(
    Layer.provide([
      FetchHttpClient.layer,
      Layer.succeed(
        Socket.WebSocketConstructor,
        // Stands in for the cookie a browser sends by itself.
        (url) =>
          new NodeWS.WebSocket(url, {
            headers: { authorization: `Bearer ${token}` },
          })
      ),
    ])
  );

  return yield* GuideApi.client.pipe(
    Effect.provide([Protocol, sessionClient(token)])
  );
});

const clientOf = (profileId: Ids.ProfileId) =>
  Effect.gen(function* () {
    const tokens = yield* SessionTokens.SessionTokens;
    const token = yield* tokens.sign(profileId);

    return yield* connect(token);
  });

const markSecret = {
  marks: [{ entryId: secret, status: "confirmed" }],
  profileId: player,
} as const;

describe("progress over HTTP", () => {
  it.live("a retry with the same command id is applied once", () =>
    Effect.gen(function* () {
      const client = yield* clientOf(player);
      const first = yield* client.MarkEntries(markSecret, { commandId: "c-1" });
      const second = yield* client.MarkEntries(markSecret, {
        commandId: "c-1",
        consistency: "strong",
      });
      const progress = yield* client.Progress.get(player);

      assert.strictEqual(second.version, first.version);
      assert.strictEqual(progress?.revision, 1);
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("another device sees the change without asking", () =>
    Effect.gen(function* () {
      const computer = yield* clientOf(player);
      const mobile = yield* clientOf(player);
      const states = yield* mobile.Progress.watch(player).pipe(
        // Only changes the computer's progress once the mobile is watching.
        Stream.tap(({ state }) =>
          state?.marks[secret] === undefined
            ? computer.MarkEntries(markSecret)
            : Effect.void
        ),
        Stream.map(({ state }) => state?.marks[secret]?.status ?? null),
        Stream.takeUntil((status) => status === "confirmed"),
        Stream.runCollect
      );

      assert.deepStrictEqual(states, [null, "confirmed"]);
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("nobody reads or changes the progress of another player", () =>
    Effect.gen(function* () {
      const owner = yield* clientOf(player);
      const other = yield* clientOf(stranger);
      yield* owner.MarkEntries(markSecret);
      const failures = yield* Effect.all([
        Effect.flip(other.Progress.get(player)),
        Effect.flip(other.MarkEntries(markSecret)),
        Effect.flip(other.SteamAchievements({ profileId: player })),
      ]);

      assert.deepStrictEqual(
        Array.map(failures, ({ _tag }) => _tag),
        ["NotOwner", "NotOwner", "NotOwner"]
      );
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("an unknown session is refused", () =>
    Effect.gen(function* () {
      const client = yield* connect("forged.token");
      const error = yield* Effect.flip(client.Progress.get(player));

      assert.strictEqual(error._tag, "Unauthorized");
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("only the last fifty operations can be undone", () =>
    Effect.gen(function* () {
      const client = yield* clientOf(player);
      yield* client.MarkEntries(markSecret);
      yield* Effect.forEach(Array.range(1, 50), (index) =>
        client.MarkEntries({
          marks: [{ entryId: `secret:s${index}`, status: "confirmed" }],
          profileId: player,
        })
      );
      const error = yield* Effect.flip(
        client.UndoOperation({ operationId: "operation-1", profileId: player })
      );
      yield* client.UndoOperation(
        { operationId: "operation-2", profileId: player },
        { consistency: "strong" }
      );
      const progress = yield* client.Progress.get(player);

      assert.strictEqual(error._tag, "OperationNotFound");
      assert.lengthOf(progress?.operations ?? [], 50);
      assert.isDefined(progress?.marks[secret]);
      assert.isUndefined(progress?.marks["secret:s1"]);
    }).pipe(Effect.scoped, Effect.provide(Served))
  );
});

const cookiesOf = (cookies: Cookies.Cookies) => Cookies.toCookieHeader(cookies);

const claimedId = `https://steamcommunity.com/openid/id/${player}`;

const answerFor = (state: string, changes: Record<string, string> = {}) =>
  new URLSearchParams({
    "openid.assoc_handle": "1234567890",
    "openid.claimed_id": claimedId,
    "openid.identity": claimedId,
    "openid.mode": "id_res",
    "openid.ns": "http://specs.openid.net/auth/2.0",
    "openid.op_endpoint": "https://steamcommunity.com/openid/login",
    "openid.response_nonce": "2026-01-01T00:00:00Zabc",
    "openid.return_to": `${origin}/api/auth/steam/callback?state=${state}`,
    "openid.sig": "c2lnbmF0dXJl",
    "openid.signed":
      "signed,op_endpoint,claimed_id,identity,return_to,response_nonce,assoc_handle",
    state,
    ...changes,
  }).toString();

/** The tests look at each redirect instead of following it. */
const staying = Effect.provideService(FetchHttpClient.RequestInit, {
  redirect: "manual",
});

/** Signs in as a browser would, up to the answer Steam sends back. */
const signInWith = (changes: Record<string, string> = {}) =>
  Effect.gen(function* () {
    const client = yield* HttpClient.HttpClient;
    const started = yield* client.get("/api/auth/steam");
    const cookie = cookiesOf(started.cookies);
    const state = Cookies.parseHeader(cookie).steam_state ?? "";

    return yield* client.execute(
      HttpClientRequest.get(
        `/api/auth/steam/callback?${answerFor(state, changes)}`
      ).pipe(HttpClientRequest.setHeader("cookie", cookie))
    );
  }).pipe(staying);

describe("signing in with Steam", () => {
  it.live("opens a session for the account Steam confirms", () =>
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;
      const finished = yield* signInWith();
      const session = yield* client.execute(
        HttpClientRequest.get("/api/session").pipe(
          HttpClientRequest.setHeader("cookie", cookiesOf(finished.cookies))
        )
      );
      const body = yield* session.json;

      assert.strictEqual(finished.headers.location, "/");
      assert.include(finished.headers["set-cookie"] ?? "", "HttpOnly");
      assert.deepStrictEqual(body, { profileId: player });
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("refuses an answer that is not for this sign-in", () =>
    Effect.gen(function* () {
      const answers = yield* Effect.forEach(
        [
          { state: "another" },
          { "openid.return_to": "https://elsewhere.test/" },
          { "openid.op_endpoint": "https://elsewhere.test/" },
          { "openid.claimed_id": `https://elsewhere.test/id/${player}` },
          { "openid.signed": "signed,op_endpoint" },
          { "openid.mode": "cancel" },
        ],
        (changes) => signInWith(changes)
      );

      for (const answer of answers) {
        assert.strictEqual(answer.headers.location, "/?signIn=Rejected");
      }
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("refuses an answer Steam does not recognise", () =>
    Effect.gen(function* () {
      const finished = yield* signInWith();

      assert.strictEqual(finished.headers.location, "/?signIn=Rejected");
    }).pipe(Effect.scoped, Effect.provide(servedWith(false)))
  );

  it.live("has no session until then, nor after signing out", () =>
    Effect.gen(function* () {
      const client = yield* HttpClient.HttpClient;
      const session = yield* client.get("/api/session");
      const signedOut = yield* client.del("/api/session");

      assert.strictEqual(session.status, 401);
      assert.strictEqual(signedOut.status, 204);
      assert.include(signedOut.headers["set-cookie"] ?? "", "Max-Age=0");
    }).pipe(Effect.scoped, Effect.provide(Served))
  );
});
