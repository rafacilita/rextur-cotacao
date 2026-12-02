#!/usr/bin/env node
/* Gera src/script/59-core-email-simbolo.js: o simbolo da RA (branco, SOBRE o roxo do cabecalho, OPACO) embutido no e-mail como data URI.
 * Fonte: ferramentas/assets/simbolo-ra-sobre-roxo-128.png (115x128, RGB sem alfa; no e-mail aparece a 52x58, nitido em alta densidade).
 * A imagem leva o roxo #5b2d8e (BRAND de 60-core-email.js) DENTRO dela: a versao com fundo transparente foi testada no Outlook e
 * ele descartou a transparencia ao colar (virou quadrado branco). O teste confere que o canto da imagem tem exatamente o BRAND.
 * A imagem-mestra com alfa continua em ferramentas/assets/simbolo-ra-branco-128.png, para refazer a opaca se o BRAND mudar.
 *
 * POR QUE EMBUTIDO: o Outlook bloqueia imagem de endereco externo por padrao, e a calculadora copia o HTML para a area de
 * transferencia; um data URI nao depende de internet. O e-mail continua legivel se o Outlook nao mostrar a imagem (o texto
 * fica sobre o fundo roxo), por isso o <img> leva width/height e alt vazio.
 *
 * Uso: node ferramentas/gerar-simbolo-email.cjs        (grava o arquivo)
 *      node ferramentas/gerar-simbolo-email.cjs --check (so confere; sai com 1 se o arquivo gerado estiver desatualizado)
 */
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const PNG = path.join(__dirname, "assets", "simbolo-ra-sobre-roxo-128.png");
const SAIDA = path.join(RAIZ, "src", "script", "59-core-email-simbolo.js");

function montar() {
  const bytes = fs.readFileSync(PNG);
  // sanidade: PNG de verdade, 115x128
  if (bytes.readUInt32BE(0) !== 0x89504e47) throw new Error("nao e PNG: " + PNG);
  const w = bytes.readUInt32BE(16), h = bytes.readUInt32BE(20);
  return [
    "// [59-core-email-simbolo] Simbolo da RA (branco sobre o roxo do cabecalho, imagem OPACA) embutido no cabecalho do e-mail da Cotacao.",
    "// GERADO por ferramentas/gerar-simbolo-email.cjs a partir de ferramentas/assets/simbolo-ra-sobre-roxo-128.png. NAO edite a mao.",
    `// Imagem de origem: ${w}x${h}px, ${bytes.length} bytes. No e-mail aparece a 52x58 (alta densidade).`,
    `const EMAIL_SIMBOLO = { w: 52, h: 58, src: "data:image/png;base64,${bytes.toString("base64")}" };`,
    "",
  ].join("\n");
}

const novo = montar();
if (process.argv.includes("--check")) {
  const atual = fs.existsSync(SAIDA) ? fs.readFileSync(SAIDA, "utf8").replace(/\r\n/g, "\n") : "";
  if (atual === novo) { console.log("OK: simbolo do e-mail em dia"); process.exit(0); }
  console.error("FALHA: " + path.relative(RAIZ, SAIDA) + " esta desatualizado (rode: node ferramentas/gerar-simbolo-email.cjs)");
  process.exit(1);
}
fs.writeFileSync(SAIDA, novo);
console.log("Gravado: " + path.relative(RAIZ, SAIDA) + " (" + novo.length + " caracteres)");
