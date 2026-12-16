import { readFileSync } from "node:fs";
import path from "node:path";

let cached: { at: number; sha: string } | null = null;

/** Short commit of the checked-out repository, read from the .git folder mounted at GIT_DIR_MOUNT. */
export function shortCommit(): string {
  if (process.env.GIT_COMMIT) return process.env.GIT_COMMIT.slice(0, 7);
  if (cached && Date.now() - cached.at < 10_000) return cached.sha;
  let sha = "nogit";
  try {
    const dir = process.env.GIT_DIR_MOUNT || "/repo-git";
    const head = readFileSync(path.join(dir, "HEAD"), "utf8").trim();
    if (head.startsWith("ref: ")) {
      const ref = head.slice(5).trim();
      try {
        sha = readFileSync(path.join(dir, ref), "utf8").trim();
      } catch {
        const packed = readFileSync(path.join(dir, "packed-refs"), "utf8");
        const line = packed.split("\n").find((l) => l.trim().endsWith(" " + ref));
        if (line) sha = line.split(" ")[0];
      }
    } else if (/^[0-9a-f]{40}$/i.test(head)) {
      sha = head;
    }
  } catch {
    sha = "nogit";
  }
  cached = { at: Date.now(), sha: sha.slice(0, 7) };
  return cached.sha;
}

export interface Stamp {
  tag: string;
  mode: string;
  commit: string;
  utc: string;
  instance: string | null;
}

export function stamp(): Stamp {
  const mode = process.env.AI_MODE === "gpu" ? "gpu" : "mock";
  return {
    tag: process.env.STUDENT_TAG || "hw-7a-u59f6q",
    mode,
    commit: shortCommit(),
    utc: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    instance: mode === "gpu" ? process.env.VAST_INSTANCE_ID || "unknown" : null,
  };
}
