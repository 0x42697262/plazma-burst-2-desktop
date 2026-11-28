export const DOMAIN_TEXT = Object.freeze({
  pastEnd: (offset: number, wanted: number, length: number) => `read past the end: ${wanted} bytes at ${offset} of ${length}`,
  notALog: 'not an ML log: the file does not start with PB2ML',
  newerVersion: (version: number, known: number) => `format version ${version} is newer than this reader (${known})`,
});
