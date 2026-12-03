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
  // o nome da marca nao pode ser discreto (era 11px; o usuario escolheu a opcao B em 02/12/2026): 17px, do tamanho do titulo,
  // mas em lilas (o titulo e branco), entao os dois nao competem
  const tamanhoMarca = Number(email.match(/font-size:(\d+)px; font-weight:bold; letter-spacing:0\.3px; color:#e3d5f5;">RexturAdvance</)[1]);
  assert.equal(tamanhoMarca, 17, "tamanho da marca: " + tamanhoMarca);
  assert.match(email, /font-size:17px; font-weight:bold; color:#ffffff; padding-top:3px; padding-bottom:12px;">Cotação INTER/);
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

// Decodifica um PNG 8 bits RGB (tipo 2) ou paleta (tipo 3) sem entrelacamento -> { w, h, pixel(x, y) = [r, g, b] }.
// So o que o teste precisa (sem dependencia nova). Recusa PNG com canal alfa.
function decodificarPng(buf) {
  const zlib = require("node:zlib");
  assert.equal(buf.readUInt32BE(0), 0x89504e47, "nao e PNG");
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20), prof = buf[24], tipo = buf[25], entrelac = buf[28];
  assert.equal(prof, 8); assert.equal(entrelac, 0);
  assert.ok(tipo === 2 || tipo === 3, "PNG com canal alfa ou cinza (tipo " + tipo + "): o Outlook descarta a transparencia");
  let pos = 8, idat = [], plte = null, trns = false;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos), nome = buf.toString("ascii", pos + 4, pos + 8), dados = buf.subarray(pos + 8, pos + 8 + len);
    if (nome === "IDAT") idat.push(dados); else if (nome === "PLTE") plte = dados; else if (nome === "tRNS") trns = true;
    pos += 12 + len;
  }
  assert.equal(trns, false, "PNG com bloco tRNS (transparencia)");
  const bruto = zlib.inflateSync(Buffer.concat(idat));
  const bpp = tipo === 2 ? 3 : 1, linha = w * bpp;
  const px = Buffer.alloc(h * linha);
  for (let y = 0; y < h; y++) {
    const filtro = bruto[y * (linha + 1)];
    for (let i = 0; i < linha; i++) {
      const x = bruto[y * (linha + 1) + 1 + i];
      const a = i >= bpp ? px[y * linha + i - bpp] : 0, b = y > 0 ? px[(y - 1) * linha + i] : 0, c = i >= bpp && y > 0 ? px[(y - 1) * linha + i - bpp] : 0;
      let v;
      if (filtro === 0) v = x; else if (filtro === 1) v = x + a; else if (filtro === 2) v = x + b; else if (filtro === 3) v = x + ((a + b) >> 1);
      else { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v = x + (pa <= pb && pa <= pc ? a : (pb <= pc ? b : c)); }
      px[y * linha + i] = v & 255;
    }
  }
  const pixel = (x, y) => tipo === 2 ? [px[y * linha + x * 3], px[y * linha + x * 3 + 1], px[y * linha + x * 3 + 2]] : [plte[px[y * linha + x] * 3], plte[px[y * linha + x] * 3 + 1], plte[px[y * linha + x] * 3 + 2]];
  return { w, h, pixel };
}

test("o simbolo embutido e exatamente o arquivo ferramentas/assets (travado) e o arquivo gerado esta em dia", () => {
  const app = novoApp();
  const png = readFileSync(join(root, "ferramentas", "assets", "simbolo-ra-sobre-roxo-128.png"));
  const src = app.eval("EMAIL_SIMBOLO.src");
  assert.equal(src, "data:image/png;base64," + png.toString("base64"));
  assert.ok(png.length < 14000, "o simbolo pesa " + png.length + " bytes");
  const out = execFileSync(process.execPath, [join(root, "ferramentas", "gerar-simbolo-email.cjs"), "--check"], { encoding: "utf8" });
  assert.match(out, /OK/);
  app.close();
});

test("o simbolo e OPACO e traz o roxo do cabecalho dentro: o Outlook descartou a transparencia do PNG anterior (quadrado branco)", () => {
  const png = readFileSync(join(root, "ferramentas", "assets", "simbolo-ra-sobre-roxo-128.png"));
  const img = decodificarPng(png);                       // recusa PNG com alfa/tRNS
  assert.deepEqual([img.w, img.h], [115, 128]);
  // a cor de fundo da imagem e EXATAMENTE o BRAND do e-mail (senao aparece um retangulo de outro tom no cabecalho)
  const brand = readFileSync(join(root, "src", "script", "60-core-email.js"), "utf8").match(/const BRAND\s*=\s*"#([0-9a-fA-F]{6})"/)[1];
  const hex = (p) => p.map((v) => v.toString(16).padStart(2, "0")).join("");
  for (const [x, y] of [[0, 0], [114, 0], [0, 127], [114, 127], [2, 64]]) assert.equal(hex(img.pixel(x, y)), brand.toLowerCase(), `pixel ${x},${y} deveria ser #${brand}`);
  // e tem o simbolo: uma boa parte dos pixels e (quase) branca
  let claros = 0;
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) { const [r, g, b] = img.pixel(x, y); if (r > 230 && g > 230 && b > 230) claros++; }
  assert.ok(claros > 400, "poucos pixels brancos: " + claros);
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
