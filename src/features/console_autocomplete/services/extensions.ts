import type { Completion } from '../domain/types.ts';

export type Painted = Readonly<{ text: string; color: string }>;
export type ViewControl = Readonly<{
  value(): string;
  atEnd(): boolean;
  current(): Completion | undefined;
  accept(): boolean;
  replace(value: string): void;
  setValue(value: string): void;
  note(text: string | null): void;
}>;
export type ChoiceSource = (value: string) => readonly Completion[];
export type Describer = (choice: Completion) => string | null;
export type Painter = (value: string) => readonly Painted[];
export type KeyAction = (event: KeyboardEvent, control: ViewControl) => boolean;

const choiceSources: ChoiceSource[] = [];
const describers: Describer[] = [];
const painters: Painter[] = [];
const keyActions: KeyAction[] = [];

export const provideChoiceSource = (source: ChoiceSource): void => { choiceSources.push(source); };
export const provideDescriber = (describer: Describer): void => { describers.push(describer); };
export const providePainter = (painter: Painter): void => { painters.push(painter); };
export const provideKeyAction = (action: KeyAction): void => { keyActions.push(action); };

export const extraChoices = (value: string): Completion[] => choiceSources.flatMap((source) => source(value));
export const describe = (choice: Completion): string | null => {
  for (const describer of describers) {
    const description = describer(choice);
    if (description) return description;
  }
  return null;
};
export const painterOf = (): Painter | null => painters[0] ?? null;
export const handledKey = (event: KeyboardEvent, control: ViewControl): boolean => keyActions.some((action) => action(event, control));
