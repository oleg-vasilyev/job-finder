// One posting must not be able to bloat the database, and three collectors
// write the same column, so the cap is one decision rather than three.
export const DESCRIPTION_CHARS = 8000;
