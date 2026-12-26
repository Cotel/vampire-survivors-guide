export interface Tagged {
  readonly _tag: string;
}

const texts: Readonly<Record<string, string>> = {
  FileUnreadable:
    "No hemos podido abrir el archivo. Puede que el juego lo haya cambiado: elígelo otra vez.",
  NoFile: "Elige el archivo de la partida guardada.",
  NotASave: "Este archivo no es una partida guardada de Vampire Survivors.",
  RunAlreadyFinished: "Esta run ya se cerró, quizá desde otro dispositivo.",
  RunInProgress:
    "Ya hay otra run empezada. Termínala o descártala antes de empezar una nueva.",
  RunNotActive: "Esta run ya se cerró, quizá desde otro dispositivo.",
  OperationNotFound: "Este cambio es demasiado antiguo para deshacerlo.",
  SaveUnreadable:
    "No hemos podido leer el archivo. Comprueba que es la copia de la partida.",
  SteamProfilePrivate:
    "Tu perfil de Steam oculta los logros. Pon «Detalles de los juegos» en público e inténtalo otra vez.",
  SteamUnavailable:
    "Steam no responde ahora mismo. Tu progreso guardado no ha cambiado.",
};

const connection =
  "No hemos podido conectar. Comprueba tu conexión e inténtalo otra vez.";

export const planning =
  "No hemos podido calcular la próxima run. Inténtalo otra vez.";

/** What to tell the player. Whatever has no text of its own is a lost connection. */
export const textOf = ({ _tag }: Tagged): string => texts[_tag] ?? connection;
