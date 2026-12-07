// [31-core-mandataria] Nucleo: cia mandataria (a que emite o bilhete) e o que ela oferece para a venda
// Sem DOM/window/localStorage: roda em qualquer motor JS (ver tests/core-sem-dom.test.cjs).
//
// Regra da mandataria (decidida pelo usuario em 30/11/2026):
//   1. a cia validadora que o proprio GDS declara ("VALIDATING CARRIER XX"), quando houver;
//   2. senao, a cia do PRIMEIRO trecho internacional (origem ou destino fora do Brasil), pelo codigo do voo
//      (code-share: vale a cia do codigo do voo, nao a que opera);
//   3. itinerario sem trecho internacional: a cia do primeiro trecho.
// O operador pode corrigir (campo "Cia mandataria"); campo vazio = automatica.

// Aeroportos do Brasil = bloco "Brasil" de IATA_NAMES (20-core-dados.js; o teste confere que sao os mesmos).
const AEROPORTOS_BRASIL = new Set(("GRU CGH VCP GIG SDU BSB SSA FOR REC BEL MAO CWB POA FLN GYN VIX NAT MCZ AJU THE CGB PVH RBR MCP BVB PMW " +
  "SLZ JPA MGF LDB UDI CGR IMP CXJ JOI NVT XAP SJK CFB JDO PNZ IOS BPS BZC MOC IPN RAO UBA PPB MAB STM IGU BAU ARU GVR PNB CIZ OAL RGL").split(" "));

// Facilidades mostradas na COTACAO (as que ajudam a vender), na ordem do aviso. As demais facilidades da planilha
// (multa, correcao/troca de nome, extensao de validade, reembolso nao voado...) ficam nos dados para a Reemissao.
const FACILIDADES_VENDA = [
  ["ADVP", "ADVP (advance purchase)"],
  ["T24", "Tarifa 24h"],
  ["MINSTAY", "Permanência mínima (min stay)"],
  ["REDUCAO", "Redução de classe"],
  ["FAREMATCH", "Fare match"],
  ["LISTA", "Lista de espera"],
  ["BAGAGEM", "Bagagem"],
  ["ASSENTO", "Assento"],
  ["VIP", "Sala VIP"],
  ["VOUCHER", "Voucher / desconto"],
];

function ciaValidadoraDoGds(texto){
  const m = String(texto || "").match(/VALIDATING\s+CARRIER\s*[-–:]?\s*([A-Z0-9]{2})\b/i);
  return m ? m[1].toUpperCase() : null;
}

// Mesma companhia: mesmo codigo, ou codigos que dividem a mesma aba da planilha (ex.: LA e JJ = LATAM).
function mesmaCia(a, b){
  if (!a || !b) return false;
  if (a === b) return true;
  const ra = Object.prototype.hasOwnProperty.call(FACILIDADES_POR_CIA, a) ? FACILIDADES_POR_CIA[a].n : null;
  const rb = Object.prototype.hasOwnProperty.call(FACILIDADES_POR_CIA, b) ? FACILIDADES_POR_CIA[b].n : null;
  return !!ra && ra === rb;
}

// segs: trechos do parser ({airline, org, dst, surface}); texto: itinerario + mascaras coladas (para achar a validadora).
function detectarMandataria(segs, texto){
  const aereos = (segs || []).filter(s => s && !s.surface && s.airline);
  const estrangeiro = (a) => !!a && !AEROPORTOS_BRASIL.has(a) && Object.prototype.hasOwnProperty.call(IATA_NAMES, a);
  const primInt = aereos.find(s => estrangeiro(s.org) || estrangeiro(s.dst));
  const porRegra = primInt ? String(primInt.airline).toUpperCase() : null;
  // Validadora HR (Hahn Air) ou GP (APG) e a plataforma de emissao, nao a cia: a mandataria segue as regras 2 e 3.
  let declarada = ciaValidadoraDoGds(texto);
  const via = declarada === "HR" || declarada === "GP" ? declarada : "";
  if (via) declarada = null;
  const desconhecidos = [];
  aereos.forEach(s => [s.org, s.dst].forEach(a => {
    if (a && !AEROPORTOS_BRASIL.has(a) && !Object.prototype.hasOwnProperty.call(IATA_NAMES, a) && desconhecidos.indexOf(a) < 0) desconhecidos.push(a);
  }));
  let cia = null, criterio = null;
  if (declarada) { cia = declarada; criterio = "GDS"; }
  else if (porRegra) { cia = porRegra; criterio = "INTERNACIONAL"; }
  else if (aereos.length) { cia = String(aereos[0].airline).toUpperCase(); criterio = "PRIMEIRA"; }
  return {
    cia, criterio, declarada, porRegra, via,
    divergente: !!(declarada && porRegra && !mesmaCia(declarada, porRegra)),
    semInternacional: aereos.length > 0 && !primInt,
    desconhecidos
  };
}

// manual = codigo digitado pelo operador (vazio = automatica)
function mandatariaEfetiva(segs, texto, manual){
  const auto = detectarMandataria(segs, texto);
  const m = String(manual || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (m.length === 2) return Object.assign({}, auto, { cia: m, criterio: "MANUAL", automatica: auto.cia });
  return Object.assign({}, auto, { automatica: auto.cia });
}

// O que a cia oferece para vender, segundo a planilha de facilidades.
// estado: "SEM_CIA" (cia fora da planilha) | "SEM_DADOS" (aba sem nada preenchido) | "NENHUMA" (so "Nao" nas facilidades de venda) | "OK"
function facilidadesDaCia(cod){
  const c = String(cod || "").toUpperCase();
  if (!c || !Object.prototype.hasOwnProperty.call(FACILIDADES_POR_CIA, c)) return { cod: c, nome: null, estado: "SEM_CIA", itens: [] };
  const reg = FACILIDADES_POR_CIA[c];
  if (reg.f === null) return { cod: c, nome: reg.n, estado: "SEM_DADOS", itens: [] };
  const itens = FACILIDADES_VENDA
    .filter(par => Object.prototype.hasOwnProperty.call(reg.f, par[0]))
    .map(par => ({ chave: par[0], rotulo: par[1], texto: reg.f[par[0]] || "" }));
  return { cod: c, nome: reg.n, estado: itens.length ? "OK" : "NENHUMA", itens };
}
