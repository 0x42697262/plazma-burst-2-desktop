export const SEARCH_TEXT = Object.freeze({
  searching: (query: string) => `history search: ${query ? `"${query}"` : 'every line'} (Ctrl+R: older)`,
  noOlder: (query: string) => `history search: no older line${query ? ` with "${query}"` : ''}`,
});
