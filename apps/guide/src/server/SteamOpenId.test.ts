import { assert, describe, it } from "@effect/vitest";
import { Array, Effect, Layer } from "effect";

import { Ids } from "#contracts";

import { layerOrigin, SteamOpenId } from "./SteamOpenId.ts";
import { confirmAnswer, fakeSteam, steamAnswer } from "./testing/steam.ts";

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

describe("asking Steam to confirm its answer", () => {
  it.effect("sends the ten fields of the answer and nothing else", () =>
    Effect.gen(function* () {
      const { answer, outcome, requests } = yield* verifyWith(() => {
        // As Steam gave it.
      });
      const expected = new URLSearchParams(answer);
      expected.delete("state");
      expected.set("openid.mode", "check_authentication");
      const body = requests[0]?.body;
      const sent = new URLSearchParams(
        body?._tag === "Uint8Array" ? new TextDecoder().decode(body.body) : ""
      );
      expected.sort();
      sent.sort();

      assert.strictEqual(outcome._tag, "Success");
      assert.lengthOf([...sent.keys()], 10);
      assert.strictEqual(sent.toString(), expected.toString());
    })
  );

  it.effect("does not even ask about one with something added or missing", () =>
    Effect.gen(function* () {
      const attempts = yield* Effect.forEach(
        [
          (answer: URLSearchParams) => {
            answer.append("openid.claimed_id", "https://elsewhere.test/");
          },
          (answer: URLSearchParams) => {
            answer.append("openid_claimed_id", "https://elsewhere.test/");
          },
          (answer: URLSearchParams) => {
            answer.append("openid.ns.sreg", "https://elsewhere.test/");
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
