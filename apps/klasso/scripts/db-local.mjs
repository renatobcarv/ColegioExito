// Sobe um PostgreSQL local de DESENVOLVIMENTO com a imitação mínima do Supabase, as migrations e o seed sintético.
// Uso: npm run db:local            (recria o banco "klasso" do zero)
//      npm run db:local -- --stop  (desliga o servidor)
// Requer os binários do PostgreSQL 16 (PG_BIN) e o usuário de sistema "postgres".
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const PG_BIN = process.env.PG_BIN ?? '/usr/lib/postgresql/16/bin';
const DATA = process.env.KLASSO_PGDATA ?? path.join(root, '.pgdata');
const PORT = process.env.KLASSO_PGPORT ?? '55432';
const DB = process.env.KLASSO_PGDB ?? 'klasso';
const asPg = (cmd) => execFileSync('su', ['postgres', '-c', cmd], { stdio: 'inherit' });
const psql = (args) => execFileSync(path.join(PG_BIN, 'psql'), ['-h', DATA, '-p', PORT, '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q', '-c', 'set client_min_messages = warning', ...args], { stdio: 'inherit' });

if (process.argv.includes('--stop')) {
  if (existsSync(path.join(DATA, 'postmaster.pid'))) asPg(`${PG_BIN}/pg_ctl -D ${DATA} stop -m fast`);
  process.exit(0);
}
if (!existsSync(path.join(DATA, 'PG_VERSION'))) {
  mkdirSync(DATA, { recursive: true });
  execFileSync('chown', ['postgres', DATA]);
  asPg(`${PG_BIN}/initdb -D ${DATA} -A trust -U postgres > /dev/null`);
}
const rodando = () => {
  try {
    execFileSync('su', ['postgres', '-c', `${PG_BIN}/pg_ctl -D ${DATA} status`], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
};
if (!rodando()) {
  rmSync(path.join(DATA, 'postmaster.pid'), { force: true }); // trava antiga de uma máquina reiniciada
  asPg(`${PG_BIN}/pg_ctl -D ${DATA} -o "-p ${PORT} -k ${DATA} -c listen_addresses=localhost" -l ${DATA}/log -w start > /dev/null`);
}
psql(['-d', 'postgres', '-c', `drop database if exists ${DB} with (force)`, '-c', `create database ${DB}`]);
psql(['-d', DB, '-f', path.join(root, 'db/local/supabase-stub.sql')]);
for (const f of readdirSync(path.join(root, 'db/migrations')).sort()) psql(['-d', DB, '-f', path.join(root, 'db/migrations', f)]);
if (!process.argv.includes('--no-seed')) for (const f of readdirSync(path.join(root, 'db/seed')).sort()) psql(['-d', DB, '-f', path.join(root, 'db/seed', f)]);
console.log(`Banco local pronto: postgres://postgres@localhost:${PORT}/${DB} (app: postgres://klasso_app@localhost:${PORT}/${DB})`);
