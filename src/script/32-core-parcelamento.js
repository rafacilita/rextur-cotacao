// [32-core-parcelamento] Nucleo: parcelamento sem juros e cartoes aceitos por cia (mandataria)
// Sem DOM/window/localStorage: roda em qualquer motor JS (ver tests/core-sem-dom.test.cjs).
//
// Dados preenchidos aos poucos, cia por cia, com as tabelas operacionais que o usuario envia. Cia que nao esta aqui = o campo de
// parcelamento continua manual, como sempre foi.
//   semJuros      : maximo de parcelas SEM juros no parcelamento padrao da cia (a taxa de embarque e cobrada na 1a parcela).
//   semJurosOrigemExterior: teto quando o itinerario comeca FORA do Brasil, se for diferente (BA e IB: 10x do Brasil, 5x de fora).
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
//   UA (04/12/2026): ate 5x sem juros (VI, MC, DC, AX, EL); parcela minima USD 50 por transacao; so parcela 100% online (codeshare so
//     UA Express; trem conta como offline); offline ate 50% = so a vista. Addon JJ, LA, G3, AD.
//   DL (04/12/2026): ate 6x sem juros so em VI, MC, DC e AX (SEM Elo); tarifa minima USD 300 por pax; so parcela 100% DL (addon so LA, JJ, G3 na
//     mesma base tarifaria do internacional); offline ate 50% = so a vista.
//   BA (04/12/2026): origem Brasil ate 10x, origem fora ate 5x, sem juros, so AX, VI, MC e DC (SEM Elo); cartoes emitidos no Brasil e de pessoa
//     fisica; online 100% ou 70% parcelam igual; offline so ate 30%; BA conta IB e codeshare (inclusive JJ/LA) como online; addon G3, JJ, LA.
//   IB (04/12/2026): origem Brasil ate 10x, origem fora ate 5x, sem juros, AX, VI, MC, DC e EL; cartao de pessoa fisica emitido no Brasil;
//     parcela normal via GDS e NDC (a nota de 2024 "NDC so a vista" foi substituida em 28/05/2025); offline so ate 30%; BA conta como online.
//   AC (04/12/2026): ate 6x sem juros so em VI, MC, AX e DC (SEM Elo); parcela minima USD 30; origem fora do Brasil so parcela se o destino
//     for o Brasil; trecho interno Canada/EUA e rotas com offline = a vista; online AC (inclui Express/Rouge, 9M); addon JJ, LA, G3, AD.
//   AM (04/12/2026): ate 12x sem juros so em VI, MC, DC e AX (Elo suspenso); cartao emitido no Brasil e de pessoa fisica; parcela minima
//     R$ 80; offline ate 20% parcela, acima disso a vista; passes internos (Superplan, SkyTeam Mexico Pass) a vista; addon JJ, LA, G3, AD.
//   AV (04/12/2026): ate 10x sem juros (VI, MC, DC, AX, EL); so cartao de pessoa fisica emitido no Brasil (corporativo, internacional e NDC = a vista);
//     sem parcela minima nas placas 134/530/133; online 100% grupo AVTA (codeshare so 2K; addon G3); destinos "todos" aceitam offline ate 50%, e o
//     parcelamento vale se o offline nao passar de 40% da tarifa (calculo pela milhagem: o RF nao abre sozinho).
//   CM (04/12/2026): ate 6x sem juros (AX, DC, MC, VI; EL so no GDS, NDC nao aceita Elo); parcela minima R$ 50; online 51% (offline ate 49%, pela
//     tarifa se houver quebra tarifaria, pela milhagem se nao houver); addon G3, AD, LA. Na NDC com condicao especifica e online 100%.
//   UX (04/12/2026): ate 10x sem juros (VI, MC, DC, AX, EL) so com 100% online UX; fora disso a vista; sem parcela minima.
//   JJ e LA (04/12/2026): ate 4x sem juros (AX, DC, MC, VI, EL e Hipercard); parcela minima R$ 70; cartao Tam Fidelidade ate 10x so 100% online
//     (pedido por OP, so operador); voos de ida e volta do Brasil online LATAM (LA e PZ contam como online), offline ate 49%. A promocao ELATAM/NDC
//     de 26-30/11/2026 ja acabou (riscada na tabela) e nao entra.
//   AR (04/12/2026): ate 6x sem juros (VI, AX, MC, DC, EL); offline ate 40% para emitir (sem incentivo); acima disso consultar a cia.
//   AZ (04/12/2026): ate 6x sem juros; GDS aceita AX, VI, MC e EL (NDC troca o Elo pelo Diners); parcela minima R$ 100; 100% online (codeshare conta
//     como offline); addon JJ, LA, G3, AD.
//   Lote de 04/12/2026 (tabelas TK, LX, LH, SA, H2, QR, ET, EK, OB, NH): ver o texto de cada cia abaixo. Origem fora do Brasil "so a vista" =
//   semJurosOrigemExterior: 1. Parcela minima e demais regras que nao sao calculadas pelo app ficam no aviso so do operador.
//   JA, JL, AD (07/12/2026): JA ate 6x sem juros so Visa e Mastercard (rotas listadas; sem dupla forma de pagamento); JL so a vista (a tabela nao
//   cita cartoes); AD ate 10x sem juros (GDS: AX, DC, VI, MC; NDC/WebService tambem Elo e Hipercard), parcela minima R$ 120, Amex emitido no
//   exterior so a vista, offline ate 30% (pelas milhas; ZI e YU contam como online).
//   KE, DT (07/12/2026): KE so a vista (AX, DC, VI, MC; PF ou corporativo emitido no Brasil; sem dupla forma de pagamento); DT ate 4x sem juros
//   so Visa e Mastercard emitidos no Brasil, so em voos 100% TAAG, origem fora do Brasil so a vista.
//   LY, AT (07/12/2026): LY a vista ou ate 3x sem juros (AX, DC, VI, MC emitidos no Brasil; OTATO LY03; online com addon G3 e LATAM); AT de 2x a 10x
//   sem juros (AX, DC, VI, MC emitidos no Brasil) so quando o Brasil e origem ou destino (senao a vista; OTATO AT02..AT10).
//   SQ (07/12/2026): ate 5x sem juros (AX, DC, VI, MC; so cartao de pessoa fisica emitido no Brasil), em todas as origens; OTATO SQ005 e offline so no aviso.
//   HR / GP (07/12/2026): cias das listas Hahn Air (HR-169) e APG (GP-275) podem ser tarifadas por essas plataformas; o operador escolhe o "Tarifado via".
//   HR: 1x sem juros so Visa e Mastercard (6x COM juros so no RF/POS, aviso do operador); GP: so faturado (INV), sem cartao.
const CARTOES_PADRAO = ["AX", "DC", "VI", "MC", "EL"];

const CIAS_HR = "A3 EI M0 AR AM AW 8U AH KC UU BT BP 2J AC TX 3C HF EN GL AI FL NX MK PX 4N P4 YP GZ HC HM VT TN TC TS ZW UM SB TL VF AS NH Z8 Z7 IZ OZ KP 5O RC GR HZ OS YK AV LR 2K 9V J2 S4 AD J4 UP QH PG JD B2 2T BG NT OB BE SN FB MO QC KR K6 9K BW CX KX 5Z CI MU H5 DE LF CM SS OU CU CY DZ ZE 2D MS LY EK E7 ET EY YU 9F EW BR FN FJ AY 8D FZ XY 5F FP FA GA D4 A9 G3 HB GF HR HU 2L H9 H4 UO HX MR FI JY 6H AZ JL NU J9 QD 7C JQ GK R5 3J HO RQ KQ KM KE KU B0 QV LA JJ XL PZ LP 5L TM FC LM LO 8L LH LG MD MH Q2 AE L6 2M OM ME M9 C6 8M UB NO RA NE NP DD 5N Y7 N4 BJ OA 8P PB P6 PE PR PU CG PD PW P0 HH QR WZ AT BI RJ 7R WB S7 F2 OV SP SV DV TR D2 SC FM ZH 3U SQ H2 H8 GQ DO QS IE SZ SA 9X WN SG UL LE 2I JX 9G XQ S6 PY LX DT TA 5U RO TG VZ GS TV TJ R2 9N OR TB TK UR B7 UN U6 UQ UT HY V4 VJ VN VG VS VA UK V7 VY WS WF WM 7W 2W MF YC YE ZN".split(" ");
const CIAS_GP = "7P VE D3 D9 DN 8J RN 8D R2 H4 QI QM 3Q PQ TD 8B VJ VP EB A3 AH KC UU BT 2J SB TX KS XK HF KM 9U 4N P4 HC HM TN TC AP Z8 Z7 TK GP IZ KP 5O AV LR 2K T0 9V J2 PG ID OD JD BG NT 0B MO QC K6 C2 5Z WX H5 SS CY DZ MS ET FJ FZ BF GA A9 G3 GF HA HX JY AZ 7C R5 RQ KQ KE KY KU TM QV LG MD MH L6 ME 8M RA OA PB PR CG P3 PD PW WZ AT BI RJ WB SP S4 SV DV SC 3U H2 ML IE SZ SA SG UL PY TA VR DT 5U TP RO TG SL UR PS HY VN VG V7".split(" ");

// Cias com acordo de emissao direta no nosso IATA (as que ja tem tabela no app): NUNCA sao emitidas por HR/GP (decisao de 07/12/2026).
// Toda cia com regra de parcelamento tambem conta como direta (ver viasDaCia).
const CIAS_DIRETAS = "4C 4M AA AC AD AF AM AR AV AZ BA CM DL DT EK ET G3 H2 IB JA JJ JL KE KL LA LH LP LX NH OB PZ QR SA TK TP UA UX WJ XL".split(" ");

// Plataformas em que a cia pode ser tarifada: [] = so emissao direta. Cia fora da lista de diretas e presente nas listas
// so emite por essas plataformas: uma unica = marca sozinho; HR e GP = o operador escolhe.
function viasDaCia(cod){
  const c = String(cod || "").toUpperCase();
  const v = [];
  if(CIAS_DIRETAS.indexOf(c) >= 0 || Object.prototype.hasOwnProperty.call(PARCELAMENTO_POR_CIA, c)) return v;
  if(CIAS_HR.indexOf(c) >= 0) v.push("HR");
  if(CIAS_GP.indexOf(c) >= 0) v.push("GP");
  return v;
}

const REGRA_VIA = {
  HR: {
    semJuros: 1, cartoes: ["VI", "MC"],
    avisoOperador: "HR (Hahn Air): tarifar com FXP/R,VC-HR (Amadeus), WPAHR (Sabre), 4PLFB#CHR (Worldspan) ou FQCHR:USD (Galileo) e gravar a tarifa. No GDS só faturado ou cartão Visa/Mastercard à vista (pagamento internacional); até 6x COM juros só no RF via PÓS (coeficientes 2x 0,514748, 3x 0,342037, 4x 0,259191, 5x 0,207623, 6x 0,173201 sobre tarifa + taxa de embarque + RAV; a RC dividida pelas parcelas soma ao valor). Comissão zerada e sem tour code. Codeshare não é permitido (só com acordo das duas cias no formulário Hahn Air). Cia PY: mudar o status para RR.",
  },
  GP: {
    semJuros: 1, cartoes: [], semCartao: true,
    avisoOperador: "GP (APG): o GDS aceita só faturado (INV), sem cartão. Tarifar com FXP/R,VC-GP (Amadeus) ou WPAGP (Sabre) e gravar a tarifa antes de importar a reserva.",
  },
};

// Regra de parcelamento considerando a plataforma escolhida ("" = emissao direta, regra da propria cia).
function regraComVia(regra, via){
  return via && REGRA_VIA[via] ? REGRA_VIA[via] : regra;
}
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
  UA: {
    semJuros: 5, cartoes: CARTOES_PADRAO,
    avisoOperador: "UA: parcela mínima de USD 50,00 por transação. Trem conta como offline (à vista).",
    grupoOnline: ["UA", "JJ", "LA", "G3", "AD"],
    avisoOffline: "UA só parcela com 100% online (codeshare só UA Express; trem conta como offline). Offline, até 50%, é só à vista. Confira.",
  },
  DL: {
    semJuros: 6, cartoes: ["AX", "DC", "VI", "MC"],
    avisoOperador: "DL: tarifa mínima de USD 300,00 por passageiro para parcelar (com 2 ou mais passageiros e um só cartão, vale o total acima de USD 300,00).",
    grupoOnline: ["DL", "LA", "JJ", "G3"],
    avisoOffline: "DL só parcela com 100% DL (addon só LA, JJ ou G3, na mesma base tarifária do internacional). Offline, até 50%, é só à vista. Confira.",
  },
  BA: {
    semJuros: 10, semJurosOrigemExterior: 5, cartoes: ["AX", "DC", "VI", "MC"],
    cartaoObs: "somente cartões emitidos no Brasil e de pessoa física",
    avisoOperador: "BA: origem fora do Brasil parcela em até 5x sem juros. A BA não aceita dupla forma de pagamento (só cartão ou faturado).",
    grupoOnline: ["BA", "IB", "JJ", "LA", "G3"],
    avisoOffline: "BA só parcela com pelo menos 70% online (BA ou IB; codeshare, inclusive JJ/LA, conta como online; no máximo 2 trechos domésticos de addon). Acima de 30% de offline, consulte a cia. Confira.",
  },
  IB: {
    semJuros: 10, semJurosOrigemExterior: 5, cartoes: CARTOES_PADRAO,
    cartaoObs: "somente cartões de pessoa física emitidos no Brasil",
    avisoOperador: "IB: origem fora do Brasil parcela em até 5x sem juros.",
    grupoOnline: ["IB", "BA", "JJ", "LA", "G3"],
    avisoOffline: "IB só parcela com pelo menos 70% online (IB ou BA; codeshare, inclusive JJ/LA, conta como online). Acima de 30% de offline, consulte a cia. Confira.",
  },
  AC: {
    semJuros: 6, cartoes: ["AX", "DC", "VI", "MC"],
    avisoOperador: "AC: parcela mínima de USD 30,00. Origem fora do Brasil só parcela se o destino for o Brasil; trecho interno Canadá/EUA e rotas com offline são à vista.",
    grupoOnline: ["AC", "9M", "JJ", "LA", "G3", "AD"],
    avisoOffline: "AC só parcela rotas 100% online (AC, Express e Rouge). Rotas com offline são só à vista. Confira.",
  },
  AM: {
    semJuros: 12, cartoes: ["AX", "DC", "VI", "MC"],
    cartaoObs: "somente cartões emitidos no Brasil e de pessoa física",
    avisoOperador: "AM: parcela mínima de R$ 80,00. Passes internos (Superplan, SkyTeam México Pass) são à vista.",
    grupoOnline: ["AM", "JJ", "LA", "G3", "AD"],
    avisoOffline: "AM só parcela com até 20% de offline (codeshare JJ AM7800/AM7822 conta como online). Acima disso é só à vista. Confira.",
  },
  AV: {
    semJuros: 10, cartoes: CARTOES_PADRAO,
    cartaoObs: "somente cartão de pessoa física emitido no Brasil; cartão corporativo e internacional somente à vista",
    avisoOperador: "AV: emissão NDC é só à vista. Estoque 134/530/133 sem parcela mínima.",
    grupoOnline: ["AV", "2K", "G3"],
    avisoOffline: "AV parcela com 100% online (grupo AVTA; codeshare só 2K; addon G3). Em destinos \"todos\" é permitido offline até 40% da tarifa (calculado pela milhagem; o RF não abre sozinho); acima disso é à vista. Confira.",
  },
  CM: {
    semJuros: 6, cartoes: CARTOES_PADRAO,
    avisoOperador: "CM: parcela mínima de R$ 50,00. Em emissão NDC o Elo não é aceito. Não emitir no formulário COPA230 se passar de 49% de offline.",
    grupoOnline: ["CM", "G3", "AD", "LA"],
    avisoOffline: "CM só parcela com pelo menos 51% online (offline até 49%, pela tarifa se houver quebra tarifária, pela milhagem se não houver; addon G3, AD, LA). Confira.",
  },
  UX: {
    semJuros: 10, cartoes: CARTOES_PADRAO,
    grupoOnline: ["UX"],
    avisoOffline: "UX só parcela com 100% online UX. Com offline é só à vista. Confira.",
  },
  JJ: {
    semJuros: 4, cartoes: ["AX", "DC", "VI", "MC", "EL", "HC"],
    avisoOperador: "LATAM: parcela mínima de R$ 70,00. Cartão Tam Fidelidade parcela em até 10x sem juros só com 100% online, e a emissão deve ser pedida por OP (observação fixa \"Parcelamento abriu incorretamente\"). Tarifa Basic (QP) não tem condição.",
    grupoOnline: ["JJ", "LA", "PZ"],
    avisoOffline: "LATAM: os voos de ida e volta do Brasil têm que ser online LATAM (LA e PZ contam como online); offline até 49%. Confira.",
  },
  LA: {
    semJuros: 4, cartoes: ["AX", "DC", "VI", "MC", "EL", "HC"],
    avisoOperador: "LATAM: parcela mínima de R$ 70,00. Cartão Tam Fidelidade parcela em até 10x sem juros só com 100% online, e a emissão deve ser pedida por OP (observação fixa \"Parcelamento abriu incorretamente\"). Tarifa Basic (QP) não tem condição.",
    grupoOnline: ["JJ", "LA", "PZ"],
    avisoOffline: "LATAM: os voos de ida e volta do Brasil têm que ser online LATAM (LA e PZ contam como online); offline até 49%. Confira.",
  },
  AR: {
    semJuros: 6, cartoes: ["VI", "AX", "MC", "DC", "EL"],
    grupoOnline: ["AR", "AU"],
    avisoOffline: "AR permite offline até 40% para emitir (sem incentivo). Acima disso, consulte a cia. Confira.",
  },
  AZ: {
    semJuros: 6, cartoes: ["AX", "VI", "MC", "EL"],
    avisoOperador: "ITA: parcela mínima de R$ 100,00. Em emissão NDC o Elo não é aceito e entra o Diners.",
    grupoOnline: ["AZ", "JJ", "LA", "G3", "AD"],
    avisoOffline: "ITA só parcela com 100% online (codeshare conta como offline; addon JJ, LA, G3 ou AD). Confira.",
  },
  TK: {
    semJuros: 5, cartoes: ["AX", "VI", "MC", "EL"],
    avisoOperador: "TK: o GDS Galileo não aceita Elo. Origem fora do Brasil só parcela com os voos TK15, TK16, TK215 ou TK216 na reserva.",
    grupoOnline: ["TK"],
    avisoOffline: "TK só parcela com até 25% de offline (codeshare e offline dentro do Brasil contam como offline). Até 49% emite, mas só à vista. Confira.",
  },
  LX: {
    semJuros: 5, semJurosOrigemExterior: 1, cartoes: ["AX", "DC", "VI", "MC"], cartaoObs: "somente cartões de pessoa física emitidos no Brasil",
    avisoOperador: "LX: parcela mínima de USD 400,00 por passageiro (inclusive em reemissão com diferença de tarifa). No GDS parcela em até 5x; no NDC em até 10x. Origem fora do Brasil só à vista.",
    grupoOnline: ["LX", "LH", "JJ", "LA", "G3", "AD"],
    avisoOffline: "LX só parcela com origem no Brasil e mais de 70% online (LH, LX e codeshare no exterior operado por LH/LX contam como online; trechos domésticos de outras cias no Brasil são aceitos). Confira.",
  },
  LH: {
    semJuros: 5, semJurosOrigemExterior: 1, cartoes: CARTOES_PADRAO, cartaoObs: "somente cartões de pessoa física emitidos no Brasil",
    avisoOperador: "LH: parcela mínima de USD 400,00 por passageiro. No GDS parcela em até 5x (Elo só na LH); no NDC em até 10x e sem Elo. Origem fora do Brasil só à vista.",
    grupoOnline: ["LH", "LX", "JJ", "LA", "G3", "AD"],
    avisoOffline: "LH só parcela com origem no Brasil e mais de 70% online (offline até 30%; LX e codeshare no exterior operado por LH/LX contam como online). Confira.",
  },
  SA: {
    semJuros: 10, semJurosOrigemExterior: 1, cartoes: ["AX", "DC", "VI", "MC", "EL", "HC"],
    avisoOperador: "SA: origem fora do Brasil só à vista. Reemissão só parcela se a viagem ainda não começou e a origem for o Brasil.",
    grupoOnline: ["SA", "AD", "JJ", "LA", "G3"],
    avisoOffline: "SA: confira o offline (rotas saindo do Brasil com SA; addon AD, JJ, LA ou G3).",
  },
  H2: {
    semJuros: 3, cartoes: CARTOES_PADRAO,
    avisoOperador: "SKY: só 2x ou 3x sem juros; parcela mínima de R$ 60,00. Não aceita dupla forma de pagamento nem offline.",
    grupoOnline: ["H2", "G3"],
    avisoOffline: "SKY só emite 100% SKY (addon só G3, na mesma base tarifária). Não aceita codeshare nem offline. Confira.",
  },
  QR: {
    semJuros: 5, cartoes: CARTOES_PADRAO, cartaoObs: "somente cartões emitidos no Brasil",
    avisoOperador: "QR: sem parcela mínima. Emissão NDC é só à vista. Origem fora do Brasil só parcela se houver trecho no Brasil.",
    grupoOnline: ["QR", "JJ", "LA", "G3", "AD"],
    avisoOffline: "QR só parcela com até 30% de offline (calculado pela milhagem; codeshare conta como online; addon G3, AD, JJ/LA). Confira.",
  },
  ET: {
    semJuros: 6, cartoes: CARTOES_PADRAO,
    avisoOperador: "ET: parcela mínima de R$ 100,00 (R$ 200,00 em reemissão).",
    grupoOnline: ["ET", "JJ", "LA", "G3", "AD"],
    avisoOffline: "ET: origem Brasil 100% online (codeshare conta como offline) ou até 70% com offline; no estoque ET o limite é 20% de offline (acima disso, ligar para a cia). Confira.",
  },
  EK: {
    semJuros: 9, cartoes: CARTOES_PADRAO, cartaoObs: "somente cartões de pessoa física emitidos no Brasil",
    avisoOperador: "EK: só existem 3x, 5x e 9x sem juros (sem parcela mínima). No NDC o Elo não é aceito. Offline de 31% a 49% é só à vista.",
    grupoOnline: ["EK", "JJ", "LA", "G3", "AD"],
    avisoOffline: "EK só parcela com até 30% de offline (calculado pela tarifa se houver quebra tarifária, pela milhagem se não; a quebra do addon conta como offline). Confira.",
  },
  OB: {
    semJuros: 6, cartoes: ["VI", "MC"], cartaoObs: "somente cartões de pessoa física emitidos no Brasil; Amex somente à vista",
    avisoOperador: "OB: parcela mínima de R$ 150,00. Dupla forma de pagamento: dois cartões só à vista.",
    grupoOnline: ["OB"],
    avisoOffline: "OB: saindo de GRU/GIG só parcela 100% online e sem addon. Em outras rotas com offline, é preciso pelo menos 50% de offline sobre a tarifa para parcelar. Confira.",
  },
  NH: {
    semJuros: 5, cartoes: ["AX", "DC", "VI", "MC"],
    avisoOperador: "NH: 2x e 3x (NH205) ou 4x e 5x (NH200), sem parcela mínima; em trechos internacionais entre países fora das regras, parcela mínima de USD 50 e só 3x ou 5x. Via EUA ou Europa exige ao menos um voo NH e tarifa through fare.",
  },
  JA: {
    semJuros: 6, cartoes: ["VI", "MC"],
    rotasParceladas: ["GIG-BUE", "FLN-BUE", "GIG-MVD", "GRU-SCL", "IGU-SCL", "GIG-MDZ", "GIG-COR", "REC-BUE", "GIG-ASU", "NAT-BUE", "FLN-SCL", "GIG-SCL", "GIG-BRC"],
    avisoOperador: "JA: 6x sem juros só nas rotas da tabela (GIG/BUE, FLN/BUE, GIG/MVD, GRU/SCL, IGU/SCL, GIG/MDZ, GIG/COR, REC/BUE, GIG/ASU, NAT/BUE, FLN/SCL, GIG/SCL, GIG/BRC, nos dois sentidos); fora delas, só à vista (decisão de 07/12/2026). Não aceita dupla forma de pagamento nem codeshare com AA.",
    grupoOnline: ["JA"],
    avisoOffline: "JA: codeshare com AA não é válido. Confira.",
  },
  JL: {
    semJuros: 1, cartoes: [],
    avisoOperador: "JL: a tabela informa só pagamento à vista. Não aceita dupla forma de pagamento.",
  },
  AD: {
    semJuros: 10, cartoes: ["AX", "DC", "VI", "MC"], cartaoObs: "Amex emitido no exterior somente à vista",
    avisoOperador: "AD: parcela mínima de R$ 120,00. Via NDC/WebService também Elo e Hipercard (no GDS só Amex, Diners, Visa e Mastercard); 11x e 12x só com juros (1,99% a.m.); cartão Tudoazul Fidelidade até 12x sem juros só em rota 100% online, pedido por OP.",
    grupoOnline: ["AD", "ZI", "YU"],
    avisoOffline: "AD: no GDS permite até 30% de offline (calculado pelas milhas; ZI e YU contam como online; conferir acordo no Amadeus TGAD). Em voos long haul, só equipamento Azul. Confira.",
  },
  KE: {
    semJuros: 1, cartoes: ["AX", "DC", "VI", "MC"], cartaoObs: "somente cartões de pessoa física ou corporativos emitidos no Brasil",
    avisoOperador: "KE: a tabela informa só pagamento à vista, sem dupla forma de pagamento. Permite no máximo 50% de offline na emissão. Comissão e parcelamento só com tarifa through fare KE com ao menos 55% online (ou conexão ATL/JFK com codeshare DL).",
    grupoOnline: ["KE"],
    avisoOffline: "KE: permite no máximo 50% de offline (e codeshare não é permitido na reemissão). Confira.",
  },
  DT: {
    semJuros: 4, semJurosOrigemExterior: 1, cartoes: ["VI", "MC"], cartaoObs: "somente cartões emitidos no Brasil",
    avisoOperador: "DT: 2x, 3x e 4x sem juros (OTATO DT02, DT03, DT04) só com origem no Brasil e voos 100% TAAG, sem interline, add-on ou codeshare; fora disso, só à vista. Dupla forma de pagamento permitida (valor faturado acima das taxas de embarque; saldo não pode ser parcelado). Dados API obrigatórios.",
    grupoOnline: ["DT"],
    avisoOffline: "DT: parcelamento só em voos 100% TAAG (sem interline, add-on ou codeshare); offline permitido até 40% com cias interline. Confira.",
  },
  LY: {
    semJuros: 3, cartoes: ["AX", "DC", "VI", "MC"], cartaoObs: "somente cartões emitidos no Brasil",
    avisoOperador: "LY: à vista ou até 3x sem juros, OTATO LY03. Dupla forma de pagamento: o valor faturado deve superar as taxas de embarque e o saldo parcelado não pode ser no cartão Diners. Classe U sem incentivo (cobrar RC padrão). Tour code BRFL78652 só nas origens Argentina, Brasil, Chile, Colômbia, México, Panamá e EUA.",
    grupoOnline: ["LY", "JJ", "LA", "G3"],
    avisoOffline: "LY: parcelamento para voos LY 100% online, com addon G3 e LATAM. Offline só no Brasil com JJ/LA ou nas rotas FRA/MIL/PAR/LON/MAD. Confira.",
  },
  AT: {
    semJuros: 10, exigeBrasil: true, cartoes: ["AX", "DC", "VI", "MC"], cartaoObs: "somente cartões emitidos no Brasil",
    avisoOperador: "AT: de 2x a 10x sem juros com OTATO conforme as parcelas (AT02 a AT10), só quando o Brasil é origem ou destino; fora disso, só à vista. Dupla forma permitida (faturado + cartão parcelado). Antes de emitir, verificar no GDS se a cia offline tem acordo e está com tarifa.",
  },
  SQ: {
    semJuros: 5, cartoes: ["AX", "DC", "VI", "MC"], cartaoObs: "somente cartões de pessoa física emitidos no Brasil",
    avisoOperador: "SQ: OTATO SQ005 (origem Brasil, EUA e fora do Brasil). Em dupla forma de pagamento o valor faturado deve superar as taxas de embarque e o saldo pode ser parcelado em até 10x sem juros (parcela mínima R$ 100,00). Origem fora do Brasil: online mínimo de 50%, Addon só G3 (B/U/E), JJ/LA (G/Q econômica; Q executiva) e O6 (O/L/K/A); quebra de addon conta como offline.",
    grupoOnline: ["SQ", "MI"],
    avisoOffline: "SQ: MI (SilkAir) é do grupo SQ e conta como online; saindo do Brasil só os codeshare LX e LH são online; no mais, offline de até 30% (calculado pelas milhas) e codeshare conta como offline. Confira.",
  },
  TP: {
    semJuros: 10, cartoes: CARTOES_PADRAO,
    cartaoObs: "cartões emitidos no Brasil; pessoa física parcela, corporativo somente à vista",
    grupoOnline: ["TP", "5K", "JJ", "LA", "G3", "AD"],
    avisoOffline: "TAP só parcela com offline até 30% (com quebra tarifária calcule pela tarifa do offline; sem quebra, pela milhagem). Acima disso, ou saída que não seja TP, é à vista.",
  },
};

const CARTAO_NOME = { AX: "Amex", DC: "Diners", VI: "Visa", MC: "Mastercard", EL: "Elo", HC: "Hipercard" };

// Teto sem juros para este itinerario: o de origem fora do Brasil, quando a cia tem um e o itinerario comeca fora.
// Cia com rotasParceladas (JA): fora das rotas da tabela, so a vista (teto 1). Sem trechos conhecidos, nao restringe.
function tetoSemJuros(regra, origemExterior, segs){
  if(!regra) return 0;
  if(regra.rotasParceladas && !rotasTodasParceladas(regra, segs)) return 1;
  if(regra.exigeBrasil && !algumTrechoNoBrasil(segs)) return 1;
  return origemExterior && regra.semJurosOrigemExterior ? regra.semJurosOrigemExterior : regra.semJuros;
}

// Cia com exigeBrasil (AT): so parcela se o Brasil e origem ou destino de algum trecho. Sem trechos conhecidos, nao restringe.
function algumTrechoNoBrasil(segs){
  const aereos = (segs || []).filter(s => s && !s.surface && s.org && s.dst);
  if(!aereos.length) return true;
  return aereos.some(s => AEROPORTOS_BRASIL.has(String(s.org).toUpperCase()) || AEROPORTOS_BRASIL.has(String(s.dst).toUpperCase()));
}

// Todos os trechos aereos estao na lista de rotas (nos dois sentidos)? "BUE" vale EZE e AEP.
function rotasTodasParceladas(regra, segs){
  const aereos = (segs || []).filter(s => s && !s.surface && s.org && s.dst);
  if(!aereos.length) return true;
  const cidade = (c) => (c === "EZE" || c === "AEP") ? "BUE" : c;
  return aereos.every(s => {
    const a = cidade(String(s.org).toUpperCase()), b = cidade(String(s.dst).toUpperCase());
    return regra.rotasParceladas.indexOf(a + "-" + b) >= 0 || regra.rotasParceladas.indexOf(b + "-" + a) >= 0;
  });
}

// O primeiro trecho aereo sai de aeroporto conhecido FORA do Brasil? (mesma ideia da mandataria, 31)
function origemForaDoBrasil(segs){
  const primeiro = (segs || []).find(s => s && !s.surface && s.org);
  if(!primeiro) return false;
  return !AEROPORTOS_BRASIL.has(primeiro.org) && Object.prototype.hasOwnProperty.call(IATA_NAMES, primeiro.org);
}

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
