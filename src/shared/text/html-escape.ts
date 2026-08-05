// The one place text is turned into markup, so a name carrying an angle bracket
// cannot reach a document as a tag. `&` goes first: escaping it after `<` would
// re-escape the ampersand the `&lt;` just introduced.
export function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
