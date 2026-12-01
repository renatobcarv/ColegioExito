import { execFileSync } from 'node:child_process';
import path from 'node:path';

export default function globalSetup() {
  execFileSync('node', [path.join(__dirname, '..', 'scripts', 'db-local.mjs')], { stdio: 'inherit' });
}
