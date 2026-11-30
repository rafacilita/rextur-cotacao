#!/usr/bin/env node
/* Gera src/script/22-core-dados-facilidades.js (o que cada companhia oferece: ADVP, tarifa 24h, fare match, ...)
 * a partir da planilha facilidades-cias.xlsx (central-procedimentos). A planilha NAO vai para o repositorio.
 * So as colunas de facilidade e procedimento (A-C) sao lidas: os CONTATOS das cias (nomes, e-mails, telefones das
 * outras colunas) nunca entram.
 *
 * Uso:
 *   node ferramentas/gerar-facilidades.cjs --facilidades <facilidades-cias.xlsx> --rnm <node_modules com read-excel-file>
 *        [--saida <arquivo>] [--data AAAA-MM-DD] [--escrever]
 *
 * Por padrao SO MOSTRA O RELATORIO. Grava apenas com --escrever, e nunca grava se houver erro:
 *   - aba de cia que nao esta em NOME_PARA_IATA (cia nova: informe o codigo IATA)
 *   - telefone num texto de procedimento
 * Avisos (nao travam): e-mail no texto, palavra que pode ser nome de pessoa, facilidade nova na planilha.
 */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const cab = require("./gerar-cabines.cjs");

const RAIZ = path.join(__dirname, "..");
const SAIDA_PADRAO = path.join(RAIZ, "src", "script", "22-core-dados-facilidades.js");
const { chave } = cab;

// Abas da facilidades-cias que juntam cias (a de cabines separa). Demais nomes seguem NOME_PARA_IATA de gerar-cabines.
const NOME_PARA_IATA = Object.assign({}, cab.NOME_PARA_IATA, {
  "AIR FRANCE - KLM": ["AF", "KL"], "BRITSH - IBERIA": ["BA", "IB"], "LUFTHANSA - SWISS": ["LH", "LX"],
});
for (const sep of ["AIR FRANCE", "KLM", "BRITSH", "IBERIA", "LUFTHANSA", "SWISS"]) delete NOME_PARA_IATA[sep];

// Nome mostrado no aviso (as abas da planilha sao MAIUSCULAS e mal escritas: nao da para derivar a caixa certa, ex.: KLM).
// Aba nova sem nome aqui usa o nome da aba e gera aviso.
const NOMES_EXIBICAO = {
  "AEROLINEAS": "Aerolíneas Argentinas", "AEROMEXICO": "Aeroméxico", "AIR CANADA": "Air Canada", "AIR EUROPA": "Air Europa",
  "AMERICAN AIRLINES": "American Airlines", "AIR FRANCE - KLM": "Air France - KLM", "ANA": "ANA", "AVIANCA": "Avianca",
  "AZUL": "Azul", "BOA": "Boliviana de Aviación (BoA)", "BRITSH - IBERIA": "British Airways - Iberia", "COPA": "Copa Airlines",
  "DELTA": "Delta", "EMIRATES": "Emirates", "ETHIOPIAN": "Ethiopian", "GOL": "GOL", "ITA": "ITA Airways", "JAL": "JAL",
  "JETSMART": "JetSMART", "KOREAN": "Korean Air", "LATAM": "LATAM", "LUFTHANSA - SWISS": "Lufthansa - Swiss",
  "QATAR": "Qatar Airways", "SKY": "SKY Airline", "SOUTH AFRICAN": "South African Airways", "TAAG": "TAAG",
  "TAP": "TAP Air Portugal", "TURKISH": "Turkish Airlines", "UNITED": "United",
};

// Rotulo da linha (sem emoji/acento, maiusculo) -> chave da facilidade
const FACILIDADES = {
  "MULTA": "MULTA", "MIN STAY": "MINSTAY", "REDUCAO DE CLASSE": "REDUCAO", "TARIFA 24HRS": "T24",
  "FARE MATCH": "FAREMATCH", "ADVP": "ADVP", "LISTA DE ESPERA": "LISTA", "BAGAGEM": "BAGAGEM",
  "ASSENTO": "ASSENTO", "SALA VIP": "VIP", "VOUCHER / DESCONTO": "VOUCHER", "CORRECT NAME": "CORRECT",
  "CHANGE NAME": "CHANGE", "EXTENSAO DE VALIDADE DE BILHETE": "EXTENSAO", "REEMISSAO DENTRO DAS 24HRS DA EMISSAO": "REEMISSAO24",
  "REEMBOLSO - NAO VOADO": "REEMBOLSONV", "PERMITE DEIXAR BILHETE EM ABERTO?": "OPENTICKET", "REMARCACAO": "REMARCACAO",
};
const IGNORADOS = new Set(["VOLTAR AO MENU", "MAIS POLITICAS", "MATERIAL DE APOIO", "INFORMATIVOS"]);

const limpa = (v) => (v == null ? "" : String(v).replace(/\s+/g, " ").trim());
const rotuloLimpo = (v) => chave(limpa(v)).replace(/^[^A-Z0-9]+/, "").trim();

// Palavras que aparecem nos procedimentos e NAO sao nome de pessoa (para a heuristica de "possivel nome")
const PALAVRAS_OK = new Set(["Entrar", "Contato", "Contas", "Executivo", "Executiva", "Comercial", "Solicitar", "Acionar", "Confirmar", "Tentar",
  "Budget", "Value", "Funds", "Forms", "Sales", "Link", "Portal", "Privado", "Delta", "Iberia", "Somente", "Analise", "Aplicavel",
  "Preferencial", "Waiver", "Jetstream", "Solution", "Center", "Regras", "Aqui", "Mediante", "Carta", "Documentacao", "Correcao", "Alteracao",
  "Gerencia", "Gerentes", "Atendimento", "Concorrencia", "Apresentar", "Menor", "Disponivel", "Troca", "Direto", "Sistema", "Confirmacao",
  "Mensal", "Experts", "Cota", "Regras", "Tarifa", "Light", "Dif", "Maior", "Igual", "Multa", "Morte", "Doenca", "Email", "Suporte", "Formulario",
  "Podera", "Isenta", "Taxa", "Letras", "Site", "Call", "Center", "Casos", "Avaliar", "Possibilidade", "Caso",
  "Premium", "Economy", "Indoor", "Avianca", "Trade", "Brasil"]);

// Palavras que sao nome de pessoa na planilha e saem do texto: { palavra: substituto }. Decisao explicita de quem mantem os dados.
// A lista NAO fica no repositorio (escrever o nome aqui o publicaria): vem de ferramentas/substituicoes.local.json
// (gitignored), no formato { "Sobrenome": "contato indicado na planilha" }. Sem o arquivo, qualquer palavra
// suspeita de ser nome vira ERRO e o gerador nao grava.
const ARQUIVO_SUBSTITUICOES = path.join(__dirname, "substituicoes.local.json");
function lerSubstituicoesLocais() {
  try { return JSON.parse(fs.readFileSync(ARQUIVO_SUBSTITUICOES, "utf8")); } catch (e) { return {}; }
}

// linhas = matriz da aba (le so as colunas A-C). Devolve { f, avisos, erros }
function extrairFacilidadesDaAba(linhas, nomeAba = "?", opcoes = {}) {
  const SUBSTITUICOES = opcoes.substituicoes || {};
  const avisos = [], erros = [], f = {};
  let viuLinha = false;
  for (const r of linhas) {
    const rot = rotuloLimpo(r[0]);
    if (!rot || IGNORADOS.has(rot)) continue;
    const sn = chave(limpa(r[1]));
    const proc = limpa(r[2]);
    const k = FACILIDADES[rot];
    if (!k) {
      if (sn === "SIM" || sn === "NAO") avisos.push(`${nomeAba}: facilidade nova na planilha "${limpa(r[0])}" (ignorada; acrescente em FACILIDADES se quiser usar)`);
      continue;
    }
    if (sn !== "SIM" && sn !== "NAO") continue;       // "-" ou vazio: cia sem dados nessa linha
    viuLinha = true;
    if (sn === "SIM") f[k] = proc;
  }
  // Sanitizacao: o texto vai para dentro da calculadora, entao NAO pode levar contato pessoal.
  const texto = Object.values(f).join(" | ");
  if (/(\(\s?\d{2}\s?\)\s?\d{4,5}[- ]?\d{4})|(\b0800[ \d-]{6,})|(\+\d{2}[\d ()-]{8,})/.test(texto)) erros.push(`${nomeAba}: telefone em texto de procedimento (retire da planilha)`);
  const emails = new Set();
  const substituidas = new Set();
  for (const k2 of Object.keys(f)) {
    f[k2] = f[k2].replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, (m) => { emails.add(m); return "[e-mail na planilha]"; });
    for (const [de, para] of Object.entries(SUBSTITUICOES)) {
      const rx = new RegExp("\\b" + de + "\\b", "g");
      if (rx.test(f[k2])) { f[k2] = f[k2].replace(rx, para); substituidas.add(de); }
    }
  }
  if (emails.size) avisos.push(`${nomeAba}: ${emails.size} e-mail(s) trocado(s) por "[e-mail na planilha]" (${[...emails].join(", ")})`);
  if (substituidas.size) avisos.push(`${nomeAba}: nome(s) trocado(s) por SUBSTITUICOES (${[...substituidas].join(", ")})`);
  const nomes = new Set();
  for (const [k2, t] of Object.entries(f)) {
    t.split(/\s+/).forEach((p, i) => {
      const w = p.replace(/[^A-Za-zÀ-ÿ]/g, "");
      if (i === 0 || w.length < 4 || !/^[A-ZÀ-Ý][a-zà-ÿ]+$/.test(w)) return;
      if (PALAVRAS_OK.has(w) || PALAVRAS_OK.has(chave(w).charAt(0) + chave(w).slice(1).toLowerCase())) return;
      nomes.add(`${k2}:"${w}"`);
    });
  }
  if (nomes.size) erros.push(`${nomeAba}: palavra que pode ser nome de pessoa -> ${[...nomes].join(", ")} (aprove em PALAVRAS_OK, ou troque em ferramentas/substituicoes.local.json, ou corrija a planilha)`);
  return { f: viuLinha ? f : null, avisos, erros };
}

function montarTabela(abas, opcoes = {}) {
  const avisos = [], erros = [], tabela = {}, vistos = new Set();
  for (const [nome, linhas] of Object.entries(abas)) {
    const k = chave(nome);
    if (k === "MENU") continue;
    const codigos = NOME_PARA_IATA[k];
    if (!codigos) { erros.push(`aba "${nome}" nao esta em NOME_PARA_IATA (cia nova? informe o codigo IATA)`); continue; }
    vistos.add(k);
    if (!NOMES_EXIBICAO[k]) avisos.push(`${nome}: sem nome de exibicao em NOMES_EXIBICAO (usando o nome da aba)`);
    const r = extrairFacilidadesDaAba(linhas, nome, opcoes);
    avisos.push(...r.avisos); erros.push(...r.erros);
    if (r.f === null) avisos.push(`${nome}: sem nenhuma facilidade preenchida na planilha (o aviso dira "sem facilidades cadastradas")`);
    for (const cod of codigos) {
      if (tabela[cod]) { erros.push(`codigo ${cod} repetido (aba "${nome}")`); continue; }
      tabela[cod] = { n: NOMES_EXIBICAO[k] || k, f: r.f };
    }
  }
  for (const k of Object.keys(NOME_PARA_IATA)) if (!vistos.has(k)) avisos.push(`a planilha nao tem mais a aba "${k}"`);
  const ordenada = {};
  for (const cod of Object.keys(tabela).sort()) ordenada[cod] = tabela[cod];
  return { tabela: ordenada, avisos, erros };
}

const selo = (tabela) => crypto.createHash("sha256").update(JSON.stringify(tabela)).digest("hex").slice(0, 12);

function montarArquivo(tabela, { fonteHash, data }) {
  const linhas = Object.entries(tabela).map(([cod, c]) =>
    `  ${/^\d/.test(cod) ? JSON.stringify(cod) : cod}: ${JSON.stringify(c)},`);
  return [
    "// [22-core-dados-facilidades] O que cada companhia oferece (ADVP, tarifa 24h, fare match, ...) e como pedir.",
    "// GERADO por ferramentas/gerar-facilidades.cjs a partir de facilidades-cias.xlsx (central-procedimentos). NAO edite",
    "// a mao: rode o gerador (o teste confere o selo abaixo). n = nome da aba; f = so as facilidades com \"Sim\" (texto do",
    "// procedimento); f:null = cia sem nada preenchido. Contatos das cias NAO entram aqui.",
    `// Fonte: facilidades-cias.xlsx (sha256 ${fonteHash}) - planilha de ${data}`,
    `const FACILIDADES_POR_CIA_DATA = "${data}";`,
    "const FACILIDADES_POR_CIA = {",
    ...linhas,
    "};",
    `const FACILIDADES_POR_CIA_SELO = "${selo(tabela)}";`,
    "",
  ].join("\n");
}

function lerTabelaExistente(arquivo) {
  if (!fs.existsSync(arquivo)) return null;
  try { return new Function(fs.readFileSync(arquivo, "utf8") + "\nreturn FACILIDADES_POR_CIA;")(); } catch (e) { return null; }
}

function diferencas(antiga, nova) {
  if (!antiga) return ["(nao havia tabela anterior)"];
  const out = [];
  for (const cod of Object.keys(nova)) {
    if (!antiga[cod]) { out.push(`+ ${cod}: cia nova`); continue; }
    if (antiga[cod].n !== nova[cod].n) out.push(`~ ${cod} nome: "${antiga[cod].n}" -> "${nova[cod].n}"`);
    const a = antiga[cod].f || {}, b = nova[cod].f || {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (!(k in a)) out.push(`+ ${cod} ${k}: passou a oferecer ("${b[k]}")`);
      else if (!(k in b)) out.push(`- ${cod} ${k}: deixou de oferecer`);
      else if (a[k] !== b[k]) out.push(`~ ${cod} ${k}: "${a[k]}" -> "${b[k]}"`);
    }
  }
  for (const cod of Object.keys(antiga)) if (!nova[cod]) out.push(`- ${cod}: saiu da tabela`);
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const arg = (n) => { const i = args.indexOf("--" + n); return i >= 0 ? args[i + 1] : null; };
  const xlsx = arg("facilidades"), rnm = arg("rnm");
  if (!xlsx || !rnm) { console.error("uso: node ferramentas/gerar-facilidades.cjs --facilidades <xlsx> --rnm <node_modules> [--saida f] [--data AAAA-MM-DD] [--escrever]"); process.exit(2); }
  const saida = path.resolve(arg("saida") || SAIDA_PADRAO);
  const lib = require(path.join(path.resolve(rnm), "read-excel-file", "node", "index.cjs"));
  const nomes = await lib.readSheet(xlsx, "__nenhuma__").then(() => [], (e) => String(e.message).replace(/^.*Available sheets:\s*/, "").split(/,\s*/));
  if (!nomes.length) { console.error("nao consegui listar as abas de " + xlsx); process.exit(2); }
  const abas = {};
  for (const n of nomes) abas[n] = (await lib.readSheet(xlsx, n)).map((r) => [r[0], r[1], r[2]]);   // so colunas A-C: sem contatos
  const fonteHash = crypto.createHash("sha256").update(fs.readFileSync(xlsx)).digest("hex").slice(0, 12);
  const mt = fs.statSync(xlsx).mtime, p2 = (n) => String(n).padStart(2, "0");
  const data = arg("data") || `${mt.getFullYear()}-${p2(mt.getMonth() + 1)}-${p2(mt.getDate())}`;
  const substituicoes = lerSubstituicoesLocais();
  console.log(`substituicoes locais: ${Object.keys(substituicoes).length} (${path.relative(RAIZ, ARQUIVO_SUBSTITUICOES)})`);
  const { tabela, avisos, erros } = montarTabela(abas, { substituicoes });
  console.log(`cias: ${Object.keys(tabela).length} codigos IATA, de ${nomes.length - 1} abas`);
  const dif = diferencas(lerTabelaExistente(saida), tabela);
  console.log(`\nmudancas em relacao a ${path.relative(RAIZ, saida)}: ${dif.length}`); dif.forEach((d) => console.log("  " + d));
  console.log(`\navisos: ${avisos.length}`); avisos.forEach((a) => console.log("  ! " + a));
  console.log(`erros: ${erros.length}`); erros.forEach((e) => console.log("  X " + e));
  if (erros.length) { console.error("\nNADA gravado: corrija a planilha ou NOME_PARA_IATA."); process.exit(1); }
  if (args.includes("--escrever")) { fs.writeFileSync(saida, montarArquivo(tabela, { fonteHash, data })); console.log("\nGravado: " + saida + "  (rode: node ferramentas/build.cjs)"); }
  else console.log("\n(so relatorio; use --escrever para gravar)");
}

module.exports = { NOME_PARA_IATA, NOMES_EXIBICAO, FACILIDADES, extrairFacilidadesDaAba, montarTabela, montarArquivo, diferencas, selo };
if (require.main === module) main().catch((e) => { console.error("ERRO:", e.message); process.exit(2); });
