// [32-core-parcelamento] Nucleo: parcelamento sem juros e cartoes aceitos por cia (mandataria)
// Sem DOM/window/localStorage: roda em qualquer motor JS (ver tests/core-sem-dom.test.cjs).
//
// Dados preenchidos aos poucos, cia por cia, com as tabelas operacionais que o usuario envia. Cia que nao esta aqui = o campo de
// parcelamento continua manual, como sempre foi.
//   semJuros: maximo de parcelas SEM juros no parcelamento padrao da cia (a taxa de embarque e cobrada na 1a parcela).
//   cartoes : codigos dos cartoes aceitos (aparecem no e-mail da agencia, por decisao do usuario em 04/12/2026).
// FORA daqui, de proposito: o parcelamento COM juros exclusivo RA (7x a 10x, coeficientes) e as regras do sistema Farelogix.
// Sao so para o operador (a tabela os marca "nao repassar as agencias") e o calculo automatico fica para depois.
//   AA: tabela operacional de 04/12/2026: ate 6x sem juros (AX, DC, VI, MC, EL), igual em todas as origens/destinos/classes.
const PARCELAMENTO_POR_CIA = {
  AA: { semJuros: 6, cartoes: ["AX", "DC", "VI", "MC", "EL"] },
  // AF e KL (tabelas de 04/12/2026): ate 4x sem juros em todas as classes e origens; AX, DC, VI, MC, EL.
  // Condicoes que a tabela traz e o app NAO trata ainda: so cartao de pessoa fisica emitido no Brasil; NDC parcela so no POS interno
  // da RA; origem Brasil com "outros destinos" parcela se 100% online (ou trechos curtos offline dentro do mesmo continente).
  AF: { semJuros: 4, cartoes: ["AX", "DC", "VI", "MC", "EL"] },
  KL: { semJuros: 4, cartoes: ["AX", "DC", "VI", "MC", "EL"] },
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
