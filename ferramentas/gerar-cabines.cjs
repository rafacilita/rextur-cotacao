#!/usr/bin/env node
/* Gera src/script/21-core-dados-cabines.js (cabine por classe/RBD de cada companhia) a partir da planilha
 * brand-fare.xlsx (central-procedimentos). A planilha NAO vai para o repositorio: so a tabela derivada.
 *
 * Uso:
 *   node ferramentas/gerar-cabines.cjs --brand-fare <brand-fare.xlsx> --rnm <node_modules com read-excel-file>
 *        [--saida <arquivo>] [--data AAAA-MM-DD] [--escrever]
 *
 * Por padrao SO MOSTRA O RELATORIO (o que mudou em relacao ao arquivo atual, avisos e erros). Grava apenas com
 * --escrever, e nunca grava se houver erro: letra repetida em duas cabines da mesma cia, ou aba de cia que ainda
 * nao esta em NOME_PARA_IATA (cia nova na planilha: alguem precisa dizer o codigo IATA).
 *
 * Cabine: E = Economica, P = Premium Economy, B = Executiva (business), F = Primeira Classe.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const RAIZ = path.join(__dirname, "..");
const SAIDA_PADRAO = path.join(RAIZ, "src", "script", "21-core-dados-cabines.js");
const CABINES = ["E", "P", "B", "F"];

// Nome da aba na planilha (sem acento, maiusculo) -> codigos IATA que a cia usa nos trechos.
// Revisado pelo usuario; cia nova na planilha = erro ate ser acrescentada aqui.
const NOME_PARA_IATA = {
  "AEROLINEAS": ["AR"], "AEROMEXICO": ["AM"], "AIR CANADA": ["AC"], "AIR EUROPA": ["UX"],
  "AMERICAN AIRLINES": ["AA"], "AIR FRANCE": ["AF"], "ANA": ["NH"], "AVIANCA": ["AV"],
  "AZUL": ["AD"], "BOA": ["OB"], "BRITSH": ["BA"], "COPA": ["CM"], "DELTA": ["DL"],
  "EMIRATES": ["EK"], "ETHIOPIAN": ["ET"], "GOL": ["G3"], "IBERIA": ["IB"], "ITA": ["AZ"],
  "JAL": ["JL"], "JETSMART": ["JA", "WJ"], "KOREAN": ["KE"], "KLM": ["KL"],
  "LATAM": ["LA", "JJ", "LP", "XL", "4M", "4C", "PZ"], "LUFTHANSA": ["LH"], "QATAR": ["QR"],
  "SKY": ["H2"], "SOUTH AFRICAN": ["SA"], "SWISS": ["LX"], "TAAG": ["DT"], "TAP": ["TP"],
  "TURKISH": ["TK"], "UNITED": ["UA"],
};

// Correcoes explicitas de rotulo da planilha, por aba: { ABA: { ROTULO: cabine } }. Cada uso vira AVISO no relatorio.
// UNITED: a linha rotulada "FIRTS" traz J,C,D,Z,P,I: tratada como Business (nao First). Dizer so "Business": nem todas as
// aeronaves da United tem o mesmo produto de cabine executiva, entao nenhum nome de produto entra no codigo, nos avisos nem nos textos.
// A planilha trazia "FIRTS" e foi corrigida para "FIRST" (03/12/2026): o usuario decidiu MANTER Business, entao as duas grafias valem.
const ROTULO_CORRIGIDO = { "UNITED": { "FIRTS": "B", "FIRST": "B" } };

// Correcoes de LETRA confirmadas pelo usuario em 01/12/2026: { ABA: { LETRA: cabine } }. A planilha lista a letra em mais de
// uma cabine da mesma cia (erro dela); vale a cabine confirmada. Cada uso vira AVISO no relatorio.
//   AIR EUROPA: F = Premium Economy (BK "F" nas tarifas PREMFLEX do GDS);  UNITED: K = Economica, R = Premium Economy.
const CORRECOES_LETRA = { "AIR EUROPA": { F: "P" }, "UNITED": { K: "E", R: "P" } };

const semAcento = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[̀-ͯ]/g, "");
const chave = (s) => semAcento(s).toUpperCase().replace(/\s+/g, " ").trim();

function cabineDoRotulo(rotulo) {
  const t = chave(rotulo).replace(/ /g, "");
  if (/^ECON/.test(t)) return "E";
  if (/^PREMIUM/.test(t)) return "P";
  if (/^(BUSINESS|EXEC)/.test(t)) return "B";
  if (/^(FI|PRIM|FIRST)/.test(t)) return "F";     // "FIRTS" (erro de digitacao da planilha) tambem cai aqui
  return null;
}

// Lista de letras de classe: "N,V,A", "X, T, R," ... (so letras e separadores; comandos de tarifacao nao casam)
// Aceita separador no inicio (",W,E") e codigos de 2 letras (variantes de tarifa, ex.: "XN"), que sao ignorados.
const LISTA_LETRAS = /^[\s,;/.]*[A-Z]{1,2}(?:[\s,;/.]+[A-Z]{1,2})*[\s,;/.]*$/;

// linhas = matriz da aba. Devolve { cabines: {E,P,B,F: "LETRAS"}, avisos: [], erros: [] }
function extrairCabinesDaAba(linhas, nomeAba = "?", correcoes = {}, correcoesLetra = {}) {
  const avisos = [], erros = [];
  let firts = false;
  const variantes = new Set();
  const letrasPorCabine = { E: new Set(), P: new Set(), B: new Set(), F: new Set() };
  for (const linha of linhas) {
    if ((linha || []).some((c) => chave(c) === "SABRE")) break;    // dai em diante e a tabela de familias/comandos
    const rotulo = linha[0], valor = linha[1];
    if (rotulo == null || valor == null || chave(rotulo) === "CABINE") continue;
    let texto = chave(valor);
    // "(Obs: ...)" depois da lista (Korean, KLM: "V, W, P, N, E (Obs: V e W sao Economy em voos domesticos)"): as letras valem, a nota nao
    if (/\(/.test(texto)) {
      const sem = texto.replace(/\([^)]*\)?/g, " ").trim();
      if (sem && LISTA_LETRAS.test(sem)) {
        avisos.push(`${nomeAba}: observacao entre parenteses na linha "${rotulo}" ignorada (valem so as letras antes dela; confira a nota na planilha)`);
        texto = sem;
      }
    }
    if (!texto) continue;
    const rotuloChave = chave(rotulo).replace(/ /g, "");
    const cab = correcoes[rotuloChave] || cabineDoRotulo(rotulo);
    if (!LISTA_LETRAS.test(texto)) {
      if (cab) avisos.push(`${nomeAba}: linha "${rotulo}" ignorada (nao parece lista de letras: "${String(valor).slice(0, 40)}")`);
      continue;
    }
    if (!cab) { avisos.push(`${nomeAba}: rotulo de cabine desconhecido "${rotulo}" com letras "${texto}" (ignorado)`); continue; }
    if (correcoes[rotuloChave]) avisos.push(`${nomeAba}: linha "${rotulo}" tratada como cabine ${cab} por correcao explicita (CONFIRMAR com o dono da planilha)`);
    else if (rotuloChave === "FIRTS") firts = true;
    for (const tok of texto.split(/[^A-Z]+/).filter(Boolean)) {
      if (tok.length === 1) letrasPorCabine[cab].add(tok); else variantes.add(tok);
    }
  }
  // Correcao confirmada de letra: tira a letra de todas as cabines e a fixa na confirmada (so se a planilha a traz).
  for (const [letra, cabCerta] of Object.entries(correcoesLetra)) {
    const onde = CABINES.filter((c) => letrasPorCabine[c].has(letra));
    if (!onde.length) { avisos.push(`${nomeAba}: correcao da letra ${letra} sem efeito (a planilha nao a traz mais)`); continue; }
    for (const c of CABINES) letrasPorCabine[c].delete(letra);
    letrasPorCabine[cabCerta].add(letra);
    avisos.push(`${nomeAba}: letra ${letra} fixada em ${cabCerta} por correcao confirmada (a planilha a lista em ${onde.join(" e ")})`);
  }
  const dono = {}, ambiguas = new Set();
  for (const cab of CABINES) for (const l of letrasPorCabine[cab]) {
    if (dono[l] && dono[l] !== cab) ambiguas.add(l);
    dono[l] = dono[l] || cab;
  }
  // Letra em duas cabines da mesma cia: nao ha como saber qual vale, entao sai da tabela (sem inferencia).
  if (ambiguas.size) {
    for (const cab of CABINES) for (const l of ambiguas) letrasPorCabine[cab].delete(l);
    avisos.push(`${nomeAba}: letra(s) ${[...ambiguas].sort().join(",")} em mais de uma cabine na planilha: ficam SEM inferencia (o operador escolhe no popup)`);
  }
  const cabines = {};
  for (const cab of CABINES) cabines[cab] = [...letrasPorCabine[cab]].sort().join("");
  if (variantes.size) avisos.push(`${nomeAba}: codigos de 2 letras ignorados (${[...variantes].sort().join(",")})`);
  if (!cabines.E) avisos.push(`${nomeAba}: sem letras de Economica`);
  if (!Object.values(cabines).some(Boolean)) erros.push(`${nomeAba}: nenhuma letra de cabine encontrada`);
  return { cabines, avisos, erros, firts };
}

// abas = { nomeDaAba: linhas }. Devolve { tabela (por codigo IATA), avisos, erros }
// Grupos de abas cuja tabela IDENTICA e esperada (mesmo grupo de companhias, mesmo sistema de classes). Qualquer outra
// igualdade entre abas diferentes e tratada como COPIA E COLA na planilha: as abas ficam fora da tabela ate o dono
// da planilha confirmar (ex.: SKY, uma low cost, com a mesma tabela de GOL, TAP e outras, inclusive com Business).
// Abas que a calculadora NAO le por enquanto: { ABA: motivo }. Os codigos dela entram em CABINE_POR_CIA_EXCLUIDAS.
// GOL (03/12/2026): o dono da planilha passou a listar as letras POR ROTA (domestico, internacional, codeshare por faixa de voo) e as
// linhas de Premium e Business estao iguais; o usuario decidiu deixar a GOL de fora (quase nao cota GOL).
const ABAS_FORA = { "GOL": "letras por rota (domestico, internacional, codeshare), formato que o gerador nao le" };

const GRUPOS_IGUAIS_CONFIRMADOS = [["LUFTHANSA", "SWISS"]];

function montarTabela(abas) {
  const avisos = [], erros = [], tabela = {}, porAba = {};
  const vistos = new Set(), comFirts = [], foraPorDecisao = [];
  for (const [nome, linhas] of Object.entries(abas)) {
    const k = chave(nome);
    if (k === "MENU") continue;
    const codigos = NOME_PARA_IATA[k];
    if (!codigos) { erros.push(`aba "${nome}" nao esta em NOME_PARA_IATA (cia nova? informe o codigo IATA)`); continue; }
    vistos.add(k);
    if (ABAS_FORA[k]) { avisos.push(`${nome}: aba FORA da tabela por decisao (${ABAS_FORA[k]})`); foraPorDecisao.push(...codigos); continue; }
    const r = extrairCabinesDaAba(linhas, nome, ROTULO_CORRIGIDO[k] || {}, CORRECOES_LETRA[k] || {});
    avisos.push(...r.avisos); erros.push(...r.erros);
    if (r.firts) comFirts.push(nome);
    porAba[k] = { nome, cabines: r.cabines, codigos };
  }
  // Tabelas identicas entre abas diferentes = suspeita de copia e cola: ficam de fora (voltam a tabela generica).
  const grupos = {};
  for (const [k, a] of Object.entries(porAba)) (grupos[JSON.stringify([a.cabines.E, a.cabines.P, a.cabines.B, a.cabines.F])] ||= []).push(k);
  const suspeitas = new Set();
  for (const ks of Object.values(grupos)) {
    if (ks.length < 2 || GRUPOS_IGUAIS_CONFIRMADOS.some((g) => ks.every((x) => g.includes(x)))) continue;
    ks.forEach((x) => suspeitas.add(x));
    avisos.push(`SUSPEITA: ${ks.join(" = ")} tem a MESMA tabela de cabines (copia na planilha?): fora da tabela ate o dono da planilha confirmar`);
  }
  const excluidas = [...foraPorDecisao];
  for (const [k, a] of Object.entries(porAba)) {
    for (const cod of a.codigos) {
      if (suspeitas.has(k)) { excluidas.push(cod); continue; }
      if (tabela[cod]) { erros.push(`codigo ${cod} repetido (aba "${a.nome}")`); continue; }
      tabela[cod] = a.cabines;
    }
  }
  if (comFirts.length) avisos.unshift(`rotulo "FIRTS" (erro de digitacao de FIRST) lido como Primeira Classe em ${comFirts.length} abas`);
  for (const k of Object.keys(NOME_PARA_IATA)) if (!vistos.has(k)) avisos.push(`a planilha nao tem mais a aba "${k}" (as cias dela deixam de ter tabela propria)`);
  const ordenada = {};
  for (const cod of Object.keys(tabela).sort()) ordenada[cod] = tabela[cod];
  return { tabela: ordenada, avisos, erros, excluidas: excluidas.sort() };
}

const selo = (tabela) => crypto.createHash("sha256").update(JSON.stringify(tabela)).digest("hex").slice(0, 12);

function montarArquivo(tabela, { fonteHash, data, excluidas = [] }) {
  const linhas = Object.entries(tabela).map(([cod, c]) =>
    `  ${/^\d/.test(cod) ? JSON.stringify(cod) : cod}: { E:${JSON.stringify(c.E)}, P:${JSON.stringify(c.P)}, B:${JSON.stringify(c.B)}, F:${JSON.stringify(c.F)} },`);
  return [
    "// [21-core-dados-cabines] Cabine por classe de reserva (RBD) de cada companhia.",
    "// GERADO por ferramentas/gerar-cabines.cjs a partir de brand-fare.xlsx (central-procedimentos). NAO edite a mao:",
    "// rode o gerador (o teste confere o selo abaixo). Cabines: E = Economica, P = Premium Economy, B = Executiva, F = Primeira.",
    `// Fonte: brand-fare.xlsx (sha256 ${fonteHash}) - planilha de ${data}`,
    `const CABINE_POR_CIA_DATA = "${data}";`,
    "const CABINE_POR_CIA = {",
    ...linhas,
    "};",
    "// Codigos de cias cuja aba da planilha tem tabela IDENTICA a de outra cia (copia?): sem tabela propria ate confirmar.",
    `const CABINE_POR_CIA_EXCLUIDAS = ${JSON.stringify(excluidas)};`,
    `const CABINE_POR_CIA_SELO = "${selo(tabela)}";`,
    "",
  ].join("\n");
}

function lerTabelaExistente(arquivo) {
  if (!fs.existsSync(arquivo)) return null;
  try { return new Function(fs.readFileSync(arquivo, "utf8") + "\nreturn CABINE_POR_CIA;")(); } catch (e) { return null; }
}

function diferencas(antiga, nova) {
  const out = [];
  if (!antiga) return ["(nao havia tabela anterior)"];
  for (const cod of Object.keys(nova)) {
    if (!antiga[cod]) { out.push(`+ ${cod}: cia nova na tabela`); continue; }
    for (const cab of CABINES) if (antiga[cod][cab] !== nova[cod][cab]) out.push(`~ ${cod} ${cab}: "${antiga[cod][cab]}" -> "${nova[cod][cab]}"`);
  }
  for (const cod of Object.keys(antiga)) if (!nova[cod]) out.push(`- ${cod}: saiu da tabela`);
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const arg = (n) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : null; };
  const xlsx = arg("brand-fare"), rnm = arg("rnm");
  if (!xlsx || !rnm) { console.error("uso: node ferramentas/gerar-cabines.cjs --brand-fare <xlsx> --rnm <node_modules> [--saida f] [--data AAAA-MM-DD] [--escrever]"); process.exit(2); }
  const saida = path.resolve(arg("saida") || SAIDA_PADRAO);
  const lib = require(path.join(path.resolve(rnm), "read-excel-file", "node", "index.cjs"));
  // a biblioteca so informa as abas na mensagem do erro de "aba nao encontrada"
  const nomes = await lib.readSheet(xlsx, "__nenhuma__").then(() => [], (e) => String(e.message).replace(/^.*Available sheets:\s*/, "").split(/,\s*/));
  if (!nomes.length) { console.error("nao consegui listar as abas de " + xlsx); process.exit(2); }
  const abas = {};
  for (const n of nomes) abas[n] = await lib.readSheet(xlsx, n);

  const bytes = fs.readFileSync(xlsx);
  const fonteHash = crypto.createHash("sha256").update(bytes).digest("hex").slice(0, 12);
  const mt = fs.statSync(xlsx).mtime, p2 = (n) => String(n).padStart(2, "0");
  const data = arg("data") || `${mt.getFullYear()}-${p2(mt.getMonth() + 1)}-${p2(mt.getDate())}`;

  const { tabela, avisos, erros, excluidas } = montarTabela(abas);
  console.log(`cias com tabela: ${Object.keys(tabela).length} codigos IATA, de ${nomes.length - 1} abas`);
  const dif = diferencas(lerTabelaExistente(saida), tabela);
  console.log(`\nmudancas em relacao a ${path.relative(RAIZ, saida)}: ${dif.length}`);
  dif.forEach((d) => console.log("  " + d));
  console.log(`\navisos: ${avisos.length}`); avisos.forEach((a) => console.log("  ! " + a));
  console.log(`erros: ${erros.length}`); erros.forEach((e) => console.log("  X " + e));
  if (erros.length) { console.error("\nNADA gravado: corrija a planilha ou NOME_PARA_IATA."); process.exit(1); }
  if (args.includes("--escrever")) {
    fs.writeFileSync(saida, montarArquivo(tabela, { fonteHash, data, excluidas }));
    console.log("\nGravado: " + saida + "  (rode: node ferramentas/build.cjs)");
  } else {
    console.log("\n(so relatorio; use --escrever para gravar)");
  }
}

module.exports = { NOME_PARA_IATA, CORRECOES_LETRA, GRUPOS_IGUAIS_CONFIRMADOS, cabineDoRotulo, extrairCabinesDaAba, montarTabela, montarArquivo, diferencas, selo, chave };
if (require.main === module) main().catch((e) => { console.error("ERRO:", e.message); process.exit(2); });
