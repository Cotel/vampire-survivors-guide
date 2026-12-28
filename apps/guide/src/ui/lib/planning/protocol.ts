import { Schema } from "effect";

import { Catalog } from "#catalog";
import { Planner } from "#planner/schema";

/**
 * Send `load` once, then one `plan` at a time: the search is synchronous, so the
 * worker reads nothing else until it answers.
 */
export const Request = Schema.Union([
  Schema.Struct({ type: Schema.Literal("load"), catalog: Catalog.Catalog }),
  Schema.Struct({
    type: Schema.Literal("plan"),
    requestId: Schema.Finite,
    request: Planner.PlanRequest,
  }),
]).pipe(Schema.toTaggedUnion("type"));
export type Request = typeof Request.Type;

export const Response = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("planned"),
    requestId: Schema.Finite,
    plan: Planner.Plan,
  }),
  Schema.Struct({
    type: Schema.Literal("failed"),
    /** Null when the worker could not read which request it was. */
    requestId: Schema.NullOr(Schema.Finite),
    message: Schema.String,
  }),
]).pipe(Schema.toTaggedUnion("type"));
export type Response = typeof Response.Type;
