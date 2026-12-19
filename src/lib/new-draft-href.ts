/** Create actions must open a new form instance, even at the same route. */
export function newDraftHref(href: string, draftId = crypto.randomUUID()): string {
  const url = new URL(href, "http://localhost");
  url.searchParams.set("draft", draftId);
  return `${url.pathname}${url.search}${url.hash}`;
}
