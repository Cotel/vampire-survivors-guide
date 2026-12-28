/** Nothing to tick here: it would be lost with the run. */
export const DiscardingRun = () => (
  <section aria-label="Run in progress" className="panel slate sheet">
    <h1>Run in progress</h1>
    <output className="status">Discarding this run…</output>
  </section>
);
