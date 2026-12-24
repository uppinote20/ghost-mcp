/**
 * @tested src/validation.test.ts
 * @handbook 6.1-id-slug-guards
 * @handbook 6.2-path-traversal
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { z } from 'zod';

export const SYNC_DIR = path.join(os.homedir(), 'blog-drafts');

/** Ghost resource ID: 24-character hex string */
export const ghostId = z
  .string()
  .regex(/^[a-f0-9]{24}$/, 'Must be a 24-character hex Ghost ID');

/** Ghost slug: safe URL path segment (no traversal characters) */
export const safeSlug = z
  .string()
  .refine(
    (s) => !/[\/\\?#\x00]/.test(s) && !s.includes('..'),
    'Slug contains unsafe characters'
  );

const isInside = (p: string, dir: string) => p === dir || p.startsWith(dir + path.sep);

/** Real directories drafts may live in: ~/blog-drafts/ and the folders linked directly under it. */
function draftRoots(): string[] {
  const links = fs.readdirSync(SYNC_DIR, { withFileTypes: true }).filter((e) => e.isSymbolicLink());
  const linkedDirs = links
    .map((e) => path.join(SYNC_DIR, e.name))
    .filter((p) => fs.statSync(p, { throwIfNoEntry: false })?.isDirectory());
  return [SYNC_DIR, ...linkedDirs].map((p) => fs.realpathSync(p));
}

/**
 * Validate that a file path resolves within ~/blog-drafts/.
 * Prevents path traversal outside the sync directory, including through symlinks. Folders
 * linked directly under it are allowed: users keep per-project drafts there that way.
 * Returns the unresolved path, which the sync index keys are derived from.
 */
export function validateSyncPath(filePath: string): string {
  const resolved = path.resolve(filePath);
  const escapes = () => {
    const real = fs.realpathSync(resolved);
    return !draftRoots().some((root) => isInside(real, root));
  };
  if (!isInside(resolved, SYNC_DIR) || (fs.existsSync(resolved) && escapes())) {
    throw new Error(`Path must be within ${SYNC_DIR}`);
  }
  return resolved;
}

/** Audit log to stderr (stdout is reserved for MCP stdio protocol) */
export function audit(
  action: string,
  details: Record<string, unknown>
): void {
  console.error(
    JSON.stringify({
      ts: new Date().toISOString(),
      action,
      ...details,
    })
  );
}

/**
 * Pure-function checks used by both the boundary loader (config.ts) and the
 * setup wizard prompts (setup.ts). Return undefined on valid input, an error
 * message on invalid. Single source of truth — keeps the rules and messages
 * from drifting between server-startup validation and the interactive UI.
 */
export function checkGhostUrl(v: string | undefined): string | undefined {
  if (!v) return 'URL is required';
  let parsed: URL;
  try {
    parsed = new URL(v);
  } catch {
    return 'Invalid URL';
  }
  if (
    parsed.protocol !== 'https:' &&
    !['localhost', '127.0.0.1'].includes(parsed.hostname)
  ) {
    return 'Must use HTTPS (except localhost)';
  }
  return undefined;
}

export function checkGhostKey(v: string | undefined): string | undefined {
  if (!v) return 'API key is required';
  const parts = v.split(':');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return 'Must be in "id:secret" format';
  }
  // id is a 24-char hex Ghost ObjectId; secret is hex of any length.
  // Catch typos / paste errors at setup time instead of at JWT signing.
  if (!/^[a-f0-9]{24}$/.test(parts[0])) {
    return 'ID must be a 24-character hex string';
  }
  if (!/^[a-f0-9]+$/.test(parts[1])) {
    return 'Secret must be hex-encoded';
  }
  return undefined;
}
