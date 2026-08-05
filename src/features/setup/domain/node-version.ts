export const MIN_NODE_MAJOR = 24;

export function isNodeSupported(version: string): boolean {
  return Number(version.split(".")[0]) >= MIN_NODE_MAJOR;
}
