// Cabine por classe (RBD) de cada companhia: a tabela vem da planilha brand-fare (ferramentas/gerar-cabines.cjs).
// A mesma letra muda de cabine conforme a cia; so a tabela da cia infere Premium Economy.
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const crypto = require("node:crypto");
const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const ger = require("../ferramentas/gerar-cabines.cjs");

const root = join(__dirname, "..");
const html = readFileSync(join(root, "index.html"), "utf8");
const novoApp = () => new JSDOM(html, { runScripts: "dangerously", url: "https://cotacao.test/" }).window;
const tabelaDoApp = (app) => JSON.parse(app.eval("JSON.stringify(CABINE_POR_CIA)"));
const bloco = (nome) => readFileSync(join(root, "exemplos_gds", nome), "utf8").match(/```text\s*([\s\S]*?)```/i)[1].trim();

test("com a companhia, a mesma letra vira a cabine DA cia (inclusive Premium Economy)", () => {
  const app = novoApp();
  const c = (rbd, cia) => app.cabinePorRBD(rbd, cia);
  assert.equal(c("W", "LA"), "Premium Economy");     // LATAM: W,P,R,F = Premium Economy
  assert.equal(c("P", "LA"), "Premium Economy");
  assert.equal(c("P", "AA"), "Premium Economy");     // American: P = Premium Economy
  assert.equal(c("P", "AF"), "Primeira Classe");     // Air France: P = La Premiere
  assert.equal(c("P", "AD"), "Econômica");           // Azul: P = Economica
  assert.equal(c("R", "AA"), "Executiva");
  assert.equal(c("R", "AM"), "Econômica");
  assert.equal(c("J", "LA"), "Executiva");
  assert.equal(c("y", "la"), "Econômica", "minusculas");
  assert.equal(c("W", " LA "), "Premium Economy", "espacos");
  app.close();
});

test("codigos IATA de uma mesma cia usam a mesma tabela (LATAM: LA, JJ, LP...)", () => {
  const app = novoApp();
  for (const cod of ["LA", "JJ", "LP", "XL", "4M", "4C", "PZ"]) assert.equal(app.cabinePorRBD("W", cod), "Premium Economy", cod);
  app.close();
});

test("cia conhecida mas letra ambigua na planilha ou fora da tabela dela: sem palpite (nao adivinha)", () => {
  const app = novoApp();
  // Correcoes confirmadas pelo usuario (01/12/2026), onde a planilha lista a letra em duas cabines:
  // Air Europa F = Premium Economy (a tabela generica diria Primeira); United K = Economica, R = Premium Economy.
  assert.equal(app.cabinePorRBD("F"), "Primeira Classe");
  assert.equal(app.cabinePorRBD("F", "UX"), "Premium Economy");
  assert.equal(app.cabinePorRBD("K", "UA"), "Econômica");
  assert.equal(app.cabinePorRBD("R", "UA"), "Premium Economy");
  assert.equal(app.cabinePorRBD("J", "UA"), "Executiva");
  assert.equal(app.cabinePorRBD("", "LA"), null);
  assert.equal(app.cabinePorRBD("WW", "LA"), null);
  assert.equal(app.cabinePorRBD("1", "LA"), null);
  app.close();
});

test("sem cia, ou cia sem tabela propria: continua a tabela generica e conservadora", () => {
  const app = novoApp();
  for (const cia of [undefined, null, "", "CA", "XX"]) {
    assert.equal(app.cabinePorRBD("J", cia), "Executiva", String(cia));
    assert.equal(app.cabinePorRBD("F", cia), "Primeira Classe");
    assert.equal(app.cabinePorRBD("W", cia), null, "Premium Economy nunca e inferida sem a tabela da cia");
    assert.equal(app.cabinePorRBD("R", cia), null);
  }
  app.close();
});

test("itinerario: cabine unica, cabine mista e Premium Economy por cia", () => {
  const app = novoApp();
  const seg = (airline, rbd) => ({ airline, rbd, surface: false });
  assert.deepEqual(JSON.parse(JSON.stringify(app.inferirCabineItinerario([seg("LA", "W"), seg("LA", "W")]))), { cabine: "Premium Economy", mista: false });
  assert.deepEqual(JSON.parse(JSON.stringify(app.inferirCabineItinerario([seg("LA", "W"), seg("LA", "J")]))), { cabine: null, mista: true });
  assert.deepEqual(JSON.parse(JSON.stringify(app.inferirCabineItinerario([seg("LA", "Y"), seg("AM", "R")]))), { cabine: "Econômica", mista: false });
  assert.equal(app.effectiveCabinMista([seg("AA", "Q"), seg("AA", "R")]), true);
  assert.equal(app.effectiveCabinMista([{ ...seg("AA", "R"), cabinConfirmed: "Econômica" }, seg("AA", "Q")]), false, "a cabine confirmada no popup manda");
  app.close();
});

test("exemplo real da American (ida em Q, volta em R): agora a volta e Executiva, nao Economica", () => {
  const app = novoApp();
  const t = bloco("sabre_bag_allowance_direcional_aa.txt");
  const segs = app.parseItinerary(t, app.detectGDSFromItin(t), app.inferYearFromText(t)).filter((s) => s && !s.surface);
  assert.deepEqual(Array.from(segs, (s) => s.airline + ":" + s.rbd), ["AA:Q", "AA:Q", "AA:R"]);
  assert.deepEqual(Array.from(segs, (s) => app.cabinePorRBD(s.rbd, s.airline)), ["Econômica", "Econômica", "Executiva"]);
  assert.equal(app.inferirCabineItinerario(segs).mista, true);
  app.close();
});

// ---- integridade da tabela gerada ----
test("tabela por cia: letras A-Z, nenhuma letra em duas cabines, codigos de 2 caracteres", () => {
  const app = novoApp();
  const tab = tabelaDoApp(app);
  assert.ok(Object.keys(tab).length >= 25);
  for (const [cod, c] of Object.entries(tab)) {
    assert.match(cod, /^[A-Z0-9]{2}$/);
    assert.deepEqual(Object.keys(c), ["E", "P", "B", "F"], cod);
    const todas = Object.values(c).join("");
    assert.match(todas, /^[A-Z]*$/, cod);
    assert.equal(new Set(todas).size, todas.length, cod + ": letra repetida entre cabines");
    assert.ok(c.E.length > 0, cod + ": sem Economica");
    assert.ok("YBMQL".split("").every((l) => !todas.includes(l) || c.E.includes(l)), cod + ": Y/B/M/Q/L fora da Economica");
  }
  app.close();
});

test("tabela por cia: o selo confere (ninguem editou o arquivo gerado a mao) e a data e valida", () => {
  const app = novoApp();
  const tab = tabelaDoApp(app);
  assert.equal(app.eval("CABINE_POR_CIA_SELO"), ger.selo(tab));
  assert.equal(ger.selo(tab), crypto.createHash("sha256").update(JSON.stringify(tab)).digest("hex").slice(0, 12));
  assert.match(app.eval("CABINE_POR_CIA_DATA"), /^\d{4}-\d{2}-\d{2}$/);
  app.close();
});

test("tabela por cia: codigos com tabela + codigos excluidos (tabela identica a de outra cia) = todos os de NOME_PARA_IATA", () => {
  const app = novoApp();
  const todos = Object.values(ger.NOME_PARA_IATA).flat().sort();
  const com = Object.keys(tabelaDoApp(app));
  const excl = JSON.parse(app.eval("JSON.stringify(CABINE_POR_CIA_EXCLUIDAS)"));
  assert.deepEqual([...com, ...excl].sort(), todos);
  assert.equal(com.some((c) => excl.includes(c)), false, "nenhum codigo nos dois");
  // brand-fare de 03/12/2026: o dono corrigiu as 10 abas que eram copia; so a GOL (G3) fica de fora, por decisao do usuario
  assert.deepEqual(excl, ["G3"]);
  for (const c of ["H2", "TP", "ET", "DT", "SA", "IB", "NH", "KE", "KL", "LH", "LX", "LA", "AA", "AF", "DL", "UA", "AM"]) assert.ok(com.includes(c), c + " deveria ter tabela");
  app.close();
});

test("cia excluida por tabela suspeita volta a tabela generica (nao usa dado possivelmente copiado)", () => {
  const app = novoApp();
  for (const cia of ["G3"]) {
    assert.equal(app.cabinePorRBD("J", cia), "Executiva", cia);
    assert.equal(app.cabinePorRBD("W", cia), null, cia + ": Premium Economy so com tabela confiavel da cia");
    assert.equal(app.cabinePorRBD("N", cia), "Econômica", cia);
  }
  app.close();
});

test("rodape mostra de quando e a tabela de cabines", () => {
  const app = novoApp();
  assert.match(app.document.getElementById("buildId").textContent, /cabines por cia de \d{2}\/\d{2}\/\d{4}/);
  app.close();
});

// ---- gerador (funcoes puras, sem a planilha) ----
const aba = (...linhas) => linhas;

test("gerador: le a tabela de cabines, ignora a de comandos (depois de SABRE) e junta as letras", () => {
  const r = ger.extrairCabinesDaAba(aba(
    ["VOLTAR AO MENU"], ["CABINE", "CLASSES"],
    ["ECONÔMICA", "Y,B,M, Q"], ["PREMIUMECONOMY", "W,S"], ["BUSINESS", "J,C,D"], ["FIRST", "F,A"],
    [null], ["SABRE", null, null, "AMADEUS"],
    ["PREMIUMECONOMYSTANDARD", "WPNCB¥BRRL"],
  ), "TESTE");
  assert.deepEqual(r.cabines, { E: "BMQY", P: "SW", B: "CDJ", F: "AF" });
  assert.deepEqual(r.erros, []);
});

test("gerador: lista com virgula no inicio e fim, rotulo FIRTS, e variantes de 2 letras ignoradas com aviso", () => {
  const r = ger.extrairCabinesDaAba(aba(["ECONÔMICA", "Y, B,"], ["PREMIUMECONOMY", ",W,E"], ["FIRTS", "F, FN"]), "T");
  assert.deepEqual(r.cabines, { E: "BY", P: "EW", B: "", F: "F" });
  assert.equal(r.firts, true);
  assert.match(r.avisos.join("|"), /codigos de 2 letras ignorados \(FN\)/);
});

test("gerador: a mesma letra em duas cabines da mesma cia sai da tabela, com aviso (nao vira palpite errado)", () => {
  const r = ger.extrairCabinesDaAba(aba(["ECONÔMICA", "Y,N,G"], ["PREMIUMECONOMY", "W,N"], ["BUSINESS", "J,G"]), "IBERIA");
  assert.deepEqual(r.cabines, { E: "Y", P: "W", B: "J", F: "" });
  assert.match(r.avisos.join("|"), /IBERIA: letra\(s\) G,N em mais de uma cabine/);
});

test("gerador: linha de cabine que nao e lista de letras vira aviso, e aba sem nenhuma letra e erro", () => {
  const a = ger.extrairCabinesDaAba(aba(["ECONÔMICA", "Y,B"], ["BUSINESS", "ver site da cia"]), "X");
  assert.match(a.avisos.join("|"), /linha "BUSINESS" ignorada/);
  const b = ger.extrairCabinesDaAba(aba(["TITULO", "nada"]), "VAZIA");
  assert.match(b.erros.join("|"), /nenhuma letra/);
});

test("gerador: aba de cia nova (sem codigo IATA) e erro; aba que sumiu e aviso; MENU e ignorado", () => {
  const ok = aba(["ECONÔMICA", "Y"], ["BUSINESS", "J"]);
  const r = ger.montarTabela({ "MENU": aba(["x"]), "LATAM": ok, "CIA NOVA": ok });
  assert.match(r.erros.join("|"), /aba "CIA NOVA" nao esta em NOME_PARA_IATA/);
  assert.ok(r.tabela.LA && r.tabela.JJ, "LATAM vale para todos os codigos dela");
  assert.match(r.avisos.join("|"), /nao tem mais a aba "AZUL"/);
});

test("gerador: correcao confirmada de letra fixa a letra na cabine certa, com aviso; correcao sem efeito tambem avisa", () => {
  const rows = aba(["ECONÔMICA", "Y,B,F"], ["PREMIUMECONOMY", "F"], ["BUSINESS", "J,C"]);
  const r = ger.extrairCabinesDaAba(rows, "AIR EUROPA", {}, { F: "P" });
  assert.deepEqual(r.cabines, { E: "BY", P: "F", B: "CJ", F: "" });
  assert.match(r.avisos.join("|"), /letra F fixada em P por correcao confirmada \(a planilha a lista em E e P\)/);
  // sem a correcao, a letra seria ambigua e sairia da tabela
  assert.deepEqual(ger.extrairCabinesDaAba(rows, "X").cabines, { E: "BY", P: "", B: "CJ", F: "" });
  const sem = ger.extrairCabinesDaAba(rows, "X", {}, { Z: "B" });
  assert.match(sem.avisos.join("|"), /correcao da letra Z sem efeito/);
  // a regra real do gerador: Air Europa F e United K/R
  assert.deepEqual(ger.CORRECOES_LETRA, { "AIR EUROPA": { F: "P" }, "UNITED": { K: "E", R: "P" } });
});

test("gerador: abas de cias diferentes com a MESMA tabela ficam de fora (copia?); grupo confirmado (Lufthansa/Swiss) fica", () => {
  const igual = aba(["ECONÔMICA", "Y,B,M"], ["BUSINESS", "J,C"]);
  const outra = aba(["ECONÔMICA", "Y,B,M,K"], ["BUSINESS", "J,C,D"]);
  const r = ger.montarTabela({ "ETHIOPIAN": igual, "SKY": igual, "TAP": outra, "LUFTHANSA": igual, "SWISS": igual });
  assert.deepEqual(Object.keys(r.tabela).sort(), ["TP"].sort(), "so TAP e unica; ETHIOPIAN, SKY e LH/Swiss iguais entre si");
  assert.match(r.avisos.join("|"), /SUSPEITA: .*ETHIOPIAN.*SKY.*MESMA tabela/);
  const g = ger.montarTabela({ "LUFTHANSA": igual, "SWISS": igual, "TAP": outra });
  assert.deepEqual(Object.keys(g.tabela).sort(), ["LH", "LX", "TP"]);
  assert.deepEqual(g.excluidas, []);
  assert.deepEqual(r.excluidas, ["ET", "H2", "LH", "LX"]);
});

test("gerador: a aba GOL fica de fora por decisao (letras por rota), com aviso, e o codigo G3 vai para as excluidas", () => {
  const r = ger.montarTabela({ "GOL": aba(["ECONÔMICA", "O, G, M | Domestico Brasil"], ["BUSINESS", "C, L, F, D"]), "TAP": aba(["ECONÔMICA", "Y,B,M"], ["BUSINESS", "J,C"]) });
  assert.deepEqual(Object.keys(r.tabela), ["TP"]);
  assert.deepEqual(r.excluidas, ["G3"]);
  assert.match(r.avisos.join("|"), /GOL: aba FORA da tabela por decisao/);
  assert.deepEqual(r.erros, []);
});

test("gerador: observacao entre parenteses depois das letras (Korean, KLM) e ignorada com aviso; as letras valem", () => {
  const r = ger.extrairCabinesDaAba(aba(["ECONÔMICA", "Y, B, M"], ["PREMIUMECONOMY", "V, W, P, N, E (Obs: V e W são Economy em voos domésticos na Coreia do Sul)"], ["BUSINESS", "J, C"]), "KOREAN");
  assert.equal(r.cabines.P, "EPVWN".split("").sort().join(""));
  assert.match(r.avisos.join("|"), /KOREAN: observacao entre parenteses na linha "PREMIUMECONOMY" ignorada/);
  // texto sem lista de letras antes do parentese continua ignorado como antes
  const x = ger.extrairCabinesDaAba(aba(["ECONÔMICA", "Y, B"], ["PREMIUMECONOMY", "(Obs: sem premium)"]), "T");
  assert.equal(x.cabines.P, "");
});

test("gerador: correcao explicita de rotulo da United (linha FIRTS = Executiva) aparece como aviso", () => {
  const r = ger.montarTabela({ "UNITED": aba(["ECONÔMICA", "W ,S ,XN ,Y"], ["PREMIUMECONOMY", "O ,A ,R"], ["FIRTS", "IN ,J ,C ,D ,Z ,P ,I"]) });
  assert.deepEqual(r.tabela.UA, { E: "SWY", P: "AOR", B: "CDIJPZ", F: "" });
  assert.match(r.avisos.join("|"), /UNITED: linha "FIRTS" tratada como cabine B por correcao explicita/);
});

test("gerador: United com o rotulo corrigido para FIRST continua tratada como Executiva (decisao do usuario, 03/12/2026)", () => {
  const r = ger.montarTabela({ "UNITED": aba(["ECONÔMICA", "W ,S ,XN ,Y"], ["PREMIUMECONOMY", "O ,A ,R"], ["FIRST", "IN ,J ,C ,D ,Z ,P ,I"]) });
  assert.deepEqual(r.tabela.UA, { E: "SWY", P: "AOR", B: "CDIJPZ", F: "" });
  assert.match(r.avisos.join("|"), /UNITED: linha "FIRST" tratada como cabine B por correcao explicita/);
});

test("gerador: o arquivo gerado e JS valido, devolve a mesma tabela e o selo bate; diferencas apontam o que mudou", () => {
  const tab = { AA: { E: "BY", P: "W", B: "J", F: "F" }, "4M": { E: "Y", P: "", B: "J", F: "" } };
  const src = ger.montarArquivo(tab, { fonteHash: "abc123", data: "2026-11-30" });
  const lido = new Function(src + "\nreturn { t: CABINE_POR_CIA, selo: CABINE_POR_CIA_SELO, data: CABINE_POR_CIA_DATA };")();
  assert.deepEqual(lido.t, tab);
  assert.equal(lido.selo, ger.selo(tab));
  assert.equal(lido.data, "2026-11-30");
  const nova = { AA: { E: "BYW", P: "", B: "J", F: "F" }, UA: { E: "Y", P: "", B: "J", F: "" } };
  const d = ger.diferencas(tab, nova);
  assert.ok(d.includes('~ AA E: "BY" -> "BYW"'));
  assert.ok(d.includes('~ AA P: "W" -> ""'));
  assert.ok(d.includes("+ UA: cia nova na tabela"));
  assert.ok(d.includes("- 4M: saiu da tabela"));
});
