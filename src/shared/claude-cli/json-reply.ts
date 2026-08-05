const JSON_ERROR_TRUNC = 200;

const NOT_FOUND = -1;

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
