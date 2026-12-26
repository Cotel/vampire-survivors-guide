import { Array, Option } from "effect";
import { Atom } from "effect/reactivity";

export type View = "Run" | "Progress" | "Import" | "Profile";

interface Place {
  readonly address: string;
  readonly title: string;
  readonly view: View;
}

export const places: readonly Place[] = [
  { address: "#run", title: "Run", view: "Run" },
  { address: "#progress", title: "Progress", view: "Progress" },
  { address: "#import", title: "Import", view: "Import" },
  { address: "#profile", title: "Profile", view: "Profile" },
];

const currentView = (): View =>
  Option.match(
    Array.findFirst(places, ({ address }) => address === window.location.hash),
    { onNone: () => "Run", onSome: ({ view }) => view }
  );

/** It lives in the address, so the phone's back button works. */
export const viewAtom = Atom.make((get): View => {
  const refresh = () => {
    get.setSelf(currentView());
  };
  window.addEventListener("hashchange", refresh);
  get.addFinalizer(() => {
    window.removeEventListener("hashchange", refresh);
  });

  return currentView();
});

export const open = (view: View): void => {
  window.location.hash = view.toLowerCase();
};
