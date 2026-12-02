/**
 * Copie dans public/ocr les fichiers de la lecture de captures d'écran (Tesseract, WebAssembly) :
 * le navigateur les charge depuis le site et non depuis un CDN, pour que ni l'image ni l'adresse IP
 * de l'apprenant ne partent chez un tiers (docs/01 §15). Lancé avant `next dev` et `next build` ;
 * le dossier n'est pas versionné. Licences : Apache 2.0 (tesseract.js, tesseract.js-core, tessdata).
 */
import { copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = join(dirname(fileURLToPath(import.meta.url)), '..');
const pkg = (name, from) => dirname(createRequire(from ?? join(web, 'package.json')).resolve(`${name}/package.json`));

const tesseract = pkg('tesseract.js');
const core = pkg('tesseract.js-core', join(tesseract, 'package.json'));
const out = join(web, 'public', 'ocr');

// Moteur LSTM seul (le plus précis) : une variante par niveau de prise en charge du SIMD.
const files = [
  [join(tesseract, 'dist', 'worker.min.js'), 'worker.min.js'],
  ...['tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-lstm.wasm.js'].map((f) => [
    join(core, f),
    join('core', f),
  ]),
  // Modèles « best_int » : à peine moins précis que « best », quatre fois plus légers.
  ...['fra', 'eng'].map((lang) => [join(pkg(`@tesseract.js-data/${lang}`), '4.0.0_best_int', `${lang}.traineddata.gz`), join('lang', `${lang}.traineddata.gz`)]),
];

rmSync(out, { recursive: true, force: true });
for (const [from, to] of files) {
  mkdirSync(dirname(join(out, to)), { recursive: true });
  copyFileSync(from, join(out, to));
}
console.log(`OCR : ${files.length} fichiers copiés dans public/ocr`);
