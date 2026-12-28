import { useAtomSet } from "@effect/atom-react";

import type { Progress } from "#api";
import type { Catalog } from "#catalog";
import { importAtom } from "#ui/features/import/stores/import-atom.ts";
import * as Import from "#ui/features/import/stores/import.ts";
import { ProfileScreen } from "#ui/features/profile/components/profile-screen.tsx";

import * as View from "../stores/view.ts";

export const ProfileRoute = ({
  catalog,
  setup,
}: {
  readonly catalog: Catalog.Catalog;
  readonly setup: Progress.Setup | null;
}) => {
  const startImport = useAtomSet(importAtom);

  return (
    <ProfileScreen
      catalog={catalog}
      onFirstSetup={() => {
        // Decision 13: the first time, what Steam knows comes in by itself.
        startImport(Import.Message.RequestedImport({ source: "steam" }));
        View.open("Import");
      }}
      setup={setup}
    />
  );
};
