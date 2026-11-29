export const PLAN_TEXT = Object.freeze({
  badSlot: (word: string) => `"${word}" is not a weapon slot: use 1 to 9`,
  slotTwice: (slot: number) => `slot ${slot} is listed twice`,
});
