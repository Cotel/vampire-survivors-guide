import { assert, describe, it } from "@effect/vitest";
import { Array, DateTime, Effect, Layer, Logger, Result } from "effect";
import type { Duration } from "effect";
import type { HttpClientRequest } from "effect/http";

import { Ids } from "#contracts";

import { layerOrigin, SteamOpenId } from "../../src/server/SteamOpenId.ts";
import { confirmAnswer, fakeSteam, steamAnswer } from "./steam.ts";

const player = Ids.ProfileId.make("76561190000000001");
const origin = "https://guide.test";
const state = "state";

interface Attempt {
  /** Made after Steam signed, as somebody on the way would. */
  readonly change?: (answer: URLSearchParams) => void;
  /** Made before, so Steam itself would confirm them. */
  readonly changes?: Readonly<Record<string, string>>;
  readonly confirm?: typeof confirmAnswer;
}

const verifyWith = Effect.fnUntraced(function* ({
  change,
  changes = {},
  confirm = confirmAnswer,
}: Attempt) {
  const steam = yield* fakeSteam(confirm);
  const answer = yield* steamAnswer({
    changes,
    nonce: "abc",
    profileId: player,
    returnTo: `${origin}/api/auth/steam/callback?state=${state}`,
  });
  change?.(answer);
  const outcome = yield* Effect.flatMap(SteamOpenId, ({ verify }) =>
    verify({ answer, state })
  ).pipe(
    Effect.provide(layerOrigin(origin).pipe(Layer.provide(steam.layer))),
    Effect.result
  );
  const requests = yield* steam.requests;

  return { answer, outcome, requests };
});

const failureOf = ({
  outcome,
  requests,
}: Effect.Success<ReturnType<typeof verifyWith>>) => ({
  asked: requests.length,
  failure: Result.match(outcome, {
    onFailure: ({ _tag }) => _tag,
    onSuccess: () => "none",
  }),
});

const SIGNED = [
  "op_endpoint",
  "claimed_id",
  "identity",
  "return_to",
  "response_nonce",
  "assoc_handle",
];

const claiming = (claimedId: string) => ({
  "openid.claimed_id": claimedId,
  "openid.identity": claimedId,
});

const datedIn = (distance: Duration.Input) =>
  Effect.map(DateTime.now, (now) => {
    const at = DateTime.addDuration(now, distance);
    const second = DateTime.formatIso(at).slice(0, 19);

    return { "openid.response_nonce": `${second}Zabc` };
  });

const sentIn = (requests: readonly HttpClientRequest.HttpClientRequest[]) => {
  const body = requests[0]?.body;

  return new URLSearchParams(
    body?._tag === "Uint8Array" ? new TextDecoder().decode(body.body) : ""
  );
};

describe("asking Steam to confirm its answer", () => {
  it.effect("sends the ten fields of the answer and nothing else", () =>
    Effect.gen(function* () {
      const { answer, outcome, requests } = yield* verifyWith({});
      const expected = new URLSearchParams(answer);
      expected.delete("state");
      expected.set("openid.mode", "check_authentication");
      const sent = sentIn(requests);
      expected.sort();
      sent.sort();

      assert.strictEqual(outcome._tag, "Success");
      assert.lengthOf([...sent.keys()], 10);
      assert.strictEqual(sent.toString(), expected.toString());
    })
  );

  it.effect("ignores what it does not know, and logs only its name", () =>
    Effect.gen(function* () {
      const logged: unknown[] = [];
      const Logs = Logger.layer([
        Logger.make(({ message }) => {
          logged.push(message);
        }),
      ]);
      const { outcome, requests } = yield* verifyWith({
        change: (answer) => {
          const other =
            "https://steamcommunity.com/openid/id/76561190000000002";
          answer.append("openid_claimed_id", other);
          answer.append("openid.ns.sreg", "hidden");
          answer.append(`line\n${"x".repeat(100)}`, "hidden");
          for (const name of ["a", "b", "c", "d"]) {
            answer.append(name, "hidden");
          }
        },
      }).pipe(Effect.provide(Logs));
      const profile = Result.map(outcome, ({ profileId }) => profileId);

      assert.deepStrictEqual(profile, Result.succeed(player));
      assert.lengthOf([...sentIn(requests).keys()], 10);
      assert.deepStrictEqual(logged, [
        [
          "Steam answered with unknown fields",
          [
            "openid_claimed_id",
            "openid.ns.sreg",
            `line?${"x".repeat(35)}`,
            "a",
            "b",
          ],
        ],
      ]);
    })
  );

  it.effect(
    "does not even ask about one with something repeated or missing",
    () =>
      Effect.gen(function* () {
        const attempts = yield* Effect.forEach(
          [
            (answer: URLSearchParams) => {
              answer.append("openid.claimed_id", "https://elsewhere.test/");
            },
            (answer: URLSearchParams) => {
              answer.append("openid.sig", "Zm9yZ2Vk");
            },
            (answer: URLSearchParams) => {
              answer.delete("openid.assoc_handle");
            },
            (answer: URLSearchParams) => {
              answer.append("state", state);
            },
            (answer: URLSearchParams) => {
              answer.delete("openid.sig");
              answer.append("openid.sreg", "x");
            },
            (answer: URLSearchParams) => {
              answer.set(
                "openid.signed",
                `${answer.get("openid.signed")},sreg.email`
              );
            },
          ],
          (change) => verifyWith({ change })
        );

        assert.deepStrictEqual(
          Array.map(attempts, ({ outcome, requests }) => ({
            asked: requests.length,
            tag: outcome._tag,
          })),
          Array.makeBy(6, () => ({ asked: 0, tag: "Failure" as const }))
        );
      })
  );

  it.effect("does not ask about one that leaves something unsigned", () =>
    Effect.gen(function* () {
      const attempts = yield* Effect.forEach(SIGNED, (missing) =>
        verifyWith({
          changes: {
            "openid.signed": Array.join(
              ["signed", ...Array.filter(SIGNED, (field) => field !== missing)],
              ","
            ),
          },
        })
      );

      assert.deepStrictEqual(
        Array.map(attempts, failureOf),
        Array.map(SIGNED, () => ({ asked: 0, failure: "SignInRejected" }))
      );
    })
  );

  it.effect("does not ask about one that names nobody clearly", () =>
    Effect.gen(function* () {
      const real = `https://steamcommunity.com/openid/id/${player}`;
      const attempts = yield* Effect.forEach(
        [
          { "openid.ns": "http://openid.net/signon/1.1" },
          {
            "openid.identity":
              "https://steamcommunity.com/openid/id/76561190000000002",
          },
          claiming(`https://elsewhere.test/?${real}`),
          claiming(`${real}0`),
          claiming(`${real}/elsewhere`),
        ],
        (changes) => verifyWith({ changes })
      );

      assert.deepStrictEqual(
        Array.map(attempts, failureOf),
        Array.makeBy(5, () => ({ asked: 0, failure: "SignInRejected" }))
      );
    })
  );

  it.effect("asks only about those dated five minutes around now", () =>
    Effect.gen(function* () {
      const outcomes = yield* Effect.forEach(
        ["-301 seconds", "-300 seconds", "300 seconds", "301 seconds"] as const,
        Effect.fnUntraced(function* (distance) {
          const changes = yield* datedIn(distance);
          const attempt = yield* verifyWith({ changes });

          return failureOf(attempt);
        })
      );
      const refused = { asked: 0, failure: "SignInRejected" };
      const accepted = { asked: 1, failure: "none" };

      assert.deepStrictEqual(outcomes, [refused, accepted, accepted, refused]);
    })
  );
});

describe("what Steam says of its answer", () => {
  it.effect("counts only when it says that one is valid", () =>
    Effect.gen(function* () {
      const attempts = yield* Effect.forEach(
        ["is_valid:false\nother:true\n", "not_is_valid:true\n", ""],
        (text) => verifyWith({ confirm: () => new Response(text) })
      );

      assert.deepStrictEqual(
        Array.map(attempts, failureOf),
        Array.makeBy(3, () => ({ asked: 1, failure: "SignInRejected" }))
      );
    })
  );

  it.effect("does not count when Steam fails, whatever it says", () =>
    Effect.gen(function* () {
      const attempts = yield* Effect.forEach([403, 500, 503], (status) =>
        verifyWith({
          confirm: () => new Response("is_valid:true\n", { status }),
        })
      );

      assert.deepStrictEqual(
        Array.map(attempts, failureOf),
        Array.makeBy(3, () => ({ asked: 1, failure: "SignInUnavailable" }))
      );
    })
  );
});
