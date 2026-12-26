import { describe, expect, it } from "vitest";

import type { Planner } from "#contracts";

import { makePlannerClient } from "./client.ts";
import type { PlannerWorker } from "./client.ts";
import { entity, goal, makeCatalog, makeRequest } from "./fixture.ts";
import { makePlanner } from "./plan.ts";

const catalog = makeCatalog(
  [entity("character:antonio"), entity("stage:forest")],
  [goal("one", { run: {} })]
);
const plan = makePlanner(catalog)(makeRequest());

/** A worker that answers only when told to. */
const makeFake = () => {
  const target = new EventTarget();
  const sent: Planner.WorkerRequest[] = [];
  const worker: PlannerWorker = {
    addEventListener: target.addEventListener.bind(target),
    postMessage: (message: Planner.WorkerRequest) => {
      sent.push(message);
    },
    terminate: () => {
      sent.length = 0;
    },
  };
  const answer = (requestId: number) => {
    target.dispatchEvent(
      new MessageEvent("message", {
        data: { plan, requestId, type: "planned" },
      })
    );
  };
  const requests = () =>
    sent.flatMap((message) =>
      message.type === "plan" ? [message.requestId] : []
    );
  return { answer, requests, worker };
};

describe("cliente del worker", () => {
  it("solo entrega la respuesta a la última petición", () => {
    const fake = makeFake();
    const received: (number | null)[] = [];
    const client = makePlannerClient(
      catalog,
      ({ requestId }) => {
        received.push(requestId);
      },
      fake.worker
    );
    client.plan(1, makeRequest());
    client.plan(2, makeRequest());
    client.plan(3, makeRequest());

    // The second never leaves: the third replaced it while the first ran.
    expect(fake.requests()).toStrictEqual([1]);

    fake.answer(1);

    expect(fake.requests()).toStrictEqual([1, 3]);
    expect(received).toStrictEqual([]);

    fake.answer(3);

    expect(received).toStrictEqual([3]);
  });
});
