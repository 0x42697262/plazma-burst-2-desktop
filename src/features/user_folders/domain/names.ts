export const namesToCreate = (isOn: boolean, listed: readonly string[] | undefined): readonly string[] => (isOn ? listed ?? [] : []);
