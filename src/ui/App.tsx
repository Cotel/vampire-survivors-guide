import { useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import type { Catalog, Planner } from "#contracts";

import {
  accountAtom,
  catalogAtom,
  configureProfileAtom,
  importAtom,
  isWaitingAtom,
  liveProgressAtom,
  saveFileAtom,
  sessionAtom,
  signOutAtom,
} from "./connection/index.ts";
import {
  Excluded,
  Import,
  Lookup,
  Pending,
  Question,
  Session,
  Step,
} from "./state/index.ts";

const nameOf = (catalog: Catalog.Catalog, id: string) =>
  Option.match(Lookup.findEntity(catalog, id), {
    onNone: () => id,
    onSome: Lookup.nameOf,
  });

const ImportSave = () => {
  const state = useAtomValue(importAtom);
  const send = useAtomSet(importAtom);
  const chooseFile = useAtomSet(saveFileAtom);

  return (
    <section aria-label="Importar partida">
      <label>
        Partida guardada
        <input
          onChange={({ currentTarget }) => {
            chooseFile(Option.fromNullishOr(currentTarget.files?.[0]));
            send(Import.Message.RequestedImport({ source: "save" }));
          }}
          type="file"
        />
      </label>
      {Import.Import.$is("Reviewing")(state) && (
        <button
          disabled={!Import.hasChanges(state)}
          onClick={() => {
            send(Import.Message.ConfirmedImport());
          }}
          type="button"
        >
          Guardar cambios
        </button>
      )}
      {Import.Import.$is("Applied")(state) && <p>Partida importada.</p>}
      {Import.Import.$is("Failed")(state) && <p role="alert">{state.reason}</p>}
    </section>
  );
};

const Goal = ({ isHidden, objective }: Pending.PendingGoal) => {
  const content = (
    <>
      {Lookup.nameOf(objective)}
      {Array.map(objective.verification.gaps, (gap) => (
        <p key={gap}>Sin confirmar: {gap}</p>
      ))}
    </>
  );

  return (
    <li>
      {isHidden ? (
        <details>
          <summary>Secreto oculto</summary>
          {content}
        </details>
      ) : (
        content
      )}
    </li>
  );
};

interface PlanProps {
  readonly catalog: Catalog.Catalog;
  readonly plan: Planner.Plan;
}

const Goals = ({
  catalog,
  ids,
  plan,
  title,
}: PlanProps & {
  readonly ids: readonly string[];
  readonly title: string;
}) => {
  const goals = Array.getSomes(
    Array.map(ids, (id) => Pending.findPendingGoal(catalog, plan, id))
  );

  const steps = Array.getSomes(Array.map(ids, (id) => Step.find(catalog, id)));

  return (
    Array.isReadonlyArrayNonEmpty([...goals, ...steps]) && (
      <section aria-label={title}>
        <h3>{title}</h3>
        <ul>
          {Array.map(goals, (goal) => (
            <Goal key={goal.objective.id} {...goal} />
          ))}
          {Array.map(steps, (step) => (
            <li key={step.id}>{Step.textOf(step)}</li>
          ))}
        </ul>
      </section>
    )
  );
};

const runNotices: Readonly<Record<Planner.Run["kind"], string | null>> = {
  complete: null,
  luck: "Esta run depende de la suerte: puede que no consigas nada.",
  partial:
    "Esta run intenta objetivos con algo sin confirmar: puede que no se completen.",
  progress: "Esta run no completa objetivos: acerca los que se acumulan.",
};

const RunView = ({
  catalog,
  plan,
  run,
}: PlanProps & { readonly run: Planner.Run }) => {
  const notice = runNotices[run.kind];

  return (
    <section aria-label="Próxima run">
      <h2>
        {nameOf(catalog, run.character)} en {nameOf(catalog, run.stage)}
      </h2>
      {notice !== null && <p role="note">{notice}</p>}
      <Goals
        catalog={catalog}
        ids={Array.map(run.goals, ({ id }) => id)}
        plan={plan}
        title="Objetivos"
      />
      <Goals
        catalog={catalog}
        ids={Array.map(run.extras, ({ id }) => id)}
        plan={plan}
        title="Extras, sin garantía"
      />
    </section>
  );
};

const QuestionCard = ({
  fact,
  text,
}: {
  readonly fact: string;
  readonly text: string;
}) => {
  const send = useAtomSet(sessionAtom);

  return (
    <section aria-label="Pregunta">
      <p>{text}</p>
      <button
        onClick={() => {
          send(Session.Message.AnsweredQuestion({ factId: fact, owned: true }));
        }}
        type="button"
      >
        Sí
      </button>
      <button
        onClick={() => {
          send(
            Session.Message.AnsweredQuestion({ factId: fact, owned: false })
          );
        }}
        type="button"
      >
        No
      </button>
      <button
        onClick={() => {
          send(Session.Message.SkippedQuestion({ factId: fact }));
        }}
        type="button"
      >
        No lo sé
      </button>
    </section>
  );
};

const PlanView = ({ catalog, plan }: PlanProps) => {
  const unconfirmed = Pending.withGaps(catalog, plan);
  const question = Option.getOrNull(
    Option.flatMap(Option.fromNullishOr(plan.question), ({ fact }) =>
      Option.map(Question.textOf(catalog, fact), (text) => ({ fact, text }))
    )
  );

  return (
    <>
      {question !== null && <QuestionCard {...question} />}
      {plan.run === null ? (
        <p>Ahora mismo no hay ninguna run que proponerte.</p>
      ) : (
        <RunView catalog={catalog} plan={plan} run={plan.run} />
      )}
      <Goals
        catalog={catalog}
        ids={Array.map(plan.menu, ({ goal }) => goal)}
        plan={plan}
        title="Desde el menú"
      />
      <Goals
        catalog={catalog}
        ids={Array.map(unconfirmed, ({ objective }) => objective.id)}
        plan={plan}
        title={`Pendientes con algo sin confirmar (${unconfirmed.length})`}
      />
      {Array.isReadonlyArrayNonEmpty(plan.excluded) && (
        <section aria-label="Fuera de tu total">
          <h3>Fuera de tu total</h3>
          <ul>
            {Array.map(plan.excluded, (excluded) => (
              <li key={excluded.goal}>{Excluded.textOf(catalog, excluded)}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
};

const NextRun = ({ catalog }: { readonly catalog: Catalog.Catalog }) => {
  const { maybePlan, maybeProgress } = useAtomValue(sessionAtom);
  const configure = useAtomSet(configureProfileAtom);

  if (Option.exists(maybeProgress, ({ setup }) => setup === null)) {
    return (
      <button
        onClick={() => {
          configure({
            dlcs: [],
            gameVersion: catalog.gameVersion,
            platform: "steam",
          });
        }}
        type="button"
      >
        Solo tengo el juego base
      </button>
    );
  }

  if (Option.isNone(maybePlan)) {
    return <p>Calculando la próxima run…</p>;
  }

  return <PlanView catalog={catalog} plan={maybePlan.value} />;
};

const Loading = ({ text }: { readonly text: string }) => {
  const isWaiting = useAtomValue(isWaitingAtom);

  return (
    <output>
      {isWaiting ? "No hemos podido conectar. Reintentando…" : text}
    </output>
  );
};

const Guide = () => {
  const catalog = useAtomValue(catalogAtom);

  if (AsyncResult.isSuccess(catalog)) {
    return (
      <>
        <NextRun catalog={catalog.value} />
        <ImportSave />
      </>
    );
  }

  return AsyncResult.isFailure(catalog) ? (
    <p role="alert">
      No hemos podido cargar la guía. Recarga la página para intentarlo otra
      vez.
    </p>
  ) : (
    <Loading text="Cargando la guía…" />
  );
};

const SignedIn = () => {
  useAtomMount(liveProgressAtom);
  const signOut = useAtomSet(signOutAtom);

  return (
    <>
      <button
        onClick={() => {
          signOut();
        }}
        type="button"
      >
        Salir
      </button>
      <Guide />
    </>
  );
};

const Content = () => {
  const account = useAtomValue(accountAtom);

  return AsyncResult.match(account, {
    onFailure: () => <p>No hemos podido conectar.</p>,
    onInitial: () => <Loading text="Cargando…" />,
    onSuccess: ({ value }) =>
      Option.isSome(value) ? (
        <SignedIn />
      ) : (
        <a href="/api/auth/steam">Entrar con Steam</a>
      ),
  });
};

export const App = () => (
  <main>
    <h1>Guía de Vampire Survivors</h1>
    <Content />
  </main>
);
