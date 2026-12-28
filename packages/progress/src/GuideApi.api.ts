import * as Domain from "@alchemy.run/domain";

import { Guide } from "./Guide.model.ts";

export class GuideApi extends Domain.Api("GuideApi", { model: Guide }) {}
