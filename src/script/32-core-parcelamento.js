// [32-core-parcelamento] Nucleo: parcelamento sem juros e cartoes aceitos por cia (mandataria)
// Sem DOM/window/localStorage: roda em qualquer motor JS (ver tests/core-sem-dom.test.cjs).
//
// Dados preenchidos aos poucos, cia por cia, com as tabelas operacionais que o usuario envia. Cia que nao esta aqui = o campo de
// parcelamento continua manual, como sempre foi.
//   semJuros      : maximo de parcelas SEM juros no parcelamento padrao da cia (a taxa de embarque e cobrada na 1a parcela).
//   cartoes       : codigos dos cartoes aceitos (aparecem no e-mail da agencia, por decisao do usuario em 04/12/2026).
//   cartaoObs     : condicao do cartao que tambem vai no e-mail (ex.: "somente cartoes de pessoa fisica emitidos no Brasil").
//   avisoOperador : texto SO para o operador, embaixo do campo de parcelamento (nunca no e-mail).
//   grupoOnline   : codigos de voo que contam como "online" para parcelar; trecho de outra cia gera um AVISO ao operador
//                   (o app nao calcula a % de offline: so avisa para conferir).
//   avisoOffline  : texto desse aviso.
// FORA daqui, de proposito: o parcelamento COM juros exclusivo RA (7x a 10x, coeficientes) e as regras do sistema Farelogix.
// Sao so para o operador (a tabela os marca "nao repassar as agencias") e o calculo automatico fica para depois.
//   AA (04/12/2026): ate 6x sem juros (AX, DC, VI, MC, EL), igual em todas as origens/destinos/classes.
//   AF e KL (04/12/2026): ate 4x sem juros em todas as classes; so cartao de pessoa fisica emitido no Brasil; em NDC so no POS interno da RA;
//     origem Brasil com "outros destinos" so parcela se 100% online (trechos curtos offline dentro do mesmo continente tambem parcelam).
//   TP (04/12/2026): ate 10x sem juros; cartoes emitidos no Brasil, pessoa fisica (corporativo so a vista); so parcela com offline ate 30%
//     (voo code share com 5K conta como online); saida que nao seja TP ou offline acima de 30% = a vista.
const CARTOES_PADRAO = ["AX", "DC", "VI", "MC", "EL"];
const PARCELAMENTO_POR_CIA = {
  AA: { semJuros: 6, cartoes: CARTOES_PADRAO },
  AF: {
    semJuros: 4, cartoes: CARTOES_PADRAO,
    cartaoObs: "somente cartões de pessoa física emitidos no Brasil",
    avisoOperador: "Em emissão NDC o parcelamento só vale no POS interno da RA.",
    grupoOnline: ["AF", "KL", "JJ", "LA", "G3"],
    avisoOffline: "AF/KL só parcelam com 100% online (voo de outra cia, exceto addon JJ/LA/G3 no Brasil, só parcela em trechos curtos dentro do mesmo continente). Confira.",
  },
  KL: {
    semJuros: 4, cartoes: CARTOES_PADRAO,
    cartaoObs: "somente cartões de pessoa física emitidos no Brasil",
    avisoOperador: "Em emissão NDC o parcelamento só vale no POS interno da RA.",
    grupoOnline: ["AF", "KL", "JJ", "LA", "G3"],
    avisoOffline: "AF/KL só parcelam com 100% online (voo de outra cia, exceto addon JJ/LA/G3 no Brasil, só parcela em trechos curtos dentro do mesmo continente). Confira.",
  },
  TP: {
    semJuros: 10, cartoes: CARTOES_PADRAO,
    cartaoObs: "cartões emitidos no Brasil; pessoa física parcela, corporativo somente à vista",
    grupoOnline: ["TP", "5K", "JJ", "LA", "G3", "AD"],
    avisoOffline: "TAP só parcela com offline até 30% (com quebra tarifária calcule pela tarifa do offline; sem quebra, pela milhagem). Acima disso, ou saída que não seja TP, é à vista.",
  },
};

const CARTAO_NOME = { AX: "Amex", DC: "Diners", VI: "Visa", MC: "Mastercard", EL: "Elo" };

// null quando a cia nao tem regra cadastrada.
function parcelamentoDaCia(cod){
  const c = String(cod || "").toUpperCase();
  return Object.prototype.hasOwnProperty.call(PARCELAMENTO_POR_CIA, c) ? PARCELAMENTO_POR_CIA[c] : null;
}

// ["AX","VI"] -> "Amex e Visa"; ["AX","DC","VI"] -> "Amex, Diners e Visa"
function nomesDosCartoes(cartoes){
  const nomes = (cartoes || []).map(c => CARTAO_NOME[c] || c);
  if(nomes.length <= 1) return nomes.join("");
  return nomes.slice(0, -1).join(", ") + " e " + nomes[nomes.length - 1];
}

// Texto que vai no e-mail depois das parcelas: "Amex, Diners ... e Elo" + condicao do cartao, quando houver.
function textoCartoesDoEmail(regra){
  if(!regra || !regra.cartoes || !regra.cartoes.length) return "";
  return nomesDosCartoes(regra.cartoes) + (regra.cartaoObs ? "; " + regra.cartaoObs : "");
}

// Codigos de cia dos trechos aereos que ficam FORA do grupo online da regra (sem repetir). [] = tudo online ou regra sem grupo.
function ciasForaDoGrupoOnline(regra, segs){
  if(!regra || !regra.grupoOnline) return [];
  const fora = [];
  for(const s of (segs || [])){
    const a = s && !s.surface && s.airline ? String(s.airline).toUpperCase() : "";
    if(a && regra.grupoOnline.indexOf(a) < 0 && fora.indexOf(a) < 0) fora.push(a);
  }
  return fora;
}
