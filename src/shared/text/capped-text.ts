const HIGH_SURROGATE_FIRST = 0xd800;
const HIGH_SURROGATE_LAST = 0xdbff;

const wouldSplitAPair = (text: string, limit: number): boolean => {
  const code = text.charCodeAt(limit - 1);

  return code >= HIGH_SURROGATE_FIRST && code <= HIGH_SURROGATE_LAST;
};

export const cappedTo = (text: string, limit: number): string =>
  text.length <= limit ? text : text.slice(0, wouldSplitAPair(text, limit) ? limit - 1 : limit);
