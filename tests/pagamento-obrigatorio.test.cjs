// Forma de pagamento e campo obrigatorio: sem nenhuma opcao marcada, "Gerar" nao gera e aponta o campo.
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

function preparar() {
  const app = novoApp();
  const raw = bloco("sabre_origem_exterior_eur_virada_ano.txt");
  $(app, "itin").value = raw; $(app, "maskADT").value = raw;
  return app;
}
const pagamento = (app) => app.eval("validateQuoteInput()").filter((i) => i.id === "payFaturado");

test("sem forma de pagamento: erro no campo, e o botao Gerar nao gera a previa", () => {
  const app = preparar();
  const p = pagamento(app);
  assert.equal(p.length, 1);
  assert.equal(p[0].level, "error");
  assert.match(p[0].message, /forma de pagamento/i);
  $(app, "btnBuild").click();
  assert.equal($(app, "preview").dataset.html || "", "", "nao deveria ter gerado e-mail");
  assert.match($(app, "validationSummary").textContent, /forma de pagamento/i);
  assert.ok($(app, "grpOpcoes").open, "o grupo recolhido que tem o campo abre sozinho");
  app.close();
});

for (const id of ["payFaturado", "payCartao", "payDeposito"]) {
  test("com " + id + " marcado o erro de pagamento some", () => {
    const app = preparar();
    $(app, id).checked = true;
    assert.equal(pagamento(app).length, 0);
    app.close();
  });
}

test("o titulo do campo indica que e obrigatorio", () => {
  const app = novoApp();
  const h3 = [...app.document.querySelectorAll("h3")].find((h) => /Forma de pagamento/.test(h.textContent));
  assert.match(h3.textContent, /obrigat/i);
  app.close();
});
