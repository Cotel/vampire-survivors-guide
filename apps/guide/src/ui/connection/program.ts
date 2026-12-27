import { Atom } from "effect/reactivity";

/**
 * Runs a pure reducer as one atom: read it for the state, write a message to it.
 * `run` is a function because the executor also writes to this atom.
 */
export const makeProgram = <State, Message, Command>({
  initial,
  run,
  update,
}: {
  readonly initial: State;
  readonly run: () => Atom.Writable<unknown, Command>;
  readonly update: (
    state: State,
    message: Message
  ) => readonly [State, readonly Command[]];
}): Atom.Writable<State, Message> => {
  const program: Atom.Writable<State, Message> = Atom.keepAlive(
    Atom.writable<State, Message>(
      () => initial,
      (context, message) => {
        const [nextState, commands] = update(context.get(program), message);
        context.setSelf(nextState);
        for (const command of commands) {
          context.set(run(), command);
        }
      }
    )
  );

  return program;
};
