let depth = 0;

export function asTool<T>(run: () => T): T {
  depth++;
  try {
    return run();
  } finally {
    depth--;
  }
}

export const asToolHandler = <Arguments extends unknown[]>(handler: (...args: Arguments) => void) => (...args: Arguments): void => {
  asTool(() => { handler(...args); });
};

export const isToolTime = (): boolean => depth > 0;
