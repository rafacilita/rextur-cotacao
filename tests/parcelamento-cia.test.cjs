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
  assert.equal(app.eval('parcelamentoDaCia("LA")'), null);
  assert.equal(app.eval('parcelamentoDaCia("")'), null);
  assert.equal(app.eval('parcelamentoDaCia("constructor")'), null);
  assert.equal(app.eval('nomesDosCartoes(["AX","DC","VI","MC","EL"])'), "Amex, Diners, Visa, Mastercard e Elo");
  assert.equal(app.eval('nomesDosCartoes(["VI"])'), "Visa");
  app.close();
});

test("dados: AF e KL = 4x sem juros e os mesmos cinco cartoes (tabelas de 04/12/2026)", () => {
  const app = novoApp();
  for (const c of ["AF", "KL"]) assert.deepEqual(JSON.parse(app.eval(`JSON.stringify(parcelamentoDaCia("${c}"))`)), { semJuros: 4, cartoes: ["AX", "DC", "VI", "MC", "EL"] });
  app.close();
});

test("KL + cartao marcado: vai sozinho para 4x e o e-mail diz 4x com os cartoes; acima de 4x avisa", () => {
  const app = preparar("KL");
  marcarCartao(app);
  assert.equal($(app, "payParcel").value, "4x");
  assert.match(gerar(app), /Cartão de crédito \(4x sem juros — Amex, Diners, Visa, Mastercard e Elo\)/);
  $(app, "payParcel").value = "5x"; $(app, "payParcel").dispatchEvent(new app.Event("change", { bubbles: true }));
  assert.match(app.eval("validateQuoteInput()").find((i) => i.id === "payParcel").message, /até 4x sem juros/);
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
  const app = preparar("LA");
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
