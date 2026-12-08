export type CompletionDirection = 'up' | 'down';
export type InputCompleter = Readonly<{
  move(direction: CompletionDirection): boolean;
  accept(): boolean;
  refresh(): void;
  clear(): void;
}>;
export type AttachCompleter = (panel: HTMLElement, input: HTMLInputElement) => InputCompleter;

let attachCompleter: AttachCompleter | null = null;
let completerTarget: Readonly<{ panel: HTMLElement; input: HTMLInputElement }> | null = null;
let attached: InputCompleter | null = null;

function connect(): void {
  if (attachCompleter && completerTarget && !attached) attached = attachCompleter(completerTarget.panel, completerTarget.input);
}

export function provideInputCompleter(attach: AttachCompleter): void {
  attachCompleter = attach;
  attached = null;
  connect();
}

export function offerCompleterInput(panel: HTMLElement, input: HTMLInputElement): void {
  completerTarget = { panel, input };
  attached = null;
  connect();
}

export const inputCompleter = (): InputCompleter | null => attached;
