// Comprueba requisitos básicos de accesibilidad en index.html y en las páginas
// generadas para cada idioma (/es, /ca, /eu, /gl): nombres accesibles de los
// selectores (WCAG 2.5.3 Label in Name y 4.1.2) y regiones aria-live sin anidar.
// Ejecutar: npm test

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PUB = join(ROOT, 'public');

function attr(tag, name) {
  const m = tag.match(new RegExp(`\\b${name}="([^"]*)"`));
  return m ? m[1] : null;
}

function getButton(html, id) {
  const m = html.match(new RegExp(`(<button\\b[^>]*\\bid="${id}"[^>]*>)([^<]*)</button>`));
  assert.ok(m, `No encuentro <button id="${id}">`);
  return { open: m[1], text: m[2].trim() };
}

test('los selectores de la frase incluyen su valor visible en aria-label en los cuatro idiomas', () => {
  execFileSync(process.execPath, [join(ROOT, 'tools/build-langs.mjs')], { cwd: ROOT, stdio: 'pipe' });

  for (const file of ['index.html', 'es.html', 'ca.html', 'eu.html', 'gl.html']) {
    const html = readFileSync(join(PUB, file), 'utf8');
    for (const id of ['kind', 'period', 'pagas']) {
      const { open, text } = getButton(html, id);
      const label = attr(open, 'aria-label');
      const hint = attr(open, 'data-hint');
      assert.ok(text.length > 0, `${file} #${id}: texto visible vacío`);
      assert.ok(
        label && label.toLowerCase().includes(text.toLowerCase()),
        `${file} #${id}: aria-label («${label}») oculta el valor visible («${text}»)`,
      );
      assert.ok(hint && hint.length > 0, `${file} #${id}: falta data-hint traducido`);
      assert.ok(
        label.includes(hint),
        `${file} #${id}: aria-label («${label}») no incluye la descripción («${hint}»)`,
      );
    }
  }
});

test('aria-live se limita al resumen del total y no anida regiones vivas', () => {
  const html = readFileSync(join(PUB, 'index.html'), 'utf8');
  const resultTag = html.match(/<section\b[^>]*\bid="resultado"[^>]*>/)?.[0];
  assert.ok(resultTag, 'No encuentro <section id="resultado">');
  assert.equal(
    attr(resultTag, 'aria-live'),
    null,
    '#resultado no debe llevar aria-live (lee todo el ticket y anida #shareNote)',
  );

  const totalTag = html.match(/<div\b[^>]*\bid="totalTag"[^>]*>/)?.[0];
  assert.ok(totalTag, 'No encuentro <div id="totalTag">');
  assert.equal(attr(totalTag, 'aria-live'), 'polite', '#totalTag debe tener aria-live="polite"');
  assert.equal(attr(totalTag, 'aria-atomic'), 'true', '#totalTag debe tener aria-atomic="true"');

  // Comprueba que ninguna etiqueta con aria-live está dentro de otra con aria-live
  const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
  const stack = [];
  for (const m of html.matchAll(/<(\/?)([a-z0-9]+)\b([^>]*)>/gi)) {
    const [, closing, rawTag, attrs] = m;
    const tag = rawTag.toLowerCase();
    if (closing) {
      while (stack.length && stack[stack.length - 1].tag !== tag) stack.pop();
      if (stack.length) stack.pop();
      continue;
    }
    const isLive = /\baria-live="/i.test(attrs);
    if (isLive) {
      const parentLive = stack.find((x) => x.isLive);
      assert.equal(parentLive, undefined, `Región aria-live anidada dentro de <${parentLive?.tag}>`);
    }
    if (!voidTags.has(tag) && !attrs.trim().endsWith('/')) stack.push({ tag, isLive });
  }
});
