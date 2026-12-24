import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll } from 'vitest';

// Point HOME at a throwaway directory before any module resolves ~/blog-drafts or ~/.config,
// so tests can never touch the developer's real drafts, sync index, or marker files.
const home = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'ghost-mcp-home-')));
process.env.HOME = home;
if (os.homedir() !== home) {
  throw new Error('HOME override did not take effect; refusing to run tests against the real home directory');
}

afterAll(() => {
  fs.rmSync(home, { recursive: true, force: true });
});
