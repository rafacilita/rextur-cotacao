// Guia por etapas: etapa 1 (colar o GDS) -> etapa 2 (valores e e-mail); "Tela unica" volta ao formulario inteiro.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");

const root = join(__dirname, "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const novoApp = () => new JSDOM(html, { runScripts: "dangerously", url: "https://cotacao.test/" }).window;
const $ = (app, id) => app.document.getElementById(id);
const etapa = (app) => app.document.body.getAttribute("data-etapa");

test("abre guiado na etapa 1: so Proximo; Proximo sem itinerario nao segue", () => {
  const app = novoApp();
  assert.equal(app.document.body.classList.contains("guiado"), true);
  assert.equal(etapa(app), "1");
  assert.equal($(app, "btnProximo").hidden, false);
  assert.equal($(app, "btnBuild").hidden, true);
  assert.equal($(app, "btnVoltar").hidden, true);
  $(app, "btnProximo").click();
  assert.equal(etapa(app), "1", "sem itinerario fica na etapa 1");
  app.close();
});

test("Proximo leva a etapa 2 (grupos abertos, Gerar previa e Voltar); Voltar retorna", () => {
  const app = novoApp();
  $(app, "itin").value = "1 LA8072H 05JAN 2 GRUMXP*SS2  1800  0915   06JAN 3 /DCLA /E";
  $(app, "btnProximo").click();
  assert.equal(etapa(app), "2");
  assert.equal($(app, "grpValores").open && $(app, "grpOpcoes").open, true);
  assert.equal($(app, "btnBuild").hidden, false);
  assert.equal($(app, "btnProximo").hidden, true);
  assert.equal($(app, "btnVoltar").hidden, false);
  $(app, "btnVoltar").click();
  assert.equal(etapa(app), "1");
  app.close();
});

test("Gerar previa com erro em campo da etapa 1 volta para a etapa 1", () => {
  const app = novoApp();
  $(app, "itin").value = "x";
  $(app, "btnProximo").click();
  assert.equal(etapa(app), "2");
  $(app, "itin").value = "";
  $(app, "btnBuild").click();
  assert.equal(etapa(app), "1");
  app.close();
});

test("Tela unica: mostra tudo, botoes normais, e a escolha fica guardada", () => {
  const app = novoApp();
  $(app, "guiaTelaUnica").checked = true;
  $(app, "guiaTelaUnica").dispatchEvent(new app.Event("change", { bubbles: true }));
  assert.equal(app.document.body.classList.contains("guiado"), false);
  assert.equal($(app, "btnBuild").hidden, false);
  assert.equal($(app, "btnProximo").hidden, true);
  assert.equal(app.localStorage.getItem("cotacao_guia_v1"), "0");
  app.close();
});

test("Tela unica: a caixa para voltar ao guia continua no HTML e desmarcar religa o guia", () => {
  const app = novoApp();
  const cx = $(app, "guiaTelaUnica");
  cx.checked = true; cx.dispatchEvent(new app.Event("change", { bubbles: true }));
  assert.equal(app.document.body.classList.contains("guiado"), false);
  cx.checked = false; cx.dispatchEvent(new app.Event("change", { bubbles: true }));
  assert.equal(app.document.body.classList.contains("guiado"), true);
  assert.equal(app.localStorage.getItem("cotacao_guia_v1"), "1");
  app.close();
});
