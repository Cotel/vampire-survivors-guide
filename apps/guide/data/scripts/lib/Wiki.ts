import { Array, pipe, Record } from "effect";

/** Reads the MediaWiki markup of vampire.survivors.wiki. */

export interface Infobox {
  readonly fields: Readonly<Record<string, string>>;
  readonly kind: string;
}

/** Splits a template body on the `|` that are not inside links or templates. */
const splitParameters = (body: string): readonly string[] => {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (let index = 0; index < body.length; index += 1) {
    const pair = body.slice(index, index + 2);
    if (pair === "{{" || pair === "[[") {
      depth += 1;
      current += pair;
      index += 1;
    } else if (pair === "}}" || pair === "]]") {
      depth -= 1;
      current += pair;
      index += 1;
    } else if (body[index] === "|" && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += body[index] ?? "";
    }
  }
  parts.push(current);
  return parts;
};

/** Text between the `{{` at `start` and its matching `}}`. */
const templateBody = (text: string, start: number): string => {
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    const pair = text.slice(index, index + 2);
    if (pair === "{{") {
      depth += 1;
      index += 1;
    } else if (pair === "}}") {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start + 2, index);
      }
      index += 1;
    }
  }
  return text.slice(start + 2);
};

export const infoboxes = (text: string): readonly Infobox[] =>
  pipe(
    [...text.matchAll(/\{\{\s*Infobox (?<kind>[A-Za-z ]+)/gu)],
    Array.map((match) => ({
      fields: pipe(
        splitParameters(templateBody(text, match.index)),
        Array.drop(1),
        Array.filter((part) => part.includes("=")),
        Array.map((part) => {
          const at = part.indexOf("=");
          return [part.slice(0, at).trim(), part.slice(at + 1).trim()] as const;
        }),
        Record.fromEntries
      ),
      kind: (match.groups?.kind ?? "").trim(),
    }))
  );

/** Text without markup. */
export const plain = (text: string): string =>
  text
    .replaceAll(/<ref[^>]*\/>|<ref.*?<\/ref>|<!--.*?-->/gsu, "")
    .replaceAll(/\[\[File:[^\]]*\]\]/gu, "")
    .replaceAll(
      /\{\{(?:[Ss]prite link|[Ss]link|[Ss]tat|[Cc]ost)\|(?<name>[^|}]*)[^}]*\}\}/gu,
      "$<name>"
    )
    .replaceAll(/\{\{[^}]*\}\}/gu, "")
    .replaceAll(/\[\[(?:[^|\]]*\|)?(?<label>[^\]]*)\]\]/gu, "$<label>")
    .replaceAll(/'{2,}/gu, "")
    .replaceAll(/<[^>]*>/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim();

/** Names of the pages linked from a markup fragment, in order. */
export const linked = (text: string): readonly string[] =>
  pipe(
    [
      ...text.matchAll(
        /\[\[(?!File:)(?<page>[^|\]#]+)|\{\{(?:[Ss]prite link|[Ss]link)\|(?<sprite>[^|}]+)/gu
      ),
    ],
    Array.map(({ groups }) => (groups?.page ?? groups?.sprite ?? "").trim())
  );

/** Body of the first `==heading==` that matches. */
export const section = (text: string, heading: string): string =>
  new RegExp(
    `^=+\\s*${heading}\\s*=+\\s*$(?<body>.*?)(?=^==[^=]|$(?![\\s\\S]))`,
    "msu"
  ).exec(text)?.groups?.body ?? "";

/** Rows of every `{| ... |}` table, as raw cells. */
export const tables = (
  text: string
): readonly (readonly (readonly string[])[])[] =>
  pipe(
    [...text.matchAll(/\{\|(?<body>.*?)\n\|\}/gsu)],
    Array.map(({ groups }) =>
      pipe(
        (groups?.body ?? "").split(/\n\|-[^\n]*/u),
        Array.drop(1),
        Array.map((row) =>
          pipe(
            row.split(/\n\|/u),
            Array.drop(1),
            Array.map((cell) => cell.trim())
          )
        ),
        Array.filter(Array.isReadonlyArrayNonEmpty)
      )
    )
  );
