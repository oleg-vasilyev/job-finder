import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";
import { rootDir } from "#shared/config/env.ts";


const PROFILE_PATH = resolve(rootDir, "profile", "profile.yaml");

// Injected verbatim into the scoring, CV and form-answer prompts, so it is the
// raw text rather than the parsed tree. A prompt built without a profile would
// score against nothing, which is why this one refuses instead of falling back.
export function requireProfileText(): string {
  return readFileSync(PROFILE_PATH, "utf8");
}

// The same file as a tree, for the parts read field by field — the CV's
// identity block. Refuses for the same reason as the text above.
export function requireProfileData(): unknown {
  return parse(requireProfileText()) ?? {};
}

// Deriving the search config, on the other hand, has to survive the wizard's
// first run: setup copies the templates in step 2 and asks for the profile in
// step 3, so between them the file is legitimately absent.
export function readProfileData(): unknown {
  if (!existsSync(PROFILE_PATH)) {
    return {};
  }

  return requireProfileData();
}
