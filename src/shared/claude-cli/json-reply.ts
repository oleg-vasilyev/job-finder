// How much of a malformed reply to include in a thrown message.
const JSON_ERROR_TRUNC = 200;

// What String.search() returns when the reply holds no JSON at all.
const NOT_FOUND = -1;

// A model asked for JSON often wraps it in a fenced block and a sentence of
// prose either side. Strip the fence, then start at the first bracket — pure,
// so the shapes a model actually produces can be listed in a spec.
//
// The prefix replacement used to run through a callback that returned the match
// unchanged unless the reply contained a fence. That branch could never be
// taken: the pattern requires a fence to match at all, so by the time the
// callback ran the answer was always yes.
export function parseJsonReply(reply: string): unknown {
  const cleaned = reply
    .replace(/^[\s\S]*?```(?:json)?\s*\n?/, "")
    .replace(/```[\s\S]*$/, "")
    .trim();
  const start = cleaned.search(/[[{]/);
  if (start === NOT_FOUND) {
    throw new Error(`no JSON found in reply: ${reply.slice(0, JSON_ERROR_TRUNC)}`);
  }

  return JSON.parse(cleaned.slice(start));
}
