import { useAtomMount, useAtomSet, useAtomValue } from "@effect/atom-react";
import { Array, Option } from "effect";
import { AsyncResult } from "effect/reactivity";

import type { Catalog } from "#contracts";

import {
  accountAtom,
  catalogAtom,
  configureProfileAtom,
  liveProgressAtom,
  sessionAtom,
  signOutAtom,
} from "./connection/index.ts";

const nameOf = ({ entities }: Catalog.Catalog, id: string) =>
  Option.match(
    Array.findFirst(entities, (entity) => entity.id === id),
    { onNone: () => id, onSome: ({ name, nameEs }) => nameEs ?? name }
  );

const NextRun = ({ catalog }: { readonly catalog: Catalog.Catalog }) => {
  const { maybePlan, maybeProgress } = useAtomValue(sessionAtom);
  const configure = useAtomSet(configureProfileAtom);
  const maybeRun = Option.flatMap(maybePlan, ({ run }) =>
    Option.fromNullishOr(run)
  );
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

  if (Option.isNone(maybeRun)) {
    return <p>Calculando la próxima run…</p>;
  }

  const { character, goals, stage } = maybeRun.value;

  return (
    <section aria-label="Próxima run">
      <h2>
        {nameOf(catalog, character)} en {nameOf(catalog, stage)}
      </h2>
      <ul>
        {Array.map(goals, ({ id }) => (
          <li key={id}>{id}</li>
        ))}
      </ul>
    </section>
  );
};

const SignedIn = () => {
  useAtomMount(liveProgressAtom);
  const catalog = useAtomValue(catalogAtom);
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
      {AsyncResult.isSuccess(catalog) ? (
        <NextRun catalog={catalog.value} />
      ) : (
        <p>Cargando la guía…</p>
      )}
    </>
  );
};

const Content = () => {
  const account = useAtomValue(accountAtom);

  return AsyncResult.match(account, {
    onFailure: () => <p>No hemos podido conectar.</p>,
    onInitial: () => <p>Cargando…</p>,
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
