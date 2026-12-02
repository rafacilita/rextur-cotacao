// Cia mandataria (a que emite) e aviso obrigatorio "o que a cia oferece" (ADVP, tarifa 24h, fare match, ...).
// Dados: planilha facilidades-cias (ferramentas/gerar-facilidades.cjs). O aviso e so para o operador.
const { readFileSync, readdirSync, existsSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const ger = require("../ferramentas/gerar-facilidades.cjs");

const root = join(__dirname, "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const $ = (app, id) => app.document.getElementById(id);
const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const clone = (x) => JSON.parse(JSON.stringify(x));
const blocos = (nome) => Array.from(readFileSync(join(root, "exemplos_gds", nome), "utf8").matchAll(/```text\s*([\s\S]*?)```/gi), (m) => m[1].trim());

function novoApp({ dialogo = false } = {}) {
  const app = new JSDOM(html, { runScripts: "dangerously", url: "https://cotacao.test/" }).window;
  if (dialogo) {   // o jsdom nao tem <dialog>.showModal: simula (o navegador fecha o dialogo no submit do form)
    app.HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); this.returnValue = ""; };
    app.HTMLDialogElement.prototype.close = function (v) { if (v !== undefined) this.returnValue = v; this.removeAttribute("open"); this.dispatchEvent(new app.Event("close")); };
  }
  return app;
}
const seg = (airline, org, dst, extra = {}) => Object.assign({ airline, org, dst, surface: false }, extra);
const det = (app, segs, texto = "") => clone(app.detectarMandataria(segs, texto));

// ---- regra da mandataria ----
test("mandataria: exemplo do usuario (MGF-GRU LA, GRU-MIA AA, MIA-PHX B6) = AA, a 1a cia em trecho internacional", () => {
  const app = novoApp();
  const r = det(app, [seg("LA", "MGF", "GRU"), seg("AA", "GRU", "MIA"), seg("B6", "MIA", "PHX")]);
  assert.equal(r.cia, "AA");
  assert.equal(r.criterio, "INTERNACIONAL");
  assert.equal(r.semInternacional, false);
  app.close();
});

test("mandataria: vale o codigo do voo (code-share), minusculas e trechos de superficie sao ignorados", () => {
  const app = novoApp();
  assert.equal(det(app, [seg("la", "GRU", "MAD")]).cia, "LA");
  assert.equal(det(app, [{ airline: "", org: "MAD", dst: "BIO", surface: true }, seg("IB", "BIO", "MAD"), seg("IB", "MAD", "GRU")]).cia, "IB");
  app.close();
});

test("mandataria: o que o GDS declara como validadora tem prioridade, e divergencia e sinalizada", () => {
  const app = novoApp();
  const segs = [seg("AA", "GRU", "MIA")];
  const a = det(app, segs, "FQQ01\nVALIDATING CARRIER DL - RE\n");
  assert.deepEqual([a.cia, a.criterio, a.declarada, a.porRegra, a.divergente], ["DL", "GDS", "DL", "AA", true]);
  const b = det(app, segs, "VALIDATING CARRIER - AA");
  assert.deepEqual([b.cia, b.criterio, b.divergente], ["AA", "GDS", false]);
  // LA e JJ sao a mesma LATAM (mesma aba da planilha): nao e divergencia
  const c = det(app, [seg("LA", "GRU", "MXP")], "VALIDATING CARRIER JJ");
  assert.deepEqual([c.cia, c.divergente], ["JJ", false]);
  app.close();
});

test("mandataria: itinerario nacional cai na 1a cia, aeroporto fora da tabela e avisado, sem trechos = sem cia", () => {
  const app = novoApp();
  const n = det(app, [seg("G3", "GRU", "CWB"), seg("LA", "CWB", "GRU")]);
  assert.deepEqual([n.cia, n.criterio, n.semInternacional], ["G3", "PRIMEIRA", true]);
  const d = det(app, [seg("LA", "GRU", "ZZZ")]);
  assert.deepEqual(d.desconhecidos, ["ZZZ"]);
  assert.equal(det(app, []).cia, null);
  assert.equal(det(app, null).cia, null);
  app.close();
});

test("mandataria: correcao manual vale; codigo invalido e ignorado (volta a automatica)", () => {
  const app = novoApp();
  const segs = [seg("AA", "GRU", "MIA")];
  const m = clone(app.mandatariaEfetiva(segs, "", "dl"));
  assert.deepEqual([m.cia, m.criterio, m.automatica], ["DL", "MANUAL", "AA"]);
  assert.equal(clone(app.mandatariaEfetiva(segs, "", "D")).cia, "AA");
  assert.equal(clone(app.mandatariaEfetiva(segs, "", "")).criterio, "INTERNACIONAL");
  assert.equal(clone(app.mandatariaEfetiva(segs, "", " 4m ")).cia, "4M");
  app.close();
});

test("mandataria: nos exemplos reais, bate com a validadora que o GDS declara (9 exemplos)", () => {
  const app = novoApp();
  let comDeclarada = 0;
  for (const f of readdirSync(join(root, "exemplos_gds")).filter((x) => x.endsWith(".txt"))) {
    const bs = blocos(f); if (!bs.length) continue;
    const texto = bs.join("\n\n"), t = bs[0];
    const segs = Array.from(app.parseItinerary(t, app.detectGDSFromItin(t), app.inferYearFromText(t)).filter((s) => s && !s.surface), (s) => ({ airline: s.airline, org: s.org, dst: s.dst }));
    if (!segs.length) continue;
    const semGds = clone(app.detectarMandataria(segs, ""));
    assert.ok(semGds.cia, f + ": toda cotacao com trechos tem mandataria");
    const decl = app.ciaValidadoraDoGds(texto);
    if (decl) { comDeclarada++; assert.equal(app.mesmaCia(decl, semGds.cia), true, `${f}: GDS diz ${decl}, regra diz ${semGds.cia}`); }
  }
  assert.ok(comDeclarada >= 9, "esperava ao menos 9 exemplos com validadora declarada, achei " + comDeclarada);
  app.close();
});

test("aeroportos do Brasil: a lista do nucleo e exatamente o bloco Brasil de IATA_NAMES", () => {
  const src = readFileSync(join(root, "src", "script", "20-core-dados.js"), "utf8");
  const ini = src.indexOf("// ── Brasil"), fim = src.indexOf("// ── América do Sul");
  const bloco = [...src.slice(ini, fim).matchAll(/^\s{2}([A-Z]{3}):/gm)].map((m) => m[1]).sort();
  const app = novoApp();
  assert.deepEqual([...app.eval("Array.from(AEROPORTOS_BRASIL)")].sort(), bloco);
  app.close();
});

// ---- o que a cia oferece ----
test("facilidades: Delta mostra so o que ajuda a vender, na ordem do aviso (sem multa nem troca de nome)", () => {
  const app = novoApp();
  const f = clone(app.facilidadesDaCia("DL"));
  assert.equal(f.estado, "OK");
  assert.deepEqual(f.itens.map((i) => i.chave), ["ADVP", "T24", "MINSTAY", "REDUCAO", "LISTA", "ASSENTO", "VOUCHER"]);
  assert.match(f.itens[0].texto, /GSS/);
  assert.equal(f.itens.some((i) => /MULTA|CORRECT|CHANGE/.test(i.chave)), false);
  app.close();
});

test("facilidades: cia sem ADVP na planilha nao ganha ADVP (American: so tarifa 24h); estados sem dados", () => {
  const app = novoApp();
  assert.deepEqual(clone(app.facilidadesDaCia("AA").itens.map((i) => i.chave)), ["T24"]);
  assert.equal(app.facilidadesDaCia("QR").estado, "SEM_DADOS");        // aba em branco na planilha
  assert.equal(app.facilidadesDaCia("CA").estado, "SEM_CIA");          // cia que nao esta na planilha
  assert.equal(app.facilidadesDaCia("").estado, "SEM_CIA");
  assert.equal(app.facilidadesDaCia("AD").estado, "NENHUMA");          // Azul: so multa/nome, nada de venda
  assert.equal(app.facilidadesDaCia("jj").nome, "LATAM");
  app.close();
});

test("facilidades: o nome mostrado de cada cia e o nome de exibicao explicito (siglas como KLM e ANA intactas)", async () => {
  const app = novoApp();
  const tab = JSON.parse(app.eval("JSON.stringify(FACILIDADES_POR_CIA)"));
  const permitidos = new Set(Object.values(ger.NOMES_EXIBICAO));
  for (const [cod, c] of Object.entries(tab)) assert.ok(permitidos.has(c.n), `${cod}: "${c.n}" nao e um nome de exibicao`);
  assert.equal(app.facilidadesDaCia("KL").nome, "Air France - KLM");
  assert.equal(app.facilidadesDaCia("NH").nome, "ANA");
  assert.equal(app.facilidadesDaCia("LX").nome, "Lufthansa - Swiss");
  // e e esse nome que aparece no aviso
  const a = cotacao(novoApp({ dialogo: true }), "amadeus_pnr_simples.txt", { mandataria: "KL" });
  await gerarEEsperarAviso(a);
  const corpo = a.document.getElementById("facilidadesModalBody").textContent;
  assert.match(corpo, /Air France - KLM/);
  assert.doesNotMatch(corpo, /Air france|- klm/);
  a.document.getElementById("facilidadesModal").close("ciente");
  a.close(); app.close();
});

test("facilidades: nenhum contato pessoal nos dados (e-mail, telefone, nome da planilha)", () => {
  const app = novoApp();
  const txt = app.eval("JSON.stringify(FACILIDADES_POR_CIA)");
  assert.doesNotMatch(txt, /@/, "e-mail");
  assert.doesNotMatch(txt, /\(\s?\d{2}\s?\)\s?\d{4,5}[- ]?\d{4}|0800/, "telefone");
  // nomes de pessoa que o mantenedor trocou (lista local, fora do git): nenhum pode sobrar nos dados
  const arq = join(root, "ferramentas", "substituicoes.local.json");
  if (existsSync(arq)) for (const nome of Object.keys(JSON.parse(readFileSync(arq, "utf8")))) assert.equal(txt.includes(nome), false, "nome de pessoa nos dados: " + nome);
  app.close();
});

test("facilidades: selo confere, codigos batem com o gerador e a data e valida", () => {
  const app = novoApp();
  const tab = JSON.parse(app.eval("JSON.stringify(FACILIDADES_POR_CIA)"));
  assert.equal(app.eval("FACILIDADES_POR_CIA_SELO"), ger.selo(tab));
  assert.deepEqual(Object.keys(tab).sort(), Object.values(ger.NOME_PARA_IATA).flat().sort());
  assert.match(app.eval("FACILIDADES_POR_CIA_DATA"), /^\d{4}-\d{2}-\d{2}$/);
  app.close();
});

// ---- gerador (funcoes puras) ----
test("gerador: so Sim entra, texto do procedimento fica, 'Nao' e '-' ficam de fora", () => {
  const r = ger.extrairFacilidadesDaAba([
    ["Voltar ao MENU"], ["DELTA", null, "PROCEDIMENTO"],
    ["⚠️ Multa", "Sim", "Via portal"], ["📌 ADVP", "Sim", "Entrar em contato com GSS"], ["🏷️ Fare Match", "Não", ""], ["📅 Tarifa 24hrs", "-", ""],
  ], "DELTA");
  assert.deepEqual(r.f, { MULTA: "Via portal", ADVP: "Entrar em contato com GSS" });
  assert.deepEqual(r.erros, []);
});

test("gerador: e-mail vira '[e-mail na planilha]', telefone e erro, palavra que parece nome e erro, substituicao explicita funciona", () => {
  const a = ger.extrairFacilidadesDaAba([["ADVP", "Sim", "Via e-mail joao.silva@cia.com - caso a caso"]], "X");
  assert.equal(a.f.ADVP, "Via e-mail [e-mail na planilha] - caso a caso");
  assert.match(a.avisos.join("|"), /joao\.silva@cia\.com/);
  const b = ger.extrairFacilidadesDaAba([["ADVP", "Sim", "Ligar (11) 5555-0100"]], "X");
  assert.match(b.erros.join("|"), /telefone/);
  const c = ger.extrairFacilidadesDaAba([["ADVP", "Sim", "Acionar Fulaninho para liberar"]], "X");
  assert.match(c.erros.join("|"), /Fulaninho/);
  // substituicao explicita (vem de arquivo local, nao do repositorio); sem ela a palavra continua sendo erro
  const d = ger.extrairFacilidadesDaAba([["ADVP", "Sim", "Acionar Fulaninho para liberar"]], "X", { substituicoes: { Fulaninho: "contato indicado na planilha" } });
  assert.equal(d.f.ADVP, "Acionar contato indicado na planilha para liberar");
  assert.deepEqual(d.erros, []);
  assert.match(d.avisos.join("|"), /nome\(s\) trocado\(s\)/);
});

test("gerador: aba sem nenhuma facilidade vira f:null; facilidade nova na planilha e aviso; cia nova e erro", () => {
  const vazia = ger.extrairFacilidadesDaAba([["Voltar ao MENU"], ["QATAR", null, "PROCEDIMENTO"], ["⚠️ Multa", "-", ""]], "QATAR");
  assert.equal(vazia.f, null);
  const nova = ger.extrairFacilidadesDaAba([["🆕 Cafezinho", "Sim", "na sala"], ["ADVP", "Sim", "x"]], "X");
  assert.match(nova.avisos.join("|"), /facilidade nova na planilha/);
  assert.deepEqual(nova.f, { ADVP: "x" });
  const t = ger.montarTabela({ "MENU": [["x"]], "CIA NOVA": [["ADVP", "Sim", "x"]], "AIR FRANCE - KLM": [["ADVP", "Sim", "Via budget"]] });
  assert.match(t.erros.join("|"), /aba "CIA NOVA" nao esta em NOME_PARA_IATA/);
  assert.deepEqual([t.tabela.AF.f.ADVP, t.tabela.KL.f.ADVP], ["Via budget", "Via budget"]);
});

test("gerador: arquivo gerado e JS valido, devolve a mesma tabela e o selo bate; diferencas apontam o que mudou", () => {
  const tab = { DL: { n: "DELTA", f: { ADVP: "GSS" } }, QR: { n: "QATAR", f: null } };
  const src = ger.montarArquivo(tab, { fonteHash: "abc", data: "2026-11-30" });
  const lido = new Function(src + "\nreturn { t: FACILIDADES_POR_CIA, selo: FACILIDADES_POR_CIA_SELO };")();
  assert.deepEqual(lido.t, tab);
  assert.equal(lido.selo, ger.selo(tab));
  const d = ger.diferencas(tab, { DL: { n: "DELTA", f: { ADVP: "Portal", T24: "GSS" } }, QR: { n: "QATAR", f: null } });
  assert.ok(d.includes('~ DL ADVP: "GSS" -> "Portal"'));
  assert.ok(d.includes('+ DL T24: passou a oferecer ("GSS")'));
});

// ---- tela ----
function cotacao(app, fixture, { mandataria = "" } = {}) {
  const raw = blocos(fixture).join("\n\n");
  $(app, "itin").value = raw;
  $(app, "maskAll").value = raw;
  app.applyCombinedPricingInput({ overwrite: true, announce: false });
  for (const t of ["ADT", "CHD", "INF"]) {
    const q = $(app, "q" + t);
    if ($(app, "mask" + t).value.trim() && !(+q.value)) q.value = "1";
    else if (!$(app, "mask" + t).value.trim() && t === "ADT" && ($(app, "maskCHD").value.trim() || $(app, "maskINF").value.trim())) q.value = "0";
  }
  app.refreshPaxUI();
  $(app, "fldMarkup").value = ""; $(app, "fldRAV").value = ""; $(app, "fldRC").value = "";
  app.setFxRate(5.4321, { source: "BCB" }, false);
  $(app, "fldLOC").value = "XYZ789";
  $(app, "payCartao").checked = true;
  if (mandataria) $(app, "fldMandataria").value = mandataria;
  app.eval(`(function(){ const t = $("itin").value;
    const segs = parseItinerary(t, detectGDSFromItin(t), inferYearFromText(t)).filter(s => s && !s.surface);
    cabinConfirmState = { itinText: t, cabins: segs.map(() => "Econômica") }; })()`);
  return app;
}
const aguardar = async (cond, ms = 2000) => { for (let i = 0; i < ms / 20 && !cond(); i++) await esperar(20); };

// Clica em Gerar e espera o aviso obrigatorio abrir; devolve o <dialog>.
async function gerarEEsperarAviso(app) {
  const dlg = $(app, "facilidadesModal");
  $(app, "btnBuild").click();
  await aguardar(() => dlg.hasAttribute("open"));
  return dlg;
}

test("tela: ao gerar abre o aviso obrigatorio da mandataria; depois fica um botao para rever (e o campo mostra a automatica)", async () => {
  const app = cotacao(novoApp({ dialogo: true }), "amadeus_pnr_simples.txt");     // LA GRU-MEX
  const btn = $(app, "btnFacilidades");
  assert.equal(btn.hidden, true, "antes de gerar nao ha o que rever");
  assert.equal(app.document.getElementById("facilidadesCard"), null, "sem painel fixo: o e-mail da agencia fica no lugar de sempre");
  assert.equal(app.document.querySelectorAll(".grid > .card").length, 2, "a grade tem so o formulario e o e-mail, como antes");
  const dlg = await gerarEEsperarAviso(app);
  const corpo = $(app, "facilidadesModalBody").textContent;
  assert.match($(app, "facilidadesModalTitulo").textContent, /Antes de enviar/);
  assert.equal($(app, "facilidadesCiente").textContent, "Ciente");
  assert.match(corpo, /LATAM/);
  assert.match(corpo, /Primeira cia em trecho internacional/);
  assert.match(corpo, /Fare match/);
  dlg.close("ciente");
  await aguardar(() => !btn.hidden);
  assert.match(btn.textContent, /^Oportunidades da cia \(LA\) · \d+$/);
  assert.match($(app, "hintMandataria").textContent, /Automática: LA/);
  assert.equal($(app, "fldMandataria").placeholder, "LA");
  // rever pelo botao: mesmo conteudo, titulo e botao de revisao, e o ESC fecha normalmente
  btn.click();
  assert.equal(dlg.hasAttribute("open"), true);
  assert.match($(app, "facilidadesModalBody").textContent, /Fare match/);
  assert.equal($(app, "facilidadesModalTitulo").textContent, "O que a cia oferece");
  assert.equal($(app, "facilidadesCiente").textContent, "Fechar");
  const esc = new app.Event("cancel", { cancelable: true });
  dlg.dispatchEvent(esc);
  assert.equal(esc.defaultPrevented, false, "na revisao o ESC nao e barrado");
  dlg.close();
  app.close();
});

test("tela: correcao manual da mandataria (DL) muda o aviso, e o e-mail da agencia NAO leva nada disso", async () => {
  const app = cotacao(novoApp({ dialogo: true }), "amadeus_pnr_simples.txt", { mandataria: "DL" });
  const dlg = await gerarEEsperarAviso(app);
  assert.equal($(app, "fldMandataria").value, "DL");
  const corpo = $(app, "facilidadesModalBody").textContent;
  assert.match(corpo, /Delta/);
  assert.match(corpo, /Definida manualmente \(a automática seria LA\)/);
  assert.match(corpo, /ADVP \(advance purchase\)/);
  assert.match(corpo, /GSS/);
  assert.match($(app, "hintMandataria").textContent, /Corrigida manualmente \(a automática seria LA\)/);
  await aguardar(() => !!($(app, "preview").dataset.html || "").trim());
  const email = $(app, "preview").dataset.html;
  assert.doesNotMatch(email, /GSS|ADVP|Fare match|mandatária|Mandatária|advance purchase/i, "o aviso e so do operador");
  dlg.close("ciente");
  // o botao acompanha a correcao do campo
  await aguardar(() => !$(app, "btnFacilidades").hidden);
  $(app, "fldMandataria").value = "AA";
  $(app, "fldMandataria").dispatchEvent(new app.Event("input", { bubbles: true }));
  await aguardar(() => /\(AA\)/.test($(app, "btnFacilidades").textContent), 1500);
  assert.match($(app, "btnFacilidades").textContent, /^Oportunidades da cia \(AA\) · 1$/);   // American: so tarifa 24h
  app.close();
});

test("tela: o aviso e um popup obrigatorio: so fecha no Ciente (ESC nao fecha) e nao repete para o mesmo itinerario", async () => {
  const app = cotacao(novoApp({ dialogo: true }), "amadeus_pnr_simples.txt", { mandataria: "DL" });
  const dlg = $(app, "facilidadesModal");
  $(app, "btnBuild").click();
  await aguardar(() => dlg.hasAttribute("open"));
  assert.equal(dlg.hasAttribute("open"), true);
  assert.match($(app, "facilidadesModalBody").textContent, /Delta/);
  assert.match($(app, "facilidadesModalBody").textContent, /ADVP/);
  // ESC (evento cancel) e barrado
  const esc = new app.Event("cancel", { cancelable: true });
  dlg.dispatchEvent(esc);
  assert.equal(esc.defaultPrevented, true);
  assert.equal(app.eval("facilidadesCiente"), null, "ainda nao reconhecido");
  // Ciente
  dlg.close("ciente");
  await aguardar(() => app.eval("facilidadesCiente") !== null);
  assert.equal(app.eval("facilidadesCiente"), $(app, "itin").value + "|DL");
  // mesmo itinerario e mesma mandataria: nao abre de novo
  $(app, "btnBuild").click();
  await esperar(150);
  assert.equal(dlg.hasAttribute("open"), false);
  // mudou a mandataria: o aviso volta
  $(app, "fldMandataria").value = "LA";
  $(app, "btnBuild").click();
  await aguardar(() => dlg.hasAttribute("open"));
  assert.equal(dlg.hasAttribute("open"), true);
  assert.match($(app, "facilidadesModalBody").textContent, /LATAM/);
  dlg.close("ciente");
  app.close();
});

test("tela: cia sem dados na planilha (Qatar) avisa que nao ha facilidades cadastradas; Limpar zera tudo", async () => {
  const app = cotacao(novoApp({ dialogo: true }), "sabre_adt_chd_inf.txt");        // QR (aba em branco)
  const dlg = await gerarEEsperarAviso(app);
  assert.match($(app, "facilidadesModalBody").textContent, /Sem facilidades cadastradas para esta cia/);
  dlg.close("ciente");
  await aguardar(() => !$(app, "btnFacilidades").hidden);
  assert.match($(app, "btnFacilidades").textContent, /^Oportunidades da cia \(QR\) · sem dados$/);
  $(app, "fldMandataria").value = "CA";
  $(app, "btnClear").click();
  assert.equal($(app, "fldMandataria").value, "");
  assert.equal($(app, "btnFacilidades").hidden, true);
  assert.equal(app.eval("facilidadesCiente"), null);
  app.close();
});

test("tela: o campo aceita so letras e numeros em maiusculo; a correcao manual viaja no CRC e reabre o aviso", async () => {
  const a = cotacao(novoApp(), "amadeus_pnr_simples.txt");
  const campo = $(a, "fldMandataria");
  campo.value = "d-l";
  campo.dispatchEvent(new a.Event("input", { bubbles: true }));
  assert.equal(campo.value, "DL");
  const crc = a.currentCRC();
  assert.match(crc, /^CRC1-/);
  const b = novoApp();
  $(b, "crcInput").value = crc;
  $(b, "btnLoadCRC").click();
  await aguardar(() => !$(b, "btnFacilidades").hidden);
  assert.equal($(b, "fldMandataria").value, "DL");
  assert.match($(b, "btnFacilidades").textContent, /^Oportunidades da cia \(DL\) · 7$/);
  assert.equal($(b, "crcMsg").classList.contains("warn"), false, $(b, "crcMsg").textContent);
  a.close(); b.close();
});

test("a palavra 'mandataria' nao aparece em nenhum texto da tela (so a cia, sem o termo tecnico)", async () => {
  const visivel = (app) => {
    const c = app.document.body.cloneNode(true);
    c.querySelectorAll("script, style").forEach((e) => e.remove());
    // title/placeholder/data-tip/aria-label tambem sao texto que o operador le
    const atributos = Array.from(c.querySelectorAll("[title],[placeholder],[data-tip],[aria-label]"), (e) => [e.title, e.getAttribute("placeholder"), e.dataset.tip, e.getAttribute("aria-label")].join(" ")).join(" ");
    return c.textContent + " " + atributos;
  };
  const vazio = novoApp({ dialogo: true });
  assert.doesNotMatch(visivel(vazio), /mandat/i, "tela em branco");
  vazio.close();
  const app = cotacao(novoApp({ dialogo: true }), "amadeus_pnr_simples.txt", { mandataria: "KL" });
  const dlg = await gerarEEsperarAviso(app);
  assert.doesNotMatch(visivel(app), /mandat/i, "com o aviso aberto");
  assert.match($(app, "facilidadesModalBody").textContent, /Air France - KLM\s*KL/, "so o nome da cia e o codigo");
  dlg.close("ciente");
  await aguardar(() => !$(app, "btnFacilidades").hidden);
  $(app, "fldMandataria").value = "AA"; $(app, "fldMandataria").dispatchEvent(new app.Event("input", { bubbles: true }));
  $(app, "grpOpcoes").open = true;
  assert.doesNotMatch(visivel(app), /mandat/i, "com o campo preenchido e o resumo do grupo");
  assert.match($(app, "resumoOpcoes").textContent, /Cia AA/);
  app.close();
});
