import { execSync } from 'node:child_process';

// Un solo build antes de todos los tests: los specs leen dist/ y el userscript
// generado, y varios workers compilando a la vez se pisarían los archivos.
export default function globalSetup() {
  execSync('node build.mjs', { stdio: ['ignore', 'ignore', 'inherit'] });
}
