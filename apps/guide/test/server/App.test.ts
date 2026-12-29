import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import type { Database } from "@alchemy.run/better-auth";
import * as Domain from "@alchemy.run/domain";
import { NodeHttpServer, NodeWS } from "@effect/platform-node";
import { assert, describe, it } from "@effect/vitest";
import { betterAuth } from "better-auth";
import {
  Array,
  ConfigProvider,
  DateTime,
  Duration,
  Effect,
  Layer,
  Predicate,
  Redacted,
  Stream,
} from "effect";
import { SecureRandom } from "effect/crypto";
import {
  Cookies,
  FetchHttpClient,
  HttpClient,
  HttpClientRequest,
  HttpServer,
} from "effect/http";
import { Socket } from "effect/socket";
import { TestClock } from "effect/testing";

import { AchievementSource, GuideApi, Ids, sessionClient } from "#domain";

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
  secret: Effect.succeed(Redacted.make("a secret only for these tests")),
});

const Achievements = Layer.succeed(AchievementSource, {
  read: () => Effect.succeed({ achieved: ["GARLIC"], tracked: ["GARLIC"] }),
});

const Steam = Layer.unwrap(
  Effect.map(fakeSteam(confirmAnswer), ({ layer }) =>
    SteamOpenId.layerOrigin(origin).pipe(Layer.provide(layer))
  )
);

/** The whole server over HTTP. */
const servedOn = (Accounted: Layer.Layer<Database>) => {
  const Services = GuideLive.pipe(
    Layer.provide([Achievements, Domain.InMemory]),
    Layer.provideMerge(
      Accounts.pipe(
        Layer.provide([Accounted, Steam, SecureRandom.layerWebCrypto])
      )
    )
  );

  return Layer.unwrap(
    Effect.map(makeApp, ({ fetch }) => HttpServer.serve()(fetch))
  ).pipe(
    Layer.provideMerge(NodeHttpServer.layerTest),
    Layer.provide([
      Services,
      ConfigProvider.layer(ConfigProvider.fromUnknown({ APP_ORIGIN: origin })),
    ])
  );
};

const Served = servedOn(InMemoryAccounts);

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

/** The tests look at each redirect instead of following it. */
const staying = Effect.provideService(FetchHttpClient.RequestInit, {
  redirect: "manual",
});

const get = Effect.fn("App.test.get")(function* (
  address: string,
  cookie: string,
  userAgent?: string
) {
  const client = yield* HttpClient.HttpClient;

  return yield* client.execute(
    HttpClientRequest.get(address).pipe(
      HttpClientRequest.setHeaders({ cookie, "user-agent": userAgent ?? "" })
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

/** What a browser holds when Steam sends it back: its cookie and the address. */
const returnFromSteam = Effect.fn("App.test.returnFromSteam")(function* ({
  changes = {},
  nonce = "abc",
  profileId = player,
}: {
  readonly changes?: Readonly<Record<string, string>>;
  readonly nonce?: string;
  readonly profileId?: Ids.ProfileId;
} = {}) {
  const started = yield* get("/api/auth/steam", "");
  const question = new URL(started.headers.location ?? "");
  const answer = yield* steamAnswer({
    changes,
    nonce,
    profileId,
    returnTo: question.searchParams.get("openid.return_to") ?? "",
  });

  return {
    address: `/api/auth/steam/callback?${answer.toString()}`,
    cookie: cookiesOf(started.cookies),
  };
});

/** Another device of that player, with a session of its own. */
const cookieOf = Effect.fn("App.test.cookieOf")(function* (
  profileId: Ids.ProfileId,
  userAgent?: string
) {
  const { address, cookie } = yield* returnFromSteam({
    nonce: randomUUID(),
    profileId,
  });
  const finished = yield* get(address, cookie, userAgent);

  return cookiesOf(Cookies.remove(finished.cookies, "steam_state"));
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

const signInWith = (changes: Readonly<Record<string, string>> = {}) =>
  Effect.flatMap(returnFromSteam({ changes }), ({ address, cookie }) =>
    get(address, cookie)
  );

describe("signing in with Steam", () => {
  it.live("opens a session for the account Steam confirms", () =>
    Effect.gen(function* () {
      const finished = yield* signInWith();
      const session = yield* get("/api/session", cookiesOf(finished.cookies));
      const body = yield* session.json;

      assert.strictEqual(finished.headers.location, "/");
      assert.deepStrictEqual(
        Array.map(
          Object.values(finished.cookies.cookies),
          ({ name, options }) => ({ name, ...options })
        ),
        [
          {
            httpOnly: true,
            maxAge: Duration.zero,
            name: "steam_state",
            path: "/api/auth/steam",
            sameSite: "lax",
            secure: true,
          },
          {
            httpOnly: true,
            maxAge: Duration.days(30),
            name: "__Secure-better-auth.session_token",
            path: "/",
            sameSite: "strict",
            secure: true,
          },
        ]
      );
      assert.deepStrictEqual(body, { profileId: player });
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("ties the browser to Steam's answer for ten minutes", () =>
    Effect.gen(function* () {
      const started = yield* get("/api/auth/steam", "");

      assert.deepStrictEqual(
        Array.map(
          Object.values(started.cookies.cookies),
          ({ name, options }) => ({ name, ...options })
        ),
        [
          {
            httpOnly: true,
            maxAge: Duration.minutes(10),
            name: "steam_state",
            path: "/api/auth/steam",
            sameSite: "lax",
            secure: true,
          },
        ]
      );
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

  it.live("refuses a good answer in a browser that did not ask for it", () =>
    Effect.gen(function* () {
      const { address, cookie } = yield* returnFromSteam();
      const other = yield* returnFromSteam({ nonce: "other" });
      const without = yield* get(address, "");
      const another = yield* get(address, other.cookie);
      const own = yield* get(address, cookie);

      assert.strictEqual(without.headers.location, "/?signIn=Rejected");
      assert.strictEqual(another.headers.location, "/?signIn=Rejected");
      assert.strictEqual(own.headers.location, "/");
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
          const { address, cookie } = yield* returnFromSteam({ nonce: prefix });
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

  // On the test clock: the answer is dated four minutes ahead.
  it.effect("remembers an answer for as long as its date is good", () =>
    Effect.gen(function* () {
      const now = yield* DateTime.now;
      const ahead = DateTime.formatIso(
        DateTime.addDuration(now, "4 minutes")
      ).slice(0, 19);
      const { address, cookie } = yield* returnFromSteam({
        changes: { "openid.response_nonce": `${ahead}Zabc` },
      });
      const first = yield* get(address, cookie);
      const again = yield* Effect.forEach(
        ["6 minutes", "2 minutes"] as const,
        Effect.fnUntraced(function* (time) {
          yield* TestClock.adjust(time);
          // Each sign-in deletes what expired, also the answers.
          yield* cookieOf(stranger);
          const { headers } = yield* get(address, cookie);

          return headers.location;
        })
      );

      assert.strictEqual(first.headers.location, "/");
      assert.deepStrictEqual(again, ["/?signIn=Rejected", "/?signIn=Rejected"]);
    }).pipe(Effect.scoped, Effect.provide(Served))
  );

  it.live("two first sign-ins at once share one account", () =>
    Effect.gen(function* () {
      const returned = yield* Effect.all([
        returnFromSteam({ nonce: "one" }),
        returnFromSteam({ nonce: "two" }),
      ]);
      const finished = yield* Effect.forEach(
        returned,
        ({ address, cookie }) => get(address, cookie),
        { concurrency: "unbounded" }
      );
      const sessions = yield* Effect.forEach(finished, ({ cookies }) =>
        Effect.flatMap(
          get("/api/session", cookiesOf(cookies)),
          ({ json }) => json
        )
      );

      assert.deepStrictEqual(
        Array.map(finished, ({ headers }) => headers.location),
        ["/", "/"]
      );
      assert.deepStrictEqual(sessions, [
        { profileId: player },
        { profileId: player },
      ]);
    }).pipe(Effect.scoped, Effect.provide(Served))
  );
});

/** Where the browser opens the live view of the progress. */
const liveAddress = Effect.gen(function* () {
  const { address } = yield* HttpServer.HttpServer;
  const read = JSON.stringify({
    id: "1",
    payload: { key: player },
    tag: "Progress.watch",
  });
  const url = new URL("/api/rpc", HttpServer.formatAddress(address));
  url.protocol = "ws:";
  url.searchParams.set("read", read);

  return url.href;
});

/** What a browser gets when a page of that origin asks for the progress. */
const askFrom = Effect.fn("App.test.askFrom")(function* (
  cookie: string,
  page: string | undefined
) {
  const client = yield* HttpClient.HttpClient;
  const headers = { cookie, ...(page !== undefined && { origin: page }) };
  const posted = yield* client.execute(
    HttpClientRequest.post("/api/rpc").pipe(
      HttpClientRequest.setHeaders(headers)
    )
  );
  const address = yield* liveAddress;
  const upgraded = yield* Effect.callback<number>((resume) => {
    const socket = new NodeWS.WebSocket(address, { headers });
    socket.on("open", () => {
      resume(Effect.succeed(101));
    });
    socket.on("unexpected-response", (_request, { statusCode }) => {
      resume(Effect.succeed(statusCode ?? 0));
    });

    return Effect.sync(() => {
      socket.close();
    });
  });

  return { posted: posted.status, upgraded };
});

describe("pages of another origin", () => {
  it.live("get nothing from the Api, not even over a WebSocket", () =>
    Effect.gen(function* () {
      const cookie = yield* cookieOf(player);
      const refused = yield* Effect.forEach(
        [
          "https://elsewhere.test",
          "http://guide.test",
          `${origin}.test`,
          "null",
        ],
        (page) => askFrom(cookie, page)
      );
      const accepted = yield* Effect.forEach([origin, undefined], (page) =>
        askFrom(cookie, page)
      );

      assert.deepStrictEqual(
        refused,
        Array.makeBy(4, () => ({ posted: 403, upgraded: 403 }))
      );
      assert.deepStrictEqual(
        accepted,
        Array.makeBy(2, () => ({ posted: 200, upgraded: 101 }))
      );
    }).pipe(Effect.scoped, Effect.provide(Served))
  );
});

/** Each question to the database that matches fails, until it is restored. */
const failOn = (database: DatabaseSync, matching: RegExp) => {
  const prepare = database.prepare.bind(database);
  database.prepare = (sql) => {
    if (matching.test(sql)) {
      throw new Error("The database failed");
    }

    return prepare(sql);
  };

  return () => {
    database.prepare = prepare;
  };
};

/** Comes back from Steam while those questions to the database fail. */
const signInFailingOn = Effect.fn("App.test.signInFailingOn")(function* (
  matching: RegExp
) {
  const database = yield* openAccounts;
  const finished = yield* Effect.gen(function* () {
    const { address, cookie } = yield* returnFromSteam();
    const restore = failOn(database, matching);
    const answer = yield* get(address, cookie);
    restore();

    return answer;
  }).pipe(Effect.provide(servedOn(accountsIn(database))));

  return {
    // The one Steam's answer is tied to may be there, but never a session.
    cookie: cookiesOf(Cookies.remove(finished.cookies, "steam_state")),
    place: finished.headers.location,
    sessions: database.prepare("select id from session").all().length,
  };
}, Effect.scoped);

describe("signing in while the database fails", () => {
  it.live("nobody gets in, and the app says it is not available", () =>
    Effect.gen(function* () {
      const attempts = yield* Effect.forEach(
        [/./u, /"verification"/u, /"user"/u, /^insert into "session"/u],
        signInFailingOn
      );

      assert.deepStrictEqual(
        attempts,
        Array.makeBy(4, () => ({
          cookie: "",
          place: "/?signIn=Unavailable",
          sessions: 0,
        }))
      );
    })
  );

  it.live("not deleting what expired stops nobody", () =>
    Effect.gen(function* () {
      const attempt = yield* signInFailingOn(/^delete/u);

      assert.strictEqual(attempt.place, "/");
      assert.strictEqual(attempt.sessions, 1);
    })
  );
});

describe("the session", () => {
  it.live("signing out stops its next request, and no other device's", () =>
    Effect.gen(function* () {
      const computer = yield* cookieOf(player);
      const phone = yield* cookieOf(player);
      const phoneClient = yield* connect(phone);
      yield* phoneClient.Progress.get(player);
      const signedOut = yield* remove("/api/session", phone);
      const session = yield* get("/api/session", phone);
      const failures = yield* Effect.all([
        Effect.flip(phoneClient.Progress.get(player)),
        Effect.flip(phoneClient.MarkEntries(markSecret)),
      ]);
      const own = yield* get("/api/session", computer);

      assert.strictEqual(signedOut.status, 204);
      assert.strictEqual(session.status, 401);
      assert.deepStrictEqual(
        Array.map(failures, ({ _tag }) => _tag),
        ["Unauthorized", "Unauthorized"]
      );
      assert.strictEqual(own.status, 200);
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

  it.live("signs out despite one failure, and a database down is a 500", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;
      const prepare = database.prepare.bind(database);
      let uses = 0;
      let failing: readonly number[] = [];
      database.prepare = (sql) => {
        if (sql.includes('"session"')) {
          uses += 1;
          if (failing.includes(uses)) {
            throw new Error("The database failed");
          }
        }

        return prepare(sql);
      };
      const failAt = (those: readonly number[]) => {
        uses = 0;
        failing = those;
      };
      const always = Array.range(1, 50);

      yield* Effect.gen(function* () {
        const signOuts = yield* Effect.forEach(
          Array.range(1, 3),
          Effect.fnUntraced(function* (failed) {
            failAt([]);
            const cookie = yield* cookieOf(player);
            failAt([failed]);
            const { status } = yield* remove("/api/session", cookie);
            const didFail = uses > failed;
            failAt([]);
            const after = yield* get("/api/session", cookie);

            return { after: after.status, didFail, status };
          })
        );
        const cookie = yield* cookieOf(player);
        failAt(always);
        const down = yield* get("/api/session", cookie);
        const signedOut = yield* remove("/api/session", cookie);
        failAt([]);
        const still = yield* get("/api/session", cookie);

        assert.deepStrictEqual(
          signOuts,
          Array.makeBy(3, () => ({ after: 401, didFail: true, status: 204 }))
        );
        assert.strictEqual(down.status, 500);
        assert.strictEqual(signedOut.status, 500);
        assert.isUndefined(signedOut.headers["set-cookie"]);
        assert.strictEqual(still.status, 200);
      }).pipe(Effect.provide(servedOn(accountsIn(database))));
    }).pipe(Effect.scoped)
  );

  it.live("one failure while checking who asks goes unnoticed", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;
      const prepare = database.prepare.bind(database);
      let failures = 0;
      const failOnce = Effect.sync(() => {
        database.prepare = (sql) => {
          if (sql.includes('"session"')) {
            failures += 1;
            database.prepare = prepare;
            throw new Error("The database failed");
          }

          return prepare(sql);
        };
      });

      yield* Effect.gen(function* () {
        const cookie = yield* cookieOf(player);
        const client = yield* connect(cookie);
        yield* failOnce;
        const session = yield* get("/api/session", cookie);
        yield* failOnce;
        yield* client.MarkEntries(markSecret, { consistency: "strong" });
        yield* failOnce;
        const progress = yield* client.Progress.get(player);

        assert.strictEqual(session.status, 200);
        assert.isDefined(progress?.marks[secret]);
        assert.strictEqual(failures, 3);
      }).pipe(Effect.provide(servedOn(accountsIn(database))));
    }).pipe(Effect.scoped)
  );

  it.live("a database that fails while Better Auth starts is asked again", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;
      const prepare = database.prepare.bind(database);

      yield* Effect.gen(function* () {
        const cookie = yield* cookieOf(player);
        let uses = 0;
        database.prepare = (sql) => {
          uses += 1;
          if (uses <= 2) {
            throw new Error("The database failed");
          }

          return prepare(sql);
        };
        const { status } = yield* get("/api/session", cookie);

        assert.strictEqual(status, 200);
        assert.isAbove(uses, 2);
      }).pipe(Effect.provide(servedOn(accountsIn(database))));
    }).pipe(Effect.scoped)
  );

  it.live("one saved by an earlier version is still good", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;
      database.exec(`
        insert into user (id, name, email, emailVerified, createdAt, updatedAt)
        values ('${player}', '', '${player}@steam.invalid', 0, '2026-01-01', '2026-01-01');
        insert into session (id, userId, token, expiresAt, createdAt, updatedAt)
        values ('saved', '${player}', 'saved-token', '9999-01-01T00:00:00.000Z', '2026-01-01', '2026-01-01');
      `);
      // Signed with the secret of these tests.
      const cookie =
        "__Secure-better-auth.session_token=saved-token.CIeqUr%2F2OxiV1FsNQqTsuO4huts96JfQCQXz8rSjuP0%3D";
      const session = yield* get("/api/session", cookie).pipe(
        Effect.provide(servedOn(accountsIn(database)))
      );

      assert.strictEqual(session.status, 200);
    }).pipe(Effect.scoped)
  );

  it.live("one that cannot be deleted is never said to be closed", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;
      const prepare = database.prepare.bind(database);

      yield* Effect.gen(function* () {
        const cookie = yield* cookieOf(player);
        const attempt = Effect.map(
          remove("/api/session", cookie),
          ({ headers, status }) => ({ cookie: headers["set-cookie"], status })
        );
        const restore = failOn(database, /^delete from "session"/u);
        const failed = yield* attempt;
        restore();
        // The database says it went well, and the session stays.
        database.prepare = (sql) =>
          prepare(sql.replace(/^delete from "session" where/u, "$& 1 = 0 and"));
        const ignored = yield* attempt;
        database.prepare = prepare;
        const still = yield* get("/api/session", cookie);

        assert.deepStrictEqual(
          [failed, ignored],
          Array.makeBy(2, () => ({ cookie: undefined, status: 500 }))
        );
        assert.strictEqual(still.status, 200);
      }).pipe(Effect.provide(servedOn(accountsIn(database))));
    }).pipe(Effect.scoped)
  );

  it.live("one that is closed is looked for only once", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;
      const prepare = database.prepare.bind(database);
      let uses = 0;

      yield* Effect.gen(function* () {
        const cookie = yield* cookieOf(player);
        yield* remove("/api/session", cookie);
        database.prepare = (sql) => {
          uses += sql.includes('"session"') ? 1 : 0;

          return prepare(sql);
        };
        const { status } = yield* get("/api/session", cookie);

        assert.strictEqual(status, 401);
        assert.strictEqual(uses, 1);
      }).pipe(Effect.provide(servedOn(accountsIn(database))));
    }).pipe(Effect.scoped)
  );

  it.live("an expired one is refused, and the next sign-in deletes it", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;
      const count = (table: string) =>
        database.prepare(`select id from ${table}`).all().length;

      yield* Effect.gen(function* () {
        const old = yield* cookieOf(player);
        const past = "2026-01-01T00:00:00.000Z";
        database.exec(`update session set expiresAt = '${past}'`);
        database.exec(`update verification set expiresAt = '${past}'`);
        const refused = yield* get("/api/session", old);
        const kept = yield* cookieOf(stranger);
        const current = yield* get("/api/session", kept);

        assert.deepStrictEqual([refused.status, current.status], [401, 200]);
        assert.deepStrictEqual(
          [count("session"), count("verification"), count("user")],
          [1, 1, 2]
        );
      }).pipe(Effect.provide(servedOn(accountsIn(database))));
    }).pipe(Effect.scoped)
  );

  it.live("using one does not make it last longer", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;

      yield* Effect.gen(function* () {
        const cookie = yield* cookieOf(player);
        const now = yield* DateTime.now;
        const soon = DateTime.formatIso(DateTime.addDuration(now, "2 days"));
        database.prepare("update session set expiresAt = ?").run(soon);
        const session = yield* get("/api/session", cookie);
        const row = database.prepare("select expiresAt from session").get();

        assert.strictEqual(session.status, 200);
        assert.isUndefined(session.headers["set-cookie"]);
        assert.strictEqual(row?.expiresAt, soon);
      }).pipe(Effect.provide(servedOn(accountsIn(database))));
    }).pipe(Effect.scoped)
  );

  it.live("closes a live view when it expires", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;

      yield* Effect.gen(function* () {
        const cookie = yield* cookieOf(player);
        const now = yield* DateTime.now;
        const soon = DateTime.addDuration(now, "2 seconds");
        database
          .prepare("update session set expiresAt = ?")
          .run(DateTime.formatIso(soon));
        const address = yield* liveAddress;
        const code = yield* Effect.callback<number>((resume) => {
          const socket = new NodeWS.WebSocket(address, { headers: { cookie } });
          socket.on("close", (reason) => {
            resume(Effect.succeed(reason));
          });

          return Effect.sync(() => {
            socket.close();
          });
        }).pipe(Effect.timeout("10 seconds"));

        // The code that has the browser ask again, and find itself signed out.
        assert.strictEqual(code, 4000);
      }).pipe(Effect.provide(servedOn(accountsIn(database))));
    }).pipe(Effect.scoped)
  );

  it.live("does not keep the address of the player", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;
      yield* Effect.gen(function* () {
        const { address, cookie } = yield* returnFromSteam();
        const client = yield* HttpClient.HttpClient;
        yield* client.execute(
          HttpClientRequest.get(address).pipe(
            HttpClientRequest.setHeaders({
              cookie,
              "x-forwarded-for": "203.0.113.7",
            })
          )
        );
      }).pipe(staying, Effect.provide(servedOn(accountsIn(database))));
      const row = database.prepare("select ipAddress from session").get();

      assert.strictEqual(row?.ipAddress, "");
    }).pipe(Effect.scoped)
  );

  it.live("keeps nothing of what the browser says it is", () =>
    Effect.gen(function* () {
      const database = yield* openAccounts;
      yield* cookieOf(player, "Any browser").pipe(
        Effect.provide(servedOn(accountsIn(database)))
      );
      const row = database.prepare("select userAgent from session").get();

      assert.strictEqual(row?.userAgent, "");
    }).pipe(Effect.scoped)
  );
});

describe("Better Auth's own addresses", () => {
  it.live("are closed, but for the two of the sign-in with Steam", () =>
    Effect.gen(function* () {
      const cookie = yield* cookieOf(player);
      const { api } = betterAuth({});
      // Those without a path are only for the server to call.
      const known = Array.filter(
        Array.map(Object.values(api), ({ path }) => path),
        Predicate.isString
      );
      const paths = Array.dedupe([
        "/ok",
        "/error",
        ...Array.map(known, (path) => path.replaceAll(/:\w+/gu, "any")),
      ]);
      const answers = yield* Effect.forEach(
        Array.cartesian(paths, ["GET", "POST"] as const),
        Effect.fnUntraced(function* ([path, method]: readonly [
          string,
          "GET" | "POST",
        ]) {
          const client = yield* HttpClient.HttpClient;
          const { status } = yield* client.execute(
            HttpClientRequest.make(method)(`/api/auth${path}`).pipe(
              HttpClientRequest.setHeaders({ cookie, origin })
            )
          );

          return { method, path, status };
        })
      );

      assert.include(paths, "/list-sessions");
      assert.include(paths, "/sign-up/email");
      assert.deepStrictEqual(
        Array.filter(answers, ({ status }) => status !== 404),
        []
      );
    }).pipe(Effect.scoped, Effect.provide(Served))
  );
});
