// Compila @agilelabs/domain y copia dist/index.cjs a functions/domain/index.js.
// Firebase sube solo functions/ y no ve los workspaces, así que las funciones cargan esta copia generada.
// Se ejecuta en pretest, en el paso de CI y en firebase.json (predeploy).
import { execSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
execSync('npm run build -w @agilelabs/domain', { cwd: raiz, stdio: 'inherit', shell: true });
mkdirSync(join(raiz, 'functions', 'domain'), { recursive: true });
copyFileSync(join(raiz, 'packages/domain/dist/index.cjs'), join(raiz, 'functions', 'domain', 'index.js'));
console.log('functions/domain/index.js actualizado');
