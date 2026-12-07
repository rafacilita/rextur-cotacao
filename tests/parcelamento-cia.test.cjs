// Parcelamento sem juros preenchido pela cia mandataria (por enquanto so a AA: ate 6x; cartoes AX, DC, VI, MC, EL).
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");

const root = join(__dirname, "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const novoApp = () => new JSDOM(html, { runScripts: "dangerously", url: "https://cotacao.test/" }).window;
const $ = (app, id) => app.document.getElementById(id);
const bloco = (nome) => readFileSync(join(root, "exemplos_gds", nome), "utf8").match(/```text\s*([\s\S]*?)```/i)[1].trim();

function preparar(cia) {
  const app = novoApp();
  const raw = bloco("sabre_origem_exterior_eur_virada_ano.txt");
  $(app, "itin").value = raw; $(app, "maskADT").value = raw;
  if (cia) $(app, "fldMandataria").value = cia;
  // cabines ja confirmadas (o popup nao roda no jsdom)
  app.eval(`(function(){ const t = $("itin").value;
    const segs = parseItinerary(t, detectGDSFromItin(t), inferYearFromText(t)).filter(s => s && !s.surface);
    cabinConfirmState = { itinText: t, cabins: segs.map(() => "Econômica") }; })()`);
  return app;
}
const marcarCartao = (app) => { $(app, "payCartao").checked = true; $(app, "payCartao").dispatchEvent(new app.Event("change", { bubbles: true })); };
const gerar = (app) => { app.build(); return $(app, "preview").dataset.html; };

test("dados: AA = 6x sem juros e cinco cartoes; cia sem regra = null; nomes legiveis", () => {
  const app = novoApp();
  assert.deepEqual(JSON.parse(app.eval('JSON.stringify(parcelamentoDaCia("aa"))')), { semJuros: 6, cartoes: ["AX", "DC", "VI", "MC", "EL"] });
  assert.equal(app.eval('parcelamentoDaCia("QF")'), null);
  assert.equal(app.eval('parcelamentoDaCia("")'), null);
  assert.equal(app.eval('parcelamentoDaCia("constructor")'), null);
  assert.equal(app.eval('nomesDosCartoes(["AX","DC","VI","MC","EL"])'), "Amex, Diners, Visa, Mastercard e Elo");
  assert.equal(app.eval('nomesDosCartoes(["VI"])'), "Visa");
  app.close();
});

test("dados: AF e KL = 4x sem juros e os mesmos cinco cartoes (tabelas de 04/12/2026)", () => {
  const app = novoApp();
  for (const c of ["AF", "KL"]) {
    const r = JSON.parse(app.eval(`JSON.stringify(parcelamentoDaCia("${c}"))`));
    assert.equal(r.semJuros, 4);
    assert.deepEqual(r.cartoes, ["AX", "DC", "VI", "MC", "EL"]);
  }
  app.close();
});

test("KL + cartao marcado: vai sozinho para 4x e o e-mail diz 4x com os cartoes; acima de 4x avisa", () => {
  const app = preparar("KL");
  marcarCartao(app);
  assert.equal($(app, "payParcel").value, "4x");
  assert.match(gerar(app), /Cartão de crédito \(4x sem juros — Amex, Diners, Visa, Mastercard e Elo; somente cartões de pessoa física emitidos no Brasil\)/);
  $(app, "payParcel").value = "5x"; $(app, "payParcel").dispatchEvent(new app.Event("change", { bubbles: true }));
  assert.ok(app.eval("validateQuoteInput()").some((i) => i.id === "payParcel" && /até 4x sem juros/.test(i.message)));
  app.close();
});

test("AA + cartao de credito marcado: o parcelamento vai sozinho para 6x", () => {
  const app = preparar("AA");
  marcarCartao(app);
  assert.equal($(app, "payParcel").value, "6x");
  app.close();
});

test("o operador troca o numero de parcelas: a escolha dele vale e nao e sobrescrita", () => {
  const app = preparar("AA");
  marcarCartao(app);
  $(app, "payParcel").value = "3x"; $(app, "payParcel").dispatchEvent(new app.Event("change", { bubbles: true }));
  app.aplicarParcelamentoDaCia();
  assert.equal($(app, "payParcel").value, "3x");
  assert.match(gerar(app), /Cartão de crédito \(3x sem juros — Amex/);
  app.close();
});

test("cia sem regra cadastrada: nada muda (o campo segue manual) e o e-mail nao traz lista de cartoes", () => {
  const app = preparar("QF");
  marcarCartao(app);
  assert.equal($(app, "payParcel").value, "1x");
  const email = gerar(app);
  assert.match(email, /Cartão de crédito \(1x sem juros\)/);
  assert.equal(/Amex/.test(email), false);
  app.close();
});

test("e-mail da AA: parcelas e cartoes aceitos aparecem na forma de pagamento", () => {
  const app = preparar("AA");
  marcarCartao(app);
  const email = gerar(app);
  assert.match(email, /Cartão de crédito \(6x sem juros — Amex, Diners, Visa, Mastercard e Elo\)/);
  app.close();
});

test("gerar sem ter disparado o evento (preenchido pelo codigo): o build tambem aplica a regra da cia", () => {
  const app = preparar("AA");
  $(app, "payCartao").checked = true;        // sem evento change
  assert.match(gerar(app), /Cartão de crédito \(6x sem juros — /);
  assert.equal($(app, "payParcel").value, "6x", "a tela mostra o mesmo valor do e-mail");
  app.close();
});

test("acima do teto sem juros: aviso so para o operador (nao bloqueia, nao entra no e-mail)", () => {
  const app = preparar("AA");
  marcarCartao(app);
  $(app, "payParcel").value = "8x"; $(app, "payParcel").dispatchEvent(new app.Event("change", { bubbles: true }));
  const aviso = app.eval('validateQuoteInput()').filter((i) => i.id === "payParcel");
  assert.equal(aviso.length, 1);
  assert.equal(aviso[0].level, "warning");
  assert.match(aviso[0].message, /até 6x sem juros/);
  assert.equal(/exclusivo RA/.test(gerar(app)), false, "o aviso nao vai no e-mail");
  $(app, "payParcel").value = "6x";
  assert.equal(app.eval('validateQuoteInput()').filter((i) => i.id === "payParcel").length, 0);
  app.close();
});

test("rascunho/CRC com 4x gravado: reabrir nao troca por 6x; Limpar volta a automatico", () => {
  const app = preparar("AA");
  app.eval(`applyDraftPayload({ controls: { payCartao: { checked: true }, payParcel: { value: "4x" }, fldMandataria: { value: "AA" } } })`);
  app.aplicarParcelamentoDaCia();
  assert.equal($(app, "payParcel").value, "4x");
  $(app, "btnClear").click();
  assert.equal($(app, "payParcel").dataset.manual, undefined);
  $(app, "fldMandataria").value = "AA";
  $(app, "itin").value = bloco("sabre_origem_exterior_eur_virada_ano.txt");
  marcarCartao(app);
  assert.equal($(app, "payParcel").value, "6x");
  app.close();
});

test("cartao desmarcado: nao preenche nem mexe no parcelamento", () => {
  const app = preparar("AA");
  app.aplicarParcelamentoDaCia();
  assert.equal($(app, "payParcel").value, "1x");
  app.close();
});

test("dados: TP = 10x sem juros, mesmos cartoes e condicao do cartao no texto do e-mail", () => {
  const app = novoApp();
  assert.equal(app.eval('parcelamentoDaCia("TP").semJuros'), 10);
  assert.equal(app.eval('textoCartoesDoEmail(parcelamentoDaCia("TP"))'), "Amex, Diners, Visa, Mastercard e Elo; cartões emitidos no Brasil; pessoa física parcela, corporativo somente à vista");
  assert.equal(app.eval('textoCartoesDoEmail(parcelamentoDaCia("AA"))'), "Amex, Diners, Visa, Mastercard e Elo");
  assert.equal(app.eval('textoCartoesDoEmail(null)'), "");
  app.close();
});

test("e-mail da AF/KL traz a condicao 'somente cartoes de pessoa fisica emitidos no Brasil'; o da AA nao", () => {
  for (const [cia, tem] of [["AF", true], ["KL", true], ["AA", false]]) {
    const app = preparar(cia);
    marcarCartao(app);
    assert.equal(/somente cartões de pessoa física emitidos no Brasil/.test(gerar(app)), tem, cia);
    app.close();
  }
});

test("aviso do operador (NDC) aparece embaixo do parcelamento para AF/KL e nunca no e-mail", () => {
  const app = preparar("AF");
  assert.equal($(app, "hintParcel").hidden, true, "sem cartao marcado, sem aviso");
  marcarCartao(app);
  assert.equal($(app, "hintParcel").hidden, false);
  assert.match($(app, "hintParcel").textContent, /NDC.*POS interno da RA/);
  assert.equal(/POS interno/.test(gerar(app)), false, "o aviso nao vai no e-mail");
  app.close();
  const aa = preparar("AA");
  marcarCartao(aa);
  assert.equal($(aa, "hintParcel").hidden, true, "AA nao tem aviso");
  aa.close();
});

test("trechos de outra cia fora do grupo online: so a funcao do nucleo (sem repetir, ignora terrestre)", () => {
  const app = novoApp();
  const r = JSON.parse(app.eval(`JSON.stringify(ciasForaDoGrupoOnline(parcelamentoDaCia("TP"),
    [{airline:"TP"},{airline:"LH"},{airline:"5K"},{airline:"lh"},{airline:"XX",surface:true},{airline:"JJ"}]))`));
  assert.deepEqual(r, ["LH"]);
  assert.deepEqual(JSON.parse(app.eval('JSON.stringify(ciasForaDoGrupoOnline(parcelamentoDaCia("AA"), [{airline:"LH"}]))')), [], "AA nao tem grupo online");
  app.close();
});

test("TAP com trecho de outra cia: aviso so para o operador sobre offline ate 30%; nao bloqueia nem vai no e-mail", () => {
  const app = preparar("TP");
  // o exemplo e todo LA (addon permitido); troca por LH (offline de verdade)
  const lh = $(app, "itin").value.replace(/\bLA(\d{3,4})/g, "LH$1").replace(/\/DCLA/g, "/DCLH");
  $(app, "itin").value = lh; $(app, "maskADT").value = lh;
  marcarCartao(app);
  assert.equal($(app, "payParcel").value, "10x");
  const avisos = app.eval("validateQuoteInput()").filter((i) => i.id === "payParcel");
  assert.ok(avisos.length >= 1, "trecho LH em TAP deveria avisar");
  assert.match(avisos[0].message, /Trecho\(s\) de: LH/);
  // o exemplo original (so LA, addon no Brasil) nao avisa
  const ok = preparar("TP");
  marcarCartao(ok);
  assert.equal(ok.eval("validateQuoteInput()").filter((i) => i.id === "payParcel").length, 0);
  ok.close();
  assert.ok(avisos.every((a) => a.level === "warning"));
  assert.match(avisos[0].message, /TAP só parcela com offline até 30%/);
  assert.equal(/offline até 30%/.test(gerar(app)), false);
  app.close();
});

test("UA = 5x e DL = 6x sem juros, preenchidos sozinhos; DL nao aceita Elo (so Amex, Diners, Visa e Mastercard)", () => {
  const ua = preparar("UA");
  marcarCartao(ua);
  assert.equal($(ua, "payParcel").value, "5x");
  assert.match(gerar(ua), /Cartão de crédito \(5x sem juros — Amex, Diners, Visa, Mastercard e Elo\)/);
  ua.close();
  const dl = preparar("DL");
  marcarCartao(dl);
  assert.equal($(dl, "payParcel").value, "6x");
  const email = gerar(dl);
  assert.match(email, /Cartão de crédito \(6x sem juros — Amex, Diners, Visa e Mastercard\)/);
  assert.equal(/Elo/.test(email.replace(/Telo|Bello/g, "")), false, "DL nao aceita Elo");
  dl.close();
});

test("UA e DL: lembrete do minimo (so operador, nunca no e-mail) e aviso de offline com trecho de outra cia", () => {
  for (const [cia, min, ate] of [["UA", /parcela mínima de USD 50,00/, 5], ["DL", /tarifa mínima de USD 300,00 por passageiro/, 6]]) {
    const app = preparar(cia);
    marcarCartao(app);
    assert.match($(app, "hintParcel").textContent, min, cia);
    assert.equal(/USD 50,00|USD 300,00/.test(gerar(app)), false, cia + ": minimo nao vai no e-mail");
    // o exemplo e todo LA (addon permitido): sem aviso; com LH (offline de verdade): avisa
    assert.equal(app.eval("validateQuoteInput()").filter((i) => i.id === "payParcel").length, 0, cia + " so addon LA: sem aviso");
    const lh = $(app, "itin").value.replace(/\bLA(\d{3,4})/g, "LH$1").replace(/\/DCLA/g, "/DCLH");
    $(app, "itin").value = lh; $(app, "maskADT").value = lh;
    const av = app.eval("validateQuoteInput()").filter((i) => i.id === "payParcel");
    assert.ok(av.length >= 1 && /Trecho\(s\) de: LH/.test(av[0].message), cia + " com LH deveria avisar");
    assert.match(av[0].message, /Offline, até 50%, é só à vista/);
    app.close();
  }
});

test("nucleo: teto de origem fora do Brasil so existe em BA e IB; origemForaDoBrasil le o primeiro trecho aereo", () => {
  const app = novoApp();
  assert.equal(app.eval('tetoSemJuros(parcelamentoDaCia("BA"), false)'), 10);
  assert.equal(app.eval('tetoSemJuros(parcelamentoDaCia("BA"), true)'), 5);
  assert.equal(app.eval('tetoSemJuros(parcelamentoDaCia("IB"), true)'), 5);
  assert.equal(app.eval('tetoSemJuros(parcelamentoDaCia("AA"), true)'), 6, "AA nao tem teto proprio de origem fora");
  assert.equal(app.eval('tetoSemJuros(null, true)'), 0);
  assert.equal(app.eval('origemForaDoBrasil([{org:"GRU",dst:"LIS"}])'), false);
  assert.equal(app.eval('origemForaDoBrasil([{org:"LIS",dst:"GRU"}])'), true);
  assert.equal(app.eval('origemForaDoBrasil([{surface:true,org:"LIS"},{org:"GRU"}])'), false, "ignora terrestre");
  assert.equal(app.eval('origemForaDoBrasil([])'), false);
  app.close();
});

test("BA: 10x saindo do Brasil e 5x saindo de fora; sem Elo; condicao do cartao no e-mail", () => {
  // o exemplo comeca em MXP (fora do Brasil)
  const fora = preparar("BA");
  marcarCartao(fora);
  assert.equal($(fora, "payParcel").value, "5x");
  const email = gerar(fora);
  assert.match(email, /Cartão de crédito \(5x sem juros — Amex, Diners, Visa e Mastercard; somente cartões emitidos no Brasil e de pessoa física\)/);
  assert.equal(/\bElo\b/.test(email), false);
  fora.close();
  // saindo do Brasil: troca o itinerario por um que comeca em GRU
  const br = preparar("BA");
  const linha = "1 LA8072H 05JAN 2 GRUMXP*SS2  1800  0915   06JAN 3 /DCLA /E";
  $(br, "itin").value = linha; $(br, "maskADT").value = linha;
  marcarCartao(br);
  assert.equal($(br, "payParcel").value, "10x");
  br.close();
});

test("IB: 10x do Brasil e 5x de fora; aviso acima do teto cita a origem fora do Brasil; sem aviso de NDC (parcela via GDS e NDC)", () => {
  const app = preparar("IB");
  marcarCartao(app);
  assert.equal($(app, "payParcel").value, "5x");
  assert.equal(/NDC/.test($(app, "hintParcel").textContent), false);
  assert.match($(app, "hintParcel").textContent, /origem fora do Brasil parcela em até 5x/);
  $(app, "payParcel").value = "8x"; $(app, "payParcel").dispatchEvent(new app.Event("change", { bubbles: true }));
  const msg = app.eval("validateQuoteInput()").filter((i) => i.id === "payParcel").map((i) => i.message).join("|");
  assert.match(msg, /até 5x sem juros \(origem fora do Brasil\)/);
  assert.match(gerar(app), /Cartão de crédito \(8x sem juros — Amex, Diners, Visa, Mastercard e Elo; somente cartões de pessoa física emitidos no Brasil\)/);
  app.close();
});

test("AC = 6x sem Elo e AM = 12x sem Elo com condicao do cartao; minimos so no hint do operador", () => {
  for (const [cia, n, re, min] of [["AC", "6x", /Cartão de crédito \(6x sem juros — Amex, Diners, Visa e Mastercard\)/, /USD 30,00/], ["AM", "12x", /Cartão de crédito \(12x sem juros — Amex, Diners, Visa e Mastercard; somente cartões emitidos no Brasil e de pessoa física\)/, /R\$ 80,00/]]) {
    const app = preparar(cia);
    marcarCartao(app);
    assert.equal($(app, "payParcel").value, n, cia);
    assert.match(gerar(app), re, cia);
    assert.match($(app, "hintParcel").textContent, min, cia);
    assert.equal(/USD 30,00|R\$ 80,00/.test(gerar(app)), false, cia + ": minimo nao vai no e-mail");
    assert.equal(app.eval("validateQuoteInput()").filter((i) => i.id === "payParcel").length, 0, cia + " so addon LA: sem aviso");
    const lh = $(app, "itin").value.replace(/\bLA(\d{3,4})/g, "LH$1").replace(/\/DCLA/g, "/DCLH");
    $(app, "itin").value = lh; $(app, "maskADT").value = lh;
    const av = app.eval("validateQuoteInput()").filter((i) => i.id === "payParcel");
    assert.ok(av.length >= 1 && /Trecho\(s\) de: LH/.test(av[0].message), cia + " com LH deveria avisar");
    app.close();
  }
});

test("AV = 10x e UX = 10x com cinco cartoes; CM = 6x; AV traz a condicao do cartao; avisos so do operador", () => {
  for (const [cia, n, re] of [
    ["AV", "10x", /Cartão de crédito \(10x sem juros — Amex, Diners, Visa, Mastercard e Elo; somente cartão de pessoa física emitido no Brasil; cartão corporativo e internacional somente à vista\)/],
    ["CM", "6x", /Cartão de crédito \(6x sem juros — Amex, Diners, Visa, Mastercard e Elo\)/],
    ["UX", "10x", /Cartão de crédito \(10x sem juros — Amex, Diners, Visa, Mastercard e Elo\)/]]) {
    const app = preparar(cia);
    marcarCartao(app);
    assert.equal($(app, "payParcel").value, n, cia);
    const email = gerar(app);
    assert.match(email, re, cia);
    assert.equal(/R\$ 50,00|COPA230|NDC é só/.test(email), false, cia + ": avisos nao vao no e-mail");
    app.close();
  }
  const app = preparar("CM");
  marcarCartao(app);
  assert.match($(app, "hintParcel").textContent, /R\$ 50,00/);
  app.close();
});

test("AV, CM e UX: grupo online (CM aceita LA; AV e UX nao)", () => {
  const app = novoApp();
  const f = (c) => JSON.parse(app.eval(`JSON.stringify(ciasForaDoGrupoOnline(parcelamentoDaCia("${c}"), [{airline:"LA"},{airline:"2K"},{airline:"UX"}]))`));
  assert.deepEqual(f("CM"), ["2K", "UX"]);
  assert.deepEqual(f("AV"), ["LA", "UX"]);
  assert.deepEqual(f("UX"), ["LA", "2K"]);
  app.close();
});

test("LATAM (JJ e LA) = 4x com Hipercard; AR = 6x; AZ = 6x sem Diners; avisos so do operador", () => {
  for (const [cia, n, re] of [
    ["JJ", "4x", /Cartão de crédito \(4x sem juros — Amex, Diners, Visa, Mastercard, Elo e Hipercard\)/],
    ["LA", "4x", /Cartão de crédito \(4x sem juros — Amex, Diners, Visa, Mastercard, Elo e Hipercard\)/],
    ["AR", "6x", /Cartão de crédito \(6x sem juros — Visa, Amex, Mastercard, Diners e Elo\)/],
    ["AZ", "6x", /Cartão de crédito \(6x sem juros — Amex, Visa, Mastercard e Elo\)/]]) {
    const app = preparar(cia);
    marcarCartao(app);
    assert.equal($(app, "payParcel").value, n, cia);
    const email = gerar(app);
    assert.match(email, re, cia);
    assert.equal(/R\$ 70,00|R\$ 100,00|Fidelidade/.test(email), false, cia + ": avisos nao vao no e-mail");
    app.close();
  }
  const app = preparar("AZ");
  marcarCartao(app);
  assert.match($(app, "hintParcel").textContent, /R\$ 100,00/);
  app.close();
});

test("grupo online: LATAM aceita LA/JJ/PZ; AR aceita AU; AZ nao aceita codeshare", () => {
  const app = novoApp();
  const f = (c, l) => JSON.parse(app.eval(`JSON.stringify(ciasForaDoGrupoOnline(parcelamentoDaCia("${c}"), [${l.map((a) => `{airline:"${a}"}`).join(",")}]))`));
  assert.deepEqual(f("JJ", ["LA", "PZ", "AA"]), ["AA"]);
  assert.deepEqual(f("AR", ["AU", "LA"]), ["LA"]);
  assert.deepEqual(f("AZ", ["AD", "LH"]), ["LH"]);
  app.close();
});

test("lote 04/12 (TK, LX, LH, SA, H2, QR, ET, EK, OB, NH): valor automatico e cartoes no e-mail", () => {
  // o exemplo comeca em MXP (fora do Brasil): LX, LH e SA so parcelam saindo do Brasil
  for (const [cia, n, re] of [
    ["TK", "5x", /Cartão de crédito \(5x sem juros — Amex, Visa, Mastercard e Elo\)/],
    ["LX", "1x", /Cartão de crédito \(1x sem juros — Amex, Diners, Visa e Mastercard; somente cartões de pessoa física emitidos no Brasil\)/],
    ["LH", "1x", /Cartão de crédito \(1x sem juros — Amex, Diners, Visa, Mastercard e Elo; somente cartões de pessoa física/],
    ["SA", "1x", /Cartão de crédito \(1x sem juros — Amex, Diners, Visa, Mastercard, Elo e Hipercard\)/],
    ["H2", "3x", /Cartão de crédito \(3x sem juros — Amex, Diners, Visa, Mastercard e Elo\)/],
    ["QR", "5x", /Cartão de crédito \(5x sem juros — Amex, Diners, Visa, Mastercard e Elo; somente cartões emitidos no Brasil\)/],
    ["ET", "6x", /Cartão de crédito \(6x sem juros — Amex, Diners, Visa, Mastercard e Elo\)/],
    ["EK", "9x", /Cartão de crédito \(9x sem juros — Amex, Diners, Visa, Mastercard e Elo; somente cartões de pessoa física/],
    ["OB", "6x", /Cartão de crédito \(6x sem juros — Visa e Mastercard; somente cartões de pessoa física emitidos no Brasil; Amex somente à vista\)/],
    ["NH", "5x", /Cartão de crédito \(5x sem juros — Amex, Diners, Visa e Mastercard\)/]]) {
    const app = preparar(cia);
    marcarCartao(app);
    assert.equal($(app, "payParcel").value, n, cia);
    const email = gerar(app);
    assert.match(email, re, cia);
    assert.equal(/USD 400|USD 50|R\$ 60,00|R\$ 150,00|R\$ 100,00|NH205|OTATO/.test(email), false, cia + ": avisos nao vao no e-mail");
    app.close();
  }
});

test("LX/LH/SA saindo do Brasil: 5x/5x/10x", () => {
  for (const [cia, n] of [["LX", "5x"], ["LH", "5x"], ["SA", "10x"]]) {
    const app = preparar(cia);
    const linha = "1 LA8072H 05JAN 2 GRUMXP*SS2  1800  0915   06JAN 3 /DCLA /E";
    $(app, "itin").value = linha; $(app, "maskADT").value = linha;
    marcarCartao(app);
    assert.equal($(app, "payParcel").value, n, cia);
    app.close();
  }
});

test("lote 04/12: grupo online (TK so TK; OB so OB; EK aceita LATAM; NH sem grupo)", () => {
  const app = novoApp();
  const f = (c, l) => JSON.parse(app.eval(`JSON.stringify(ciasForaDoGrupoOnline(parcelamentoDaCia("${c}"), [${l.map((a) => `{airline:"${a}"}`).join(",")}]))`));
  assert.deepEqual(f("TK", ["TK", "LA"]), ["LA"]);
  assert.deepEqual(f("OB", ["OB", "LA"]), ["LA"]);
  assert.deepEqual(f("EK", ["EK", "LA", "LH"]), ["LH"]);
  assert.deepEqual(f("NH", ["NH", "LH"]), []);
  app.close();
});

test("KE: so a vista com cartoes e obs; DT: 4x Visa/Master, saindo do Brasil 4x, exemplo (MXP) a vista", () => {
  for (const [cia, n, re] of [
    ["KE", "1x", /Cartão de crédito \(1x sem juros — Amex, Diners, Visa e Mastercard; somente cartões de pessoa física ou corporativos emitidos no Brasil\)/],
    ["DT", "1x", /Cartão de crédito \(1x sem juros — Visa e Mastercard; somente cartões emitidos no Brasil\)/]]) {
    const app = preparar(cia);
    marcarCartao(app);
    assert.equal($(app, "payParcel").value, n, cia);
    const email = gerar(app);
    assert.match(email, re, cia);
    assert.equal(/OTATO|ATL\/JFK/.test(email), false, cia + ": avisos nao vao no e-mail");
    app.close();
  }
  const app = preparar("DT");
  const linha = "1 LA8072H 05JAN 2 GRUMXP*SS2  1800  0915   06JAN 3 /DCLA /E";
  $(app, "itin").value = linha; $(app, "maskADT").value = linha;
  marcarCartao(app);
  assert.equal($(app, "payParcel").value, "4x");
  app.close();
});

test("JL = so a vista sem lista de cartoes; AD = 10x sem Elo no GDS", () => {
  for (const [cia, n, re] of [
    ["JL", "1x", /Cartão de crédito \(1x sem juros\)/],
    ["AD", "10x", /Cartão de crédito \(10x sem juros — Amex, Diners, Visa e Mastercard; Amex emitido no exterior somente à vista\)/]]) {
    const app = preparar(cia);
    marcarCartao(app);
    assert.equal($(app, "payParcel").value, n, cia);
    const email = gerar(app);
    assert.match(email, re, cia);
    assert.equal(/R\$ 120,00|Tudoazul|GIG\/BUE/.test(email), false, cia + ": avisos nao vao no e-mail");
    assert.equal($(app, "hintParcel").hidden, false, cia + " tem aviso so do operador");
    app.close();
  }
  const app = novoApp();
  assert.deepEqual(JSON.parse(app.eval('JSON.stringify(ciasForaDoGrupoOnline(parcelamentoDaCia("AD"), [{airline:"AD"},{airline:"ZI"},{airline:"LA"}]))')), ["LA"]);
  app.close();
});

test("JA: 6x so Visa e Mastercard nas rotas da tabela (nos dois sentidos, BUE = EZE/AEP); fora delas, so a vista", () => {
  const casos = [
    ["1 LA8072H 05JAN 2 GRUSCL*SS2  1800  0915   06JAN 3 /DCLA /E", "6x"],   // GRU-SCL na lista
    ["1 LA8072H 05JAN 2 SCLGRU*SS2  1800  0915   06JAN 3 /DCLA /E", "6x"],   // sentido contrario
    ["1 LA8072H 05JAN 2 GIGEZE*SS2  1800  0915   06JAN 3 /DCLA /E", "6x"],   // BUE = EZE
    ["1 LA8072H 05JAN 2 GRUEZE*SS2  1800  0915   06JAN 3 /DCLA /E", "1x"],   // GRU-BUE nao esta na lista
    ["1 LA8072H 05JAN 2 GRUMXP*SS2  1800  0915   06JAN 3 /DCLA /E", "1x"],   // fora das rotas
  ];
  for (const [linha, n] of casos) {
    const app = preparar("JA");
    $(app, "itin").value = linha; $(app, "maskADT").value = linha;
    marcarCartao(app);
    assert.equal($(app, "payParcel").value, n, linha);
    if (n === "6x") assert.match(gerar(app), /Cartão de crédito \(6x sem juros — Visa e Mastercard\)/);
    app.close();
  }
  const app = preparar("JA");
  const linha = "1 LA8072H 05JAN 2 GRUMXP*SS2  1800  0915   06JAN 3 /DCLA /E";
  $(app, "itin").value = linha; $(app, "maskADT").value = linha;
  marcarCartao(app);
  $(app, "payParcel").value = "4x"; $(app, "payParcel").dispatchEvent(new app.Event("change", { bubbles: true }));
  assert.ok(app.eval("validateQuoteInput()").some((i) => i.id === "payParcel" && /até 1x sem juros/.test(i.message)), "acima de 1x fora das rotas avisa");
  app.close();
});

test("HR/GP: cia com emissao direta nao tem o campo; cia de uma plataforma marca sozinho; cia das duas pergunta", () => {
  const via = (app, v) => { $(app, "fldVia").value = v; $(app, "fldVia").dispatchEvent(new app.Event("change", { bubbles: true })); };
  let app = novoApp();
  assert.deepEqual(JSON.parse(app.eval('JSON.stringify(["TK", "AA", "LA", "OD", "EY", "A3", "GP"].map(viasDaCia))')), [[], [], [], ["GP"], ["HR"], ["HR", "GP"], ["GP"]]);
  app.close();
  // cia direta (TK): campo escondido, regra propria
  app = preparar("TK");
  marcarCartao(app);
  assert.equal($(app, "fldViaWrap").style.display, "none");
  assert.equal($(app, "payParcel").value, "5x");
  app.close();
  // so GP (OD): marca GP sozinho; sem cartao; e-mail so faturado
  app = preparar("OD");
  marcarCartao(app);
  assert.equal($(app, "fldViaWrap").style.display, "");
  assert.equal($(app, "fldVia").value, "GP");
  assert.equal($(app, "fldVia").options[0].hidden, true, "nao existe 'direto' para cia so de plataforma");
  assert.equal($(app, "payParcel").value, "1x");
  let email = gerar(app);
  assert.equal(/Cartão de crédito/.test(email), false);
  assert.match(email, /Faturado/);
  const av = app.eval("validateQuoteInput()");
  assert.ok(av.some((i) => i.id === "payCartao" && /GP \(APG\)/.test(i.message)));
  assert.ok(av.some((i) => i.id === "fldVia" && /a cia só emite pela GP/.test(i.message)));
  app.close();
  // so HR (EY): marca HR sozinho, 1x Visa/Master, link do Quick Check so no hint
  app = preparar("EY");
  marcarCartao(app);
  assert.equal($(app, "fldVia").value, "HR");
  assert.equal($(app, "payParcel").value, "1x");
  assert.match($(app, "hintVia").innerHTML, /hahnair\.com\/pt/);
  email = gerar(app);
  assert.match(email, /Cartão de crédito \(1x sem juros — Visa e Mastercard\)/);
  assert.equal(/FXP\/R|hahnair|0,514748/.test(email), false, "avisos nao vao no e-mail");
  assert.match($(app, "hintParcel").textContent, /FXP\/R,VC-HR/);
  app.close();
  // nas duas listas (A3): pergunta; sem resposta = erro; respondida = ok
  app = preparar("A3");
  marcarCartao(app);
  assert.equal($(app, "fldVia").value, "");
  assert.equal($(app, "fldVia").options[0].textContent, "Escolha a fornecedora…");
  assert.ok(app.eval("validateQuoteInput()").some((i) => i.id === "fldVia" && i.level === "error" && /HR \(Hahn Air\) ou GP/.test(i.message)));
  via(app, "GP");
  assert.equal(app.eval("validateQuoteInput()").some((i) => i.id === "fldVia" && i.level === "error"), false);
  assert.equal($(app, "hintVia").hidden, true);
  via(app, "HR");
  assert.equal($(app, "hintVia").hidden, false);
  app.close();
});

test("Validadora HR/GP no GDS: marca o Tarifado via sozinho, mantem a cia e avisa como a cabine", () => {
  for (const [via, parcel] of [["HR", "1x"], ["GP", "1x"]]) {
    const app = preparar(null);
    for (const id of ["maskADT", "itin"]) $(app, id).value = $(app, id).value.replace("VALIDATING CARRIER - JJ", "VALIDATING CARRIER - " + via);
    marcarCartao(app);
    app.eval("atualizarViaDaTela()");
    assert.equal($(app, "fldVia").value, via);
    assert.equal(app.eval("mandatariaDaTela().cia"), "LA", "a cia segue a regra internacional, nao HR/GP");
    assert.equal($(app, "payParcel").value, parcel);
    const msg = app.eval("validateQuoteInput()").find((i) => i.id === "fldVia");
    assert.ok(msg && new RegExp("identificado automaticamente.*" + via).test(msg.message), via);
    // o operador escolhe outra coisa: nao e sobrescrito
    $(app, "fldVia").value = ""; $(app, "fldVia").dispatchEvent(new app.Event("change", { bubbles: true }));
    app.eval("atualizarViaDaTela()");
    assert.equal($(app, "fldVia").value, "");
    app.close();
  }
});

test("SQ: 5x Amex, Diners, Visa e Mastercard (cartao de pessoa fisica emitido no Brasil); cia direta nao vai para HR/GP", () => {
  const app = preparar("SQ");
  marcarCartao(app);
  assert.equal($(app, "payParcel").value, "5x");
  assert.equal($(app, "fldViaWrap").style.display, "none");
  const email = gerar(app);
  assert.match(email, /Cartão de crédito \(5x sem juros — Amex, Diners, Visa e Mastercard; somente cartões de pessoa física emitidos no Brasil\)/);
  assert.equal(/SQ005|R\$ 100,00/.test(email), false, "avisos nao vao no e-mail");
  assert.deepEqual(JSON.parse(app.eval('JSON.stringify(viasDaCia("SQ"))')), []);
  app.close();
});

test("LY: 3x e AT: 10x so com o Brasil na rota (senao a vista); sao cias diretas", () => {
  for (const [cia, n, re] of [
    ["LY", "3x", /Cartão de crédito \(3x sem juros — Amex, Diners, Visa e Mastercard; somente cartões emitidos no Brasil\)/],
    ["AT", "10x", /Cartão de crédito \(10x sem juros — Amex, Diners, Visa e Mastercard; somente cartões emitidos no Brasil\)/]]) {
    const app = preparar(cia);
    marcarCartao(app);
    assert.equal($(app, "payParcel").value, n, cia);
    assert.equal($(app, "fldViaWrap").style.display, "none", cia + " e direta");
    const email = gerar(app);
    assert.match(email, re, cia);
    assert.equal(/LY03|AT02|BRFL78652/.test(email), false, cia + ": avisos nao vao no e-mail");
    app.close();
  }
  // AT sem o Brasil na rota: a vista
  const app = preparar("AT");
  const linha = "1 LA8072H 05JAN 2 MXPCDG*SS2  1800  0915   06JAN 3 /DCLA /E";
  $(app, "itin").value = linha; $(app, "maskADT").value = linha;
  marcarCartao(app);
  assert.equal($(app, "payParcel").value, "1x");
  $(app, "payParcel").value = "6x"; $(app, "payParcel").dispatchEvent(new app.Event("change", { bubbles: true }));
  assert.ok(app.eval("validateQuoteInput()").some((i) => i.id === "payParcel" && /até 1x sem juros/.test(i.message)));
  app.close();
});
