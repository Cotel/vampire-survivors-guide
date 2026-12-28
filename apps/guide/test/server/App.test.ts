import type { DatabaseSync } from "node:sqlite";

import * as Domain from "@alchemy.run/domain";
import { NodeHttpServer, NodeWS } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { Array, Effect, Layer, Redacted, Schema, Stream } from "effect";
import { SecureRandom } from "effect/crypto";
import {
  Cookies,
  FetchHttpClient,
  Headers,
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
  HttpServer,
} from "effect/http";
import { Socket } from "effect/socket";

import { Account, Ids } from "#contracts";
import { AchievementSource, GuideApi, sessionClient } from "#domain";

import { AccountsDatabase } from "../../src/server/AccountsDatabase.ts";
import { GuideLive, makeApp } from "../../src/server/App.ts";
import * as Sessions from "../../src/server/Sessions.ts";
import * as SteamOpenId from "../../src/server/SteamOpenId.ts";
import { accountsIn, InMemoryAccounts, openAccounts } from "./accounts.ts";
import { confirmAnswer, fakeSteam, steamAnswer } from "./steam.ts";

const player = Ids.ProfileId.make("76561190000000001");
const stranger = Ids.ProfileId.make("76561190000000002");
const secret = "secret:exdash";
const origin = "https://guide.test";

const Accounts = Sessions.layer({
  origin,
  secret: Redacted.make("a secret only for these tests"),
});

const Achievements = Layer.succeed(AchievementSource, {
  read: () => Effect.succeed({ achieved: ["GARLIC"], tracked: ["GARLIC"] }),
});

/** The whole server over HTTP. */
const servedOn = (Database: Layer.Layer<AccountsDatabase>) => {
  const Steam = Layer.unwrap(
    Effect.map(fakeSteam(confirmAnswer), ({ layer }) =>
      SteamOpenId.layerOrigin(origin).pipe(Layer.provide(layer))
    )
  );
  const Services = Layer.mergeAll(Steam, SecureRandom.layerWebCrypto).pipe(
    Layer.provideMerge(
      GuideLive.pipe(
        Layer.provide([Achievements, Domain.InMemory]),
        Layer.provideMerge(Accounts.pipe(Layer.provide(Database)))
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

const Served = servedOn(InMemoryAccounts);

const servedIn = (database: DatabaseSync) =>
  servedOn(Layer.succeed(AccountsDatabase, accountsIn(database)));

/** As the browser does: live reads over a WebSocket, the rest over HTTP. */
const connect = Effect.fn("App.test.connect")(function* (cookie: string) {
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
            headers: { cookie },
          })
      ),
    ])
  );

  return yield* GuideApi.client.pipe(
    Effect.provide([Protocol, sessionClient(cookie)])
  );
});

const cookiesOf = (cookies: Cookies.Cookies) => Cookies.toCookieHeader(cookies);

/** Another device of that player, with a session of its own. */
const cookieOf = (profileId: Ids.ProfileId, userAgent = "") =>
  Effect.gen(function* () {
    const random = yield* SecureRandom.SecureRandom;
    const sessions = yield* Sessions.Sessions;
    const answerId = yield* random.uuidV4();
    const cookies = yield* sessions.open({
      answer: { answerId, profileId },
      headers: Headers.fromInput({ "user-agent": userAgent }),
    });

    return cookiesOf(cookies);
  });

const clientOf = (profileId: Ids.ProfileId) =>
  Effect.flatMap(cookieOf(profileId), connect);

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

/** The tests look at each redirect instead of following it. */
const staying = Effect.provideService(FetchHttpClient.RequestInit, {
  redirect: "manual",
});

const get = Effect.fn("App.test.get")(function* (
  address: string,
  cookie: string
) {
  const client = yield* HttpClient.HttpClient;

  return yield* client.execute(
    HttpClientRequest.get(address).pipe(
      HttpClientRequest.setHeader("cookie", cookie)
    )
  );
}, staying);

const remove = Effect.fn("App.test.remove")(function* (
  address: string,
  cookie: string
) {
  const client = yield* HttpClient.HttpClient;

  return yield* client.execute(
    HttpClientRequest.delete(address).pipe(
      HttpClientRequest.setHeader("cookie", cookie)
    )
  );
});

const openSessions = Effect.fn("App.test.openSessions")(function* (
  cookie: string
) {
  const response = yield* get("/api/sessions", cookie);

  return yield* HttpClientResponse.schemaBodyJson(
    Schema.Array(Account.OpenSession)
  )(response);
});

/** What a browser holds when Steam sends it back: its cookie and the address. */
const returnFromSteam = (
  changes: Readonly<Record<string, string>> = {},
  nonce = "abc"
) =>
  Effect.gen(function* () {
    const started = yield* get("/api/auth/steam", "");
    const question = new URL(started.headers.location ?? "");
    const answer = yield* steamAnswer({
      changes,
      nonce,
      profileId: player,
      returnTo: question.searchParams.get("openid.return_to") ?? "",
    });

    return {
      address: `/api/auth/steam/callback?${answer.toString()}`,
      cookie: cookiesOf(started.cookies),
    };
  });

const signInWith = (changes: Readonly<Record<string, string>> = {}) =>
  Effect.flatMap(returnFromSteam(changes), ({ address, cookie }) =>
    get(address, cookie)
  );

describe("signing in with Steam", () => {
  it.live("opens a session for the account Steam confirms", () =>
    Effect.gen(function* () {
      const finished = yield* signInWith();
      const session = yield* get("/api/session", cookiesOf(finished.cookies));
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
          { "openid.response_nonce": "2026-01-01T00:00:00Zold" },
          { "openid.response_nonce": "whenever" },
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
      const { address, cookie } = yield* returnFromSteam();
      const changed = new URL(address, origin);
      changed.searchParams.set("openid.sig", "Zm9yZ2Vk");
      const finished = yield* get(
        `${changed.pathname}${changed.search}`,
        cookie
      );

      assert.strictEqual(finished.headers.location, "/?signIn=Rejected");
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("nobody gets in as another by naming two players", () =>
    Effect.gen(function* () {
      const victim = `https://steamcommunity.com/openid/id/${stranger}`;
      const attacker = `https://steamcommunity.com/openid/id/${player}`;
      const places = yield* Effect.forEach(
        ["openid.", "openid_"],
        Effect.fnUntraced(function* (prefix) {
          const { address, cookie } = yield* returnFromSteam({}, prefix);
          const forged = new URL(address, origin);
          for (const field of ["claimed_id", "identity"]) {
            forged.searchParams.set(`openid.${field}`, victim);
            forged.searchParams.append(`${prefix}${field}`, attacker);
          }
          const finished = yield* get(
            `${forged.pathname}${forged.search}`,
            cookie
          );

          return finished.headers.location;
        })
      );

      assert.deepStrictEqual(places, [
        "/?signIn=Rejected",
        "/?signIn=Rejected",
      ]);
    }).pipe(Effect.scoped, Effect.provide(Served))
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

  it.live("accepts each answer once, even when its copy comes along", () =>
    Effect.gen(function* () {
      const { address, cookie } = yield* returnFromSteam();
      const answers = yield* Effect.all(
        [get(address, cookie), get(address, cookie), get(address, cookie)],
        { concurrency: "unbounded" }
      );
      const later = yield* get(address, cookie);
      const places = Array.map(answers, ({ headers }) => headers.location);

      assert.sameMembers(places, [
        "/",
        "/?signIn=Rejected",
        "/?signIn=Rejected",
      ]);
      assert.strictEqual(later.headers.location, "/?signIn=Rejected");
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("two first sign-ins at once share one account", () =>
    Effect.gen(function* () {
      const returned = yield* Effect.all([
        returnFromSteam({}, "one"),
        returnFromSteam({}, "two"),
      ]);
      const finished = yield* Effect.forEach(
        returned,
        ({ address, cookie }) => get(address, cookie),
        { concurrency: "unbounded" }
      );
      const [first] = finished;
      const sessions = yield* openSessions(cookiesOf(first.cookies));

      assert.deepStrictEqual(
        Array.map(finished, ({ headers }) => headers.location),
        ["/", "/"]
      );
      assert.lengthOf(sessions, 2);
    }).pipe(Effect.scoped, Effect.provide(Served))
  );
});

const chromeOnWindows =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36";

describe("open sessions", () => {
  it.live("lists the devices of the player and nobody else's", () =>
    Effect.gen(function* () {
      const computer = yield* cookieOf(player, chromeOnWindows);
      yield* cookieOf(player);
      yield* cookieOf(stranger);
      const sessions = yield* openSessions(computer);
      const response = yield* get("/api/sessions", computer);
      const text = yield* response.text;
      const token = decodeURIComponent(computer.split("=")[1] ?? "");

      assert.sameDeepMembers(
        Array.map(sessions, ({ device, isCurrent }) => ({ device, isCurrent })),
        [
          { device: "Chrome on Windows", isCurrent: true },
          { device: "Unknown device", isCurrent: false },
        ]
      );
      assert.notInclude(text, token.split(".")[0] ?? token);
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("closing another device stops its next request", () =>
    Effect.gen(function* () {
      const computer = yield* cookieOf(player);
      const phone = yield* cookieOf(player);
      const phoneClient = yield* connect(phone);
      yield* phoneClient.Progress.get(player);
      const sessions = yield* openSessions(phone);
      const { id } = yield* Effect.fromOption(
        Array.findFirst(sessions, ({ isCurrent }) => isCurrent)
      );
      const closed = yield* remove(`/api/sessions?id=${id}`, computer);
      const session = yield* get("/api/session", phone);
      const list = yield* get("/api/sessions", phone);
      const failures = yield* Effect.all([
        Effect.flip(phoneClient.Progress.get(player)),
        Effect.flip(phoneClient.MarkEntries(markSecret)),
      ]);
      const own = yield* get("/api/session", computer);

      assert.strictEqual(closed.status, 204);
      assert.strictEqual(session.status, 401);
      assert.strictEqual(list.status, 401);
      assert.deepStrictEqual(
        Array.map(failures, ({ _tag }) => _tag),
        ["Unauthorized", "Unauthorized"]
      );
      assert.strictEqual(own.status, 200);
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("nobody closes the session of another player", () =>
    Effect.gen(function* () {
      const owner = yield* cookieOf(player);
      const other = yield* cookieOf(stranger);
      const [session] = yield* openSessions(owner);
      const address = `/api/sessions?id=${session?.id}`;
      const refused = yield* remove(address, other);
      const anonymous = yield* remove(address, "");
      const still = yield* get("/api/session", owner);

      assert.strictEqual(refused.status, 404);
      assert.strictEqual(anonymous.status, 401);
      assert.strictEqual(still.status, 200);
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("a copied cookie is worth nothing once its owner signs out", () =>
    Effect.gen(function* () {
      const cookie = yield* cookieOf(player);
      const copied = yield* get("/api/session", cookie);
      const signedOut = yield* remove("/api/session", cookie);
      const after = yield* get("/api/session", cookie);

      assert.strictEqual(copied.status, 200);
      assert.strictEqual(signedOut.status, 204);
      assert.strictEqual(after.status, 401);
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live(
    "one closed while it asks for the list or closes another is refused",
    () => {
      const database = openAccounts();
      const prepare = database.prepare.bind(database);
      let reads = Number.POSITIVE_INFINITY;
      // Between two of the times Better Auth looks for the session.
      database.prepare = (sql) => {
        if (/^select .* from "session"/u.test(sql)) {
          reads -= 1;
          if (reads === 0) {
            database.exec("delete from session");
          }
        }

        return prepare(sql);
      };

      return Effect.gen(function* () {
        const listing = yield* cookieOf(player);
        reads = 2;
        const list = yield* get("/api/sessions", listing);
        const closing = yield* cookieOf(player);
        const [session] = yield* openSessions(closing);
        reads = 3;
        const closed = yield* remove(
          `/api/sessions?id=${session?.id}`,
          closing
        );

        assert.deepStrictEqual([list.status, closed.status], [401, 401]);
      }).pipe(Effect.scoped, Effect.provide(servedIn(database)));
    }
  );

  it.live(
    "one failed read signs nobody out, and a database down is a 500",
    () => {
      const database = openAccounts();
      const prepare = database.prepare.bind(database);
      let reads = 0;
      let failing: readonly number[] = [];
      database.prepare = (sql) => {
        if (/^select .* from "session"/u.test(sql)) {
          reads += 1;
          if (failing.includes(reads)) {
            throw new Error("The database failed");
          }
        }

        return prepare(sql);
      };
      const failAt = (those: readonly number[]) => {
        reads = 0;
        failing = those;
      };

      return Effect.gen(function* () {
        const cookie = yield* cookieOf(player);
        const lists = yield* Effect.forEach(
          [1, 2, 3],
          Effect.fnUntraced(function* (failed) {
            failAt([failed]);
            const { status } = yield* get("/api/sessions", cookie);

            return { didFail: reads > failed, status };
          })
        );
        const closes = yield* Effect.forEach(
          [1, 2, 3],
          Effect.fnUntraced(function* (failed) {
            failAt([]);
            yield* cookieOf(player);
            const sessions = yield* openSessions(cookie);
            const other = yield* Effect.fromOption(
              Array.findFirst(sessions, ({ isCurrent }) => !isCurrent)
            );
            failAt([failed]);
            const { status } = yield* remove(
              `/api/sessions?id=${other.id}`,
              cookie
            );

            return { didFail: reads > failed, status };
          })
        );
        failAt(Array.range(1, 20));
        const down = yield* get("/api/sessions", cookie);

        assert.deepStrictEqual(
          lists,
          Array.makeBy(3, () => ({ didFail: true, status: 200 }))
        );
        assert.deepStrictEqual(
          closes,
          Array.makeBy(3, () => ({ didFail: true, status: 204 }))
        );
        assert.strictEqual(down.status, 500);
      }).pipe(Effect.scoped, Effect.provide(servedIn(database)));
    }
  );

  it.live("an expired one is refused, and the next sign-in deletes it", () => {
    const database = openAccounts();
    const count = (table: string) =>
      database.prepare(`select id from ${table}`).all().length;

    return Effect.gen(function* () {
      const old = yield* cookieOf(player);
      const past = "2026-01-01T00:00:00.000Z";
      database.exec(`update session set expiresAt = '${past}'`);
      database.exec(`update steamAnswer set expiresAt = '${past}'`);
      const refused = yield* get("/api/session", old);
      const kept = yield* cookieOf(stranger);
      const current = yield* get("/api/session", kept);

      assert.deepStrictEqual([refused.status, current.status], [401, 200]);
      assert.deepStrictEqual(
        [count("session"), count("steamAnswer"), count("user")],
        [1, 1, 2]
      );
    }).pipe(Effect.scoped, Effect.provide(servedIn(database)));
  });
});
