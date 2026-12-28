import { assert, describe, it } from "@effect/vitest";
import { Array, Effect, Layer, Logger, Result } from "effect";
import type { HttpClientRequest } from "effect/http";

import { Ids } from "#contracts";

import { layerOrigin, SteamOpenId } from "../../src/server/SteamOpenId.ts";
import { confirmAnswer, fakeSteam, steamAnswer } from "./steam.ts";

const player = Ids.ProfileId.make("76561190000000001");
const origin = "https://guide.test";
const state = "state";

const verifyWith = Effect.fnUntraced(function* (
  change: (answer: URLSearchParams) => void
) {
  const steam = yield* fakeSteam(confirmAnswer);
  const answer = yield* steamAnswer({
    nonce: "abc",
    profileId: player,
    returnTo: `${origin}/api/auth/steam/callback?state=${state}`,
  });
  change(answer);
  const outcome = yield* Effect.flatMap(SteamOpenId, ({ verify }) =>
    verify({ answer, state })
  ).pipe(
    Effect.provide(layerOrigin(origin).pipe(Layer.provide(steam.layer))),
    Effect.result
  );
  const requests = yield* steam.requests;

  return { answer, outcome, requests };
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
      const { answer, outcome, requests } = yield* verifyWith(() => {
        // As Steam gave it.
      });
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
      const { outcome, requests } = yield* verifyWith((answer) => {
        const other = "https://steamcommunity.com/openid/id/76561190000000002";
        answer.append("openid_claimed_id", other);
        answer.append("openid.ns.sreg", "hidden");
        answer.append(`line\n${"x".repeat(100)}`, "hidden");
        for (const name of ["a", "b", "c", "d"]) {
          answer.append(name, "hidden");
        }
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
          verifyWith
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
});
