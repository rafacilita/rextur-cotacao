// Id do build (meta + rodape): derivado do codigo-fonte e INDEPENDENTE do fim de linha. Antes dependia dele:
// o mesmo codigo dava ids diferentes no Windows (CRLF) e no GitHub (LF), e o `build.cjs --check` falhava em qualquer
// copia limpa do repositorio.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { calcularId, montar } = require("../ferramentas/build.cjs");

const root = join(__dirname, "..");

test("id do build: mesmo codigo com LF ou CRLF da o mesmo id; codigo diferente da id diferente", () => {
  const partes = ["<head>\n<meta/>\n</head>\n", "<body>\n<p>x</p>\n", "</body>\n", "const a = 1;\nconst b = 2;\n"];
  const lf = calcularId(...partes);
  const crlf = calcularId(...partes.map((p) => p.replace(/\n/g, "\r\n")));
  const misto = calcularId(partes[0].replace(/\n/g, "\r\n"), partes[1], partes[2], partes[3]);
  assert.match(lf, /^[0-9a-f]{7}$/);
  assert.equal(crlf, lf);
  assert.equal(misto, lf);
  assert.notEqual(calcularId(partes[0], partes[1], partes[2], "const a = 1;\nconst b = 3;\n"), lf);
  assert.notEqual(calcularId(partes[0], partes[1] + " ", partes[2], partes[3]), lf, "espaco no fim de linha conta (e codigo)");
});

test("id do build: o id gravado no index.html e o do codigo-fonte atual, e o rodape e o meta usam o mesmo", () => {
  const html = readFileSync(join(root, "index.html"), "utf8");
  const manifest = JSON.parse(readFileSync(join(root, "src", "manifest.json"), "utf8"));
  const ler = (p) => readFileSync(join(root, p), "utf8");
  const esperado = calcularId(ler(manifest.head), ler(manifest.body), ler(manifest.foot), manifest.script.map(ler).join(""));
  assert.equal(html.match(/<meta name="build" content="([^"]*)"/)[1], esperado);
  assert.equal(html.includes("__BUILD_ID__"), false);
  assert.ok(html.includes("build " + esperado));
  // montar() (o que o --check compara) produz esse mesmo id
  assert.ok(montar().includes('content="' + esperado + '"'));
});
