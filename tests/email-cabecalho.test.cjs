// Cabecalho do e-mail da Cotacao: roxo #5b2d8e (antes azul-marinho #002554) e o simbolo da RA (branco, embutido) ao lado do titulo.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { execFileSync } = require("node:child_process");
const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");

const root = join(__dirname, "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const novoApp = () => new JSDOM(html, { runScripts: "dangerously", url: "https://cotacao.test/" }).window;
const $ = (app, id) => app.document.getElementById(id);
const bloco = (nome) => readFileSync(join(root, "exemplos_gds", nome), "utf8").match(/```text\s*([\s\S]*?)```/i)[1].trim();

function gerar() {
  const app = novoApp();
  const raw = bloco("sabre_origem_exterior_eur_virada_ano.txt");
  $(app, "itin").value = raw; $(app, "maskADT").value = raw;
  // cabines ja confirmadas (o popup nao roda no jsdom); o CRC as leva, e ao reabrir o popup nao abre
  app.eval(`(function(){ const t = $("itin").value;
    const segs = parseItinerary(t, detectGDSFromItin(t), inferYearFromText(t)).filter(s => s && !s.surface);
    cabinConfirmState = { itinText: t, cabins: segs.map(() => "Econômica") }; })()`);
  app.build();
  return { app, email: $(app, "preview").dataset.html };
}

test("cabecalho: fundo roxo #5b2d8e, rotulo em lilas e o azul-marinho antigo nao aparece em nenhum lugar do e-mail", () => {
  const { app, email } = gerar();
  assert.match(email, /<td bgcolor="#5b2d8e" style="background-color:#5b2d8e;/);
  assert.match(email, /color:#e3d5f5;">RexturAdvance</);
  assert.equal(/#002554/i.test(email), false, "sobrou azul-marinho no e-mail");
  assert.equal(/#c9d6e8/i.test(email), false, "sobrou o azul-claro do rotulo");
  // as barras de secao acompanham (borda esquerda roxa)
  assert.ok((email.match(/border-left:3px solid #5b2d8e/g) || []).length >= 2, "barras de secao em roxo");
  // o filete da marca continua com as quatro cores (o #8c4593 fica visivel porque e mais claro que o roxo do fundo)
  for (const cor of ["#ed458f", "#8c4593", "#04a8db", "#f2a75e"]) assert.ok(email.includes(cor), cor);
  app.close();
});

test("cabecalho: simbolo da RA embutido (data URI PNG), com tamanho fixo e alt vazio, antes do titulo", () => {
  const { app, email } = gerar();
  const doc = new JSDOM("<body>" + email + "</body>").window.document;
  const img = doc.querySelector("img");
  assert.ok(img, "tem o simbolo");
  assert.match(img.getAttribute("src"), /^data:image\/png;base64,[A-Za-z0-9+/=]+$/);
  assert.equal(img.getAttribute("width"), "52");
  assert.equal(img.getAttribute("height"), "58");
  assert.equal(img.getAttribute("alt"), "", "sem texto alternativo: se o Outlook nao mostrar a imagem, nao aparece 'x' nem legenda");
  assert.match(img.getAttribute("style"), /display:\s*block/);
  assert.equal(doc.querySelectorAll("img").length, 1, "so o simbolo; nada de imagem externa");
  // a imagem vem antes do titulo, na mesma linha do cabecalho
  const tr = img.closest("tr");
  assert.match(tr.textContent, /RexturAdvance\s*Cotação INTER/);
  assert.ok(img.compareDocumentPosition(doc.body.querySelector("td[bgcolor] table table")) !== 0);
  app.close();
});

test("o simbolo embutido e exatamente o arquivo ferramentas/assets (travado) e o arquivo gerado esta em dia", () => {
  const app = novoApp();
  const png = readFileSync(join(root, "ferramentas", "assets", "simbolo-ra-branco-128.png"));
  const src = app.eval("EMAIL_SIMBOLO.src");
  assert.equal(src, "data:image/png;base64," + png.toString("base64"));
  assert.ok(png.length < 8000, "o simbolo pesa " + png.length + " bytes");
  // PNG 115x128 COM transparencia: RGBA (6), cinza+alfa (4) ou paleta (3) com bloco tRNS
  assert.equal(png.readUInt32BE(16), 115); assert.equal(png.readUInt32BE(20), 128);
  const tipoCor = png[25];
  assert.ok(tipoCor === 6 || tipoCor === 4 || (tipoCor === 3 && png.includes(Buffer.from("tRNS"))), "PNG sem transparencia (tipo de cor " + tipoCor + ")");
  const out = execFileSync(process.execPath, [join(root, "ferramentas", "gerar-simbolo-email.cjs"), "--check"], { encoding: "utf8" });
  assert.match(out, /OK/);
  app.close();
});

test("texto simples ao copiar: o cabecalho continua em duas linhas e a imagem nao entra no texto", () => {
  const { app, email } = gerar();
  const texto = app.emailPlainText(email);
  assert.match(texto, /^RexturAdvance$/m);
  assert.match(texto, /^Cotação INTER — Nova emissão$/m);
  assert.equal(/base64|data:image/.test(texto), false);
  app.close();
});

test("e-mail segue com largura fixa de 680 e o CRC do rodape continua sendo lido", () => {
  const { app, email } = gerar();
  assert.match(email, /width="680"/);
  const b = novoApp();
  $(b, "crcInput").value = $(app, "preview").textContent;     // o CRC do rodape vem em varias linhas (<br>); o leitor junta
  assert.match($(b, "crcInput").value, /CRC1-/);
  $(b, "btnLoadCRC").click();
  assert.equal($(b, "crcMsg").classList.contains("warn"), false, $(b, "crcMsg").textContent);
  app.close(); b.close();
});
