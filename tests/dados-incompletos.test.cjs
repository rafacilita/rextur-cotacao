// Cotacao com dados faltando: o app avisa (faixa vermelha, status, diagnostico do PQ) e pede confirmacao ao COPIAR,
// em vez de deixar sair um e-mail com valores em branco. Caso real: o terminal copiou so a continuacao do PQ ("MD«").
const { readFileSync, readdirSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");

const root = join(__dirname, "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const $ = (app, id) => app.document.getElementById(id);
const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const aguardar = async (cond, ms = 2000) => { for (let i = 0; i < ms / 20 && !cond(); i++) await esperar(20); };
const blocos = (nome) => Array.from(readFileSync(join(root, "exemplos_gds", nome), "utf8").matchAll(/```text\s*([\s\S]*?)```/gi), (m) => m[1].trim());

// O que o operador colou de verdade: itinerario completo, mas do PQ so as paginas de continuacao (sem a linha de preco).
const ITIN_AA = " 1 AA 958O 07DEC 1 GRUMIA SS2  2235  0510   08DEC 2 /DCAA /E\n 2 AA 951I 20DEC 7 JFKGRU SS2  1830  0620   21DEC 1 /DCAA /E";
const PQ_SO_CONTINUACAO = [
  "PQ«", "", "MD«", "",
  "    03 O JFK AA 951I 20DEC 1830  ILX4MHF1        13DEC2607DEC27 02P¥",
  "         GRU",
  "    FARE SOURCE - ATPC",
  "    BAG ALLOWANCE     -GRUMIA-01P/AA/EACH PIECE UP TO 50 POUNDS/23",
  "    KILOGRAMS AND UP TO 62 LINEAR INCHES/158 LINEAR CENTIMETERS",
  "    BAG ALLOWANCE     -JFKGRU-02P/AA/EACH PIECE UP TO 70 POUNDS/32",
  "    KILOGRAMS AND UP TO 62 LINEAR INCHES/158 LINEAR CENTIMETERS",
  "    EMBARGOES-APPLY TO EACH PASSENGER                              ¥", "",
  "MD«", "",
  "    GRUMIA JFKGRU-AA                                               ¥",
  "    PET IN CABIN NOT PERMITTED",
  "    2DBH 2DBH *A1A 1644/01DEC26                        PRICE-SYSTEM",
].join("\n");

function novoApp({ dialogo = false } = {}) {
  const app = new JSDOM(html, { runScripts: "dangerously", url: "https://cotacao.test/", pretendToBeVisual: true }).window;
  if (dialogo) {
    app.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); this.returnValue = ""; };
    app.HTMLDialogElement.prototype.close = function (v) { if (v !== undefined) this.returnValue = v; this.removeAttribute("open"); this.dispatchEvent(new app.Event("close")); };
  }
  // area de transferencia simulada: registra o que foi copiado
  app.copiados = [];
  app.Blob = class { constructor(partes, opt) { this.conteudo = partes.join(""); this.type = opt.type; } };
  app.ClipboardItem = class { constructor(itens) { this.itens = itens; } };
  Object.defineProperty(app.navigator, "clipboard", { value: { write: async (itens) => { app.copiados.push(itens[0].itens["text/html"].conteudo); } }, configurable: true });
  return app;
}
function cotacao(app, { itin, mascara }) {
  $(app, "itin").value = itin;
  $(app, "maskADT").value = mascara;
  $(app, "qADT").value = "1"; $(app, "qCHD").value = "0"; $(app, "qINF").value = "0";
  app.refreshPaxUI();
  app.setFxRate(5.4321, { source: "BCB" }, false);
  $(app, "fldLOC").value = "XYZ789";
  $(app, "payFaturado").checked = true;   // forma de pagamento e obrigatoria
  app.eval(`(function(){ const t = $("itin").value;
    const segs = parseItinerary(t, detectGDSFromItin(t), inferYearFromText(t)).filter(s => s && !s.surface);
    cabinConfirmState = { itinText: t, cabins: segs.map(() => "Econômica") };
    facilidadesCiente = t + "|AA"; })()`);        // o aviso das facilidades nao faz parte destes testes
  return app;
}
function cotacaoDeExemplo(app, nome) {
  const raw = blocos(nome).join("\n\n");
  $(app, "itin").value = raw; $(app, "maskAll").value = raw;
  app.applyCombinedPricingInput({ overwrite: true, announce: false });
  $(app, "payFaturado").checked = true;   // forma de pagamento e obrigatoria
  for (const t of ["ADT", "CHD", "INF"]) {
    const q = $(app, "q" + t);
    if ($(app, "mask" + t).value.trim() && !(+q.value)) q.value = "1";
    else if (!$(app, "mask" + t).value.trim() && t === "ADT" && ($(app, "maskCHD").value.trim() || $(app, "maskINF").value.trim())) q.value = "0";
  }
  app.refreshPaxUI();
  app.setFxRate(5.4321, { source: "BCB" }, false);
  $(app, "fldLOC").value = "XYZ789";
  app.eval(`(function(){ const t = $("itin").value;
    const segs = parseItinerary(t, detectGDSFromItin(t), inferYearFromText(t)).filter(s => s && !s.surface);
    cabinConfirmState = { itinText: t, cabins: segs.map(() => "Econômica") };
    facilidadesCiente = t + "|" + (mandatariaDaTela().cia || ""); })()`);
  return app;
}

test("PQ so com a continuacao (MD«): o leitor diagnostica a causa, nao so 'tarifa nao identificada'", () => {
  const app = novoApp();
  const r = app.parsePricingSabre(PQ_SO_CONTINUACAO);
  assert.equal(r.totalBRL, null);
  assert.equal(r.diagnostico, "SO_CONTINUACAO");
  // texto qualquer, sem nada de PQ: sem diagnostico especifico
  assert.equal(app.parsePricingSabre("qualquer coisa").diagnostico, null);
  // PQ completo (com a linha de preco): le o valor e nao diagnostica nada
  const ok = app.parsePricingSabre("USD614.00       BRL3088.60      959.73XT          BRL4048.33ADT\nBAG ALLOWANCE -GRUMIA-01P/AA");
  assert.equal(ok.totalBRL, 4048.33);
  assert.ok(!ok.diagnostico);
  app.close();
});

test("cotacao com PQ so de continuacao: aviso especifico, lista do que falta e nenhuma soma parcial", () => {
  const app = cotacao(novoApp(), { itin: ITIN_AA, mascara: PQ_SO_CONTINUACAO });
  app.build();
  const m = app._lastQuote.meta;
  assert.deepEqual(Array.from(m.incompleta), ["ADT: sem valores (tarifa, taxas e total)"]);
  const w = m.warnings.join(" | ");
  assert.match(w, /ADT: a máscara colada parece ser só a continuação do PQ \(páginas "MD«"\): falta a primeira página/);
  assert.doesNotMatch(w, /tarifa não identificada\. Confira/, "o aviso generico foi trocado pelo especifico");
  assert.doesNotMatch($(app, "preview").textContent, /Total estimado da cotação/);
  app.close();
});

test("tela: faixa vermelha sobre o e-mail (fora do HTML dele) e status 'INCOMPLETA' ao gerar", async () => {
  const app = cotacao(novoApp(), { itin: ITIN_AA, mascara: PQ_SO_CONTINUACAO });
  const banner = $(app, "incompletoBanner");
  assert.equal(banner.hidden, true, "antes de gerar nao ha faixa");
  $(app, "btnBuild").click();
  await aguardar(() => !banner.hidden);
  assert.equal(banner.hidden, false);
  assert.match(banner.textContent, /Cotação INCOMPLETA: não envie assim/);
  assert.match(banner.textContent, /ADT: sem valores/);
  assert.match($(app, "statusPill").textContent, /Prévia INCOMPLETA/);
  // so para o operador: a faixa nao esta dentro do e-mail copiavel
  assert.equal($(app, "preview").contains(banner), false);
  assert.doesNotMatch($(app, "preview").dataset.html, /INCOMPLETA|não envie/i);
  $(app, "btnClear").click();
  assert.equal(banner.hidden, true, "Limpar tira a faixa");
  app.close();
});

test("copiar cotacao incompleta pede confirmacao: 'Voltar e corrigir' (ou ESC) nao copia; 'Copiar mesmo assim' copia", async () => {
  const app = cotacao(novoApp({ dialogo: true }), { itin: ITIN_AA, mascara: PQ_SO_CONTINUACAO });
  const dlg = $(app, "incompletoModal");
  $(app, "btnBuild").click();
  await aguardar(() => !$(app, "incompletoBanner").hidden);
  // 1) Voltar e corrigir
  $(app, "btnCopy").click();
  await aguardar(() => dlg.hasAttribute("open"));
  assert.equal(dlg.hasAttribute("open"), true, "o popup abre");
  assert.match($(app, "incompletoModalLista").textContent, /ADT: sem valores/);
  dlg.close("voltar");
  await aguardar(() => /Cópia cancelada/.test($(app, "statusPill").textContent));
  assert.match($(app, "statusPill").textContent, /Cópia cancelada: a cotação está incompleta/);
  assert.equal(app.copiados.length, 0, "nada foi para a area de transferencia");
  // 2) ESC (fecha sem valor) tambem nao copia
  $(app, "btnCopy").click();
  await aguardar(() => dlg.hasAttribute("open"));
  dlg.close();
  await esperar(50);
  assert.equal(app.copiados.length, 0);
  // 3) Copiar mesmo assim
  $(app, "btnCopy").click();
  await aguardar(() => dlg.hasAttribute("open"));
  dlg.close("copiar");
  await aguardar(() => app.copiados.length === 1);
  assert.equal(app.copiados.length, 1);
  assert.equal(app.copiados[0], $(app, "preview").dataset.html);
  assert.match($(app, "statusPill").textContent, /HTML copiado/);
  app.close();
});

test("cotacao completa: copia direto, sem faixa e sem pergunta", async () => {
  const app = cotacaoDeExemplo(novoApp({ dialogo: true }), "sabre_adt_chd_inf_bagagem_distinta_am.txt");
  $(app, "btnBuild").click();
  await aguardar(() => !!($(app, "preview").dataset.html || "").trim());
  assert.equal(Array.from(app._lastQuote.meta.incompleta).length, 0);
  assert.equal($(app, "incompletoBanner").hidden, true);
  $(app, "btnCopy").click();
  await aguardar(() => app.copiados.length === 1);
  assert.equal(app.copiados.length, 1);
  assert.equal($(app, "incompletoModal").hasAttribute("open"), false, "nao perguntou nada");
  app.close();
});

test("exemplos reais: os 10 completos seguem sem aviso de incompleta (nenhum falso positivo)", () => {
  const completos = ["amadeus_adt_chd_inf_bagagem_distinta_am.txt", "amadeus_cny_adt_chd_inf.txt", "amadeus_fqq_cabecalho_curto_cny.txt",
    "amadeus_fqq_combinado_eur.txt", "sabre_adt_chd_inf_bagagem_distinta_am.txt", "sabre_bagagem_por_segmento_am_4trechos.txt",
    "sabre_bagagem_variavel.txt", "sabre_origem_exterior_eur_virada_ano.txt", "sabre_visual_yq_pq_paginado.txt", "sabre_wp_pq_combinado_jpy.txt"];
  for (const f of completos) {
    const app = cotacaoDeExemplo(novoApp(), f);
    app.build();
    assert.deepEqual(Array.from(app._lastQuote.meta.incompleta), [], f);
    app.close();
  }
});

test("exemplos que so tem PNR/itinerario ou so a tarifa: viram incompletos (e dizem o que falta)", () => {
  const sempreco = cotacaoDeExemplo(novoApp(), "sabre_pnr_simples.txt");
  sempreco.build();
  assert.deepEqual(Array.from(sempreco._lastQuote.meta.incompleta), ["ADT: sem valores (tarifa, taxas e total)"]);
  const semitin = cotacaoDeExemplo(novoApp(), "sabre_tarifa_xt.txt");
  semitin.build();
  assert.match(Array.from(semitin._lastQuote.meta.incompleta).join("|"), /Itinerário: nenhum trecho aéreo reconhecido/);
  sempreco.close(); semitin.close();
});
