/**
 * @tested src/sync/index-manager.test.ts
 * @tested src/tools/tools.test.ts
 * @handbook 7.2-sync-index
 */
import { existsSync } from 'fs';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { parseBlogMarkdown } from '../parsers/markdown-parser.js';
import { SYNC_DIR } from '../validation.js';

export interface SyncEntry {
  ghostId: string;
  ghostSlug: string;
  ghostStatus: string;
  ghostUpdatedAt: string;
  localHash: string;
  lastPushed: string;
}

export interface SyncIndex {
  version: number;
  entries: Record<string, SyncEntry>;
}

export interface LocalFile {
  filename: string;
  hash: string;
  slug?: string;
  fullPath: string;
}

const SYNC_FILE = path.join(SYNC_DIR, '.ghost-sync.json');

export class IndexManager {
  private index: SyncIndex | null = null;

  private async ensureDir(): Promise<void> {
    await fs.mkdir(SYNC_DIR, { recursive: true });
  }

  async load(): Promise<SyncIndex> {
    if (this.index) return this.index;

    await this.ensureDir();

    try {
      const data = await fs.readFile(SYNC_FILE, 'utf-8');
      this.index = JSON.parse(data) as SyncIndex;
    } catch {
      this.index = { version: 1, entries: {} };
    }

    return this.index;
  }

  async save(): Promise<void> {
    await this.ensureDir();
    const index = await this.load();
    await fs.writeFile(SYNC_FILE, JSON.stringify(index, null, 2));
  }

  /** Store an entry. `previousKey` is dropped when the entry moves to a new key. */
  async setEntry(filename: string, entry: SyncEntry, previousKey?: string): Promise<void> {
    const index = await this.load();
    if (previousKey !== undefined && previousKey !== filename) delete index.entries[previousKey];
    index.entries[filename] = entry;
    await this.save();
  }

  async getAllEntries(): Promise<Record<string, SyncEntry>> {
    const index = await this.load();
    return index.entries;
  }

  async getLocalFiles(): Promise<
    LocalFile[]
  > {
    await this.ensureDir();
    return this.scanDir(SYNC_DIR, SYNC_DIR);
  }

  private async scanDir(
    dir: string,
    baseDir: string
  ): Promise<LocalFile[]> {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    const results: LocalFile[] = [];

    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue;

      const fullPath = path.join(dir, entry.name);

      if (entry.isSymbolicLink()) {
        continue; // Skip symlinks to prevent directory traversal
      }

      if (entry.isDirectory()) {
        results.push(...(await this.scanDir(fullPath, baseDir)));
      } else if (entry.name.endsWith('.md')) {
        const relativePath = path.relative(baseDir, fullPath);
        const content = await fs.readFile(fullPath, 'utf-8');
        results.push({
          filename: relativePath,
          hash: computeHash(content),
          slug: parseBlogMarkdown(content).slug,
          fullPath,
        });
      }
    }

    return results;
  }
}

/**
 * Find the index key that belongs to a local file.
 *
 * Keys are paths relative to ~/blog-drafts/, but older versions stored only the
 * basename, and files get moved. So a file without its own entry takes over one whose
 * file is gone, if the content hash or the slug proves it is the same post. A matching
 * name proves nothing: a wrong guess overwrites another post, while no match merely
 * creates a new draft.
 */
export function findEntryKey(
  filename: string,
  file: Pick<LocalFile, 'hash' | 'slug'>,
  entries: Record<string, SyncEntry>
): string | undefined {
  if (Object.hasOwn(entries, filename)) return filename;

  const moved = Object.keys(entries).filter(
    (key) =>
      (entries[key].localHash === file.hash ||
        (!!file.slug && entries[key].ghostSlug === file.slug)) &&
      !existsSync(path.join(SYNC_DIR, key))
  );
  return moved.length === 1 ? moved[0] : undefined;
}

export function computeHash(content: string): string {
  return `sha256:${crypto.createHash('sha256').update(content).digest('hex')}`;
}
