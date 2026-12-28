/** `count(1, "goal")` is "1 goal"; `count(2, "goal")` is "2 goals". */
export const count = (
  amount: number,
  noun: string,
  plural = `${noun}s`
): string => `${amount.toLocaleString("en")} ${amount === 1 ? noun : plural}`;
