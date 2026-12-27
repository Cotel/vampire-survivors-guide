import { Array, Option } from "effect";

interface Mark {
  readonly name: string;
  readonly pattern: RegExp;
}

/** In this order: most browsers also claim to be the ones below them. */
const browsers: readonly Mark[] = [
  { name: "Steam", pattern: /Valve Steam/u },
  { name: "Edge", pattern: /Edg(?:e|A|iOS)?\//u },
  { name: "Opera", pattern: /OPR\//u },
  { name: "Samsung Internet", pattern: /SamsungBrowser\//u },
  { name: "Firefox", pattern: /(?:Firefox|FxiOS)\//u },
  { name: "Chrome", pattern: /(?:Chrome|CriOS)\//u },
  { name: "Safari", pattern: /Safari\//u },
];

/** Android also says Linux, and an iPhone also says Mac OS X. */
const systems: readonly Mark[] = [
  { name: "iPhone", pattern: /iPhone/u },
  { name: "iPad", pattern: /iPad/u },
  { name: "Android", pattern: /Android/u },
  { name: "Windows", pattern: /Windows/u },
  { name: "Mac", pattern: /Mac OS X/u },
  { name: "ChromeOS", pattern: /CrOS/u },
  { name: "Linux", pattern: /Linux/u },
];

const nameIn = (marks: readonly Mark[], userAgent: string) =>
  Option.map(
    Array.findFirst(marks, ({ pattern }) => pattern.test(userAgent)),
    ({ name }) => name
  );

/** What a player calls the device: `Chrome on Windows`. */
export const deviceOf = (userAgent: string): string => {
  const names = Array.getSomes([
    nameIn(browsers, userAgent),
    nameIn(systems, userAgent),
  ]);

  return Array.isReadonlyArrayEmpty(names)
    ? "Unknown device"
    : Array.join(names, " on ");
};
