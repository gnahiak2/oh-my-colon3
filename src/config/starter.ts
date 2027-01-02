import { setTopLevelValue } from "./jsonc.ts";

export const SCHEMA_URL = "https://raw.githubusercontent.com/gnahiak2/oh-my-colon3/main/schema/omc3.schema.json";

export const USER_STARTER_CONFIG = `// oh-my-colon3 user config. It applies to every project.
// A project config in .omc3/config.jsonc overrides it.
// Run \`omc3 config show --defaults\` to see the built-in roles and limits.
{
  "$schema": "${SCHEMA_URL}",
  "version": 1,
  // "profile": "prototype",
  // Example: a profile that builds like prototype, with failure proofs and fast implementation.
  // Run \`omc3 profile show <name>\` to see the workflow, roles, and limits that a profile resolves to.
  // "profiles": {
  //   "fast-proto": {
  //     "description": "Prototype with failure proofs and fast execute.",
  //     "extends": "prototype",
  //     "workflow": { "build": { "failureProofs": "on" } },
  //     "roles": { "execute": { "fast": true } },
  //   },
  // },
  "roles": {
    // Example: run reviews on Codex first, then fall back to Claude.
    // "review": {
    //   "chain": [
    //     { "driver": "codex", "model": "gpt-6.3-astra", "effort": "high" },
    //     { "driver": "claudeAgent", "model": "claude-opus-5-6", "effort": "high" },
    //   ],
    // },
  },
  "limits": {
    // "maxReviewRounds": 4,
  },
  // omc3 install and omc3 doctor check for a new omc3 once a day (they ask the npm registry).
  // Set "off" to stop the check, or "apply" to also update at a terminal.
  // "update": "off",
}
`;

export const PROJECT_STARTER_CONFIG = `// oh-my-colon3 project config. It overrides the user config for this project.
// Run \`omc3 config show --defaults\` to see the built-in roles and limits,
// and \`omc3 profile show\` to see the effective config.
{
  "$schema": "${SCHEMA_URL}",
  "version": 1,
  // "profile": "prototype",
  // Example: a profile that builds like prototype, with failure proofs and fast implementation.
  // Run \`omc3 profile show <name>\` to see the workflow, roles, and limits that a profile resolves to.
  // "profiles": {
  //   "fast-proto": {
  //     "description": "Prototype with failure proofs and fast execute.",
  //     "extends": "prototype",
  //     "workflow": { "build": { "failureProofs": "on" } },
  //     "roles": { "execute": { "fast": true } },
  //   },
  // },
  "roles": {
    // Example: use a stronger model for implementation work in this project.
    // "execute": {
    //   "chain": [
    //     { "driver": "claudeAgent", "model": "claude-opus-5-6", "effort": "high" },
    //   ],
    // },
  },
  "limits": {
    // "maxReviewRounds": 2,
  },
}
`;

// The starter used by omc3 install.
export function starterConfig(scope: "user" | "project", harnesses?: string[]): string {
  const starter = scope === "project" ? PROJECT_STARTER_CONFIG : USER_STARTER_CONFIG;
  return harnesses === undefined ? starter : setTopLevelValue(starter, "harnesses", harnesses);
}
