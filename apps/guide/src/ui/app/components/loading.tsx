import { useAtomValue } from "@effect/atom-react";

import { isWaitingAtom } from "#ui/lib/client.ts";

export const Loading = ({ text }: { readonly text: string }) => {
  const isWaiting = useAtomValue(isWaitingAtom);

  return (
    <output className="status">
      {isWaiting ? "We couldn't connect. Retrying…" : text}
    </output>
  );
};
