import { Array } from "effect";

import type { Catalog } from "#contracts";

/** Goals the total leaves out, and why. */
export const ExcludedGoals = ({
  catalog,
  texts,
}: {
  readonly catalog: Pick<Catalog.Catalog, "gaps">;
  readonly texts: readonly string[];
}) => {
  const unverified = Array.filter(
    catalog.gaps,
    ({ blocksCertification }) => blocksCertification === true
  );

  return (
    <>
      {Array.isReadonlyArrayNonEmpty(texts) && (
        <section aria-label="Outside your total" className="panel grey">
          <details>
            <summary>Outside your total ({texts.length})</summary>
            <ul className="plain">
              {Array.map(texts, (text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </details>
        </section>
      )}
      {Array.isReadonlyArrayNonEmpty(unverified) && (
        <section aria-label="Before we can say 100%" className="panel grey">
          <details>
            <summary>
              What we can&apos;t confirm yet ({unverified.length})
            </summary>
            <ul className="plain">
              {Array.map(unverified, ({ description, id }) => (
                <li key={id}>{description}</li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </>
  );
};
