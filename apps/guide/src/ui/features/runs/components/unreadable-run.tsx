import { DiscardRun } from "./discard-run.tsx";

/** A run saved by a version of the app this one cannot read. */
export const UnreadableRun = () => (
  <section aria-label="Run in progress" className="panel slate sheet">
    <h1>Run in progress</h1>
    <p>
      This run was started with another version of the guide and can&apos;t be
      shown here. Reload the page, or discard it to get a new one.
    </p>
    <DiscardRun />
  </section>
);
