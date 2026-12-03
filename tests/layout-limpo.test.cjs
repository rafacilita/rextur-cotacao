// Layout limpo: formulario com 3 passos a vista e o resto em grupos recolhidos ("Valores" e "Mais opcoes do e-mail"),
// com o resumo no titulo. Nenhum campo mudou de id nem de valor padrao (o crc-padroes.test trava isso).
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");

const root = join(__dirname, "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const $ = (app, id) => app.document.getElementById(id);
const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const aguardar = async (cond, ms = 2000) => { for (let i = 0; i < ms / 20 && !cond(); i++) await esperar(20); };

function novoApp(draftControls) {
  return new JSDOM(html, {
    runScripts: "dangerously", url: "https://cotacao.test/", pretendToBeVisual: true,
    beforeParse(w) {
      if (draftControls) w.localStorage.setItem("cotacao_inter_draft_v1", JSON.stringify({ version: 1, savedAt: new Date().toISOString(), controls: draftControls, fxMeta: {}, cabineSource: "" }));
    },
  }).window;
}
const dentro = (app, grupo, id) => $(app, grupo).contains($(app, id));

test("tela em branco: Valores e Mais opcoes comecam recolhidos, e as tres coisas obrigatorias estao a vista", () => {
  const app = novoApp();
  assert.equal($(app, "grpValores").open, false);
  assert.equal($(app, "grpOpcoes").open, false);
  for (const id of ["qADT", "qCHD", "qINF", "itin", "maskADT", "btnBuild"]) {
    assert.equal($(app, "grpValores").contains($(app, id)) || $(app, "grpOpcoes").contains($(app, id)), false, id + " deve ficar a vista");
  }
  assert.equal(app.document.querySelectorAll(".grid > .card").length, 2, "a grade continua com formulario + e-mail");
  app.close();
});

test("cada campo esta no grupo certo (nenhum sumiu, nenhum mudou de id)", () => {
  const app = novoApp();
  for (const id of ["fldRC", "fldFX", "btnFetchFX", "fldMarkup", "fldRAV", "btnRav7"]) assert.ok(dentro(app, "grpValores", id), id + " em Valores");
  for (const id of ["fldLOC", "fldMandataria", "payFaturado", "payCartao", "payDeposito", "payLink", "payParcel", "fldCabine", "fldCondicao",
    "fldCondOutro", "fldAssentosMode", "fldAssentosCustom", "fldMultaReembolso", "fldMultaRemarcacao", "fldOpenTicket"]) assert.ok(dentro(app, "grpOpcoes", id), id + " em Mais opcoes");
  app.close();
});

test("cabecalho e rotulos mais limpos: sem subtitulo, GDS no rotulo do itinerario, status junto dos botoes, sem 'Obrigatorio' em Valores", () => {
  const app = novoApp();
  assert.doesNotMatch(app.document.querySelector(".topbar").textContent, /Leitura do GDS, revisão e e-mail pronto/);
  assert.ok(app.document.querySelector('label[for="itin"]').contains($(app, "gdsDetected")), "GDS no rotulo do itinerario");
  assert.ok(app.document.querySelector(".actionBar").contains($(app, "statusPill")), "status na barra de acoes");
  assert.ok(app.document.querySelector(".actionBar").contains($(app, "draftPill")));
  assert.equal($(app, "grpValores").querySelector(".tagReq"), null, "Valores nao e obrigatorio");
  // dicas estaticas viraram (i) com o mesmo texto
  const dicas = Array.from($(app, "grpValores").querySelectorAll(".infoTip"), (e) => e.dataset.tip).join("|");
  assert.match(dicas, /Embutido na tarifa; as taxas não mudam\./);
  assert.match(dicas, /Sobre a tarifa já com markup/);
  assert.equal(Array.from(app.document.querySelectorAll(".help")).filter((e) => !e.closest(".crcBlock")).length, 0, "sem textos de ajuda soltos (so o do bloco do CRC)");
  // total em destaque, primeiro
  assert.equal(app.document.querySelector(".kpis .kpi").id, "", "primeiro cartao e o Total");
  assert.ok(app.document.querySelector(".kpis .kpi").contains($(app, "kTotal")));
  app.close();
});

test("o titulo de cada grupo mostra o que esta preenchido (nada escondido em silencio)", () => {
  const app = novoApp();
  assert.match($(app, "resumoValores").textContent, /^Markup — · RAV a definir · RC — · Câmbio/);
  assert.match($(app, "resumoOpcoes").textContent, /nada preenchido/);
  $(app, "fldMarkup").value = "5"; $(app, "fldMarkup").dispatchEvent(new app.Event("input", { bubbles: true }));
  $(app, "fldRAV").value = "7,00"; $(app, "fldRAV").dispatchEvent(new app.Event("input", { bubbles: true }));
  $(app, "fldRC").value = "25"; $(app, "fldRC").dispatchEvent(new app.Event("input", { bubbles: true }));
  assert.match($(app, "resumoValores").textContent, /^Markup 5% · RAV 7,00% · RC USD 25 · Câmbio/);
  $(app, "fldLOC").value = "AY9RIP"; $(app, "fldLOC").dispatchEvent(new app.Event("input", { bubbles: true }));
  $(app, "payCartao").checked = true; $(app, "payCartao").dispatchEvent(new app.Event("change", { bubbles: true }));
  $(app, "payParcel").value = "6x"; $(app, "payParcel").dispatchEvent(new app.Event("change", { bubbles: true }));
  $(app, "fldMultaReembolso").value = "USD 250"; $(app, "fldMultaReembolso").dispatchEvent(new app.Event("input", { bubbles: true }));
  assert.equal($(app, "resumoOpcoes").textContent, "LOC AY9RIP · Cartão 6x · 1 condição");
  app.close();
});

test("o cambio preenchido sozinho (BCB) atualiza o resumo mas NAO abre o grupo", () => {
  const app = novoApp();
  app.setFxRate(5.5501, { source: "BCB", baseDate: "30/11/2026", usageDate: "01/12/2026" }, false);
  assert.match($(app, "resumoValores").textContent, /Câmbio 5,5501/);
  assert.equal($(app, "grpValores").open, false);
  app.close();
});

test("rascunho com markup/RAV abre Valores sozinho; com pagamento abre Mais opcoes; o outro continua recolhido", () => {
  const a = novoApp({ fldMarkup: { value: "8" } });
  assert.equal($(a, "grpValores").open, true);
  assert.equal($(a, "grpOpcoes").open, false);
  assert.match($(a, "resumoValores").textContent, /Markup 8%/);
  const b = novoApp({ payCartao: { checked: true }, fldLOC: { value: "ABC123" } });
  assert.equal($(b, "grpOpcoes").open, true);
  assert.equal($(b, "grpValores").open, false);
  a.close(); b.close();
});

test("reabrir um CRC com markup abre Valores (o markup nunca fica escondido)", async () => {
  const a = novoApp();
  $(a, "fldMarkup").value = "8";
  const crc = a.currentCRC();
  const b = novoApp();
  $(b, "crcInput").value = crc;
  assert.equal($(b, "grpValores").open, false);
  $(b, "btnLoadCRC").click();
  await aguardar(() => $(b, "grpValores").open);
  assert.equal($(b, "grpValores").open, true);
  assert.equal($(b, "fldMarkup").value, "8");
  a.close(); b.close();
});

test("erro de validacao num campo recolhido abre o grupo dele; Limpar recolhe tudo", async () => {
  const app = novoApp();
  $(app, "payFaturado").checked = true;                // pagamento e obrigatorio: so o erro da RAV deve aparecer
  $(app, "fldRAV").value = "150";                      // fora de 0-100: erro no grupo Valores
  assert.equal($(app, "grpValores").open, false);
  $(app, "btnBuild").click();
  await aguardar(() => $(app, "grpValores").open);
  assert.equal($(app, "grpValores").open, true);
  assert.equal($(app, "grpOpcoes").open, false, "o outro grupo nao abre");
  $(app, "btnClear").click();
  assert.equal($(app, "grpValores").open, false);
  assert.equal($(app, "grpOpcoes").open, false);
  assert.match($(app, "resumoValores").textContent, /^Markup — · RAV a definir/);
  app.close();
});
