// [21-core-dados-cabines] Cabine por classe de reserva (RBD) de cada companhia.
// GERADO por ferramentas/gerar-cabines.cjs a partir de brand-fare.xlsx (central-procedimentos). NAO edite a mao:
// rode o gerador (o teste confere o selo abaixo). Cabines: E = Economica, P = Premium Economy, B = Executiva, F = Primeira.
// Fonte: brand-fare.xlsx (sha256 a9666f19fc5a) - planilha de 2026-11-30
const CABINE_POR_CIA_DATA = "2026-11-30";
const CABINE_POR_CIA = {
  "4C": { E:"ABEGHKLMNOQSTVXY", P:"FPRW", B:"CDIJUZ", F:"" },
  "4M": { E:"ABEGHKLMNOQSTVXY", P:"FPRW", B:"CDIJUZ", F:"" },
  AA: { E:"BEGHKLMNOQSTVY", P:"PWX", B:"CDIJRU", F:"AFZ" },
  AC: { E:"BFGHKLMQSTUVWXY", P:"AENO", B:"CDIJPRZ", F:"" },
  AD: { E:"ABEFGHKLMNOPQSTUVWXYZ", P:"", B:"CDIJR", F:"" },
  AF: { E:"BEGHKLMNQRTUVXY", P:"ASW", B:"CDIJOZ", F:"FP" },
  AM: { E:"ABEGHKLMNPQRSTUVXY", P:"W", B:"CDFIJOZ", F:"" },
  AR: { E:"ABEGHKLMNPQRTUVXY", P:"SWZ", B:"CDFIJO", F:"" },
  AV: { E:"ABEHKLMNOPQRSTUVWXYZ", P:"", B:"CDFIJ", F:"" },
  AZ: { E:"BHKLMQSTUVWXY", P:"EGNR", B:"CDIJPZ", F:"" },
  BA: { E:"BGHKLMNOQSVXY", P:"EPTW", B:"CDIJRU", F:"AFZ" },
  CM: { E:"ABEFGHKLMNOQSTUVWXY", P:"", B:"CDIJPRZ", F:"" },
  DL: { E:"BHKLMNOQSVY", P:"ETW", B:"CDIJR", F:"" },
  EK: { E:"BGKLMQRSTUVXY", P:"ENW", B:"CDHIJOP", F:"AFZ" },
  JA: { E:"ABCDEFGHIJKLMNOPQRSTUVWXZ", P:"", B:"", F:"" },
  JJ: { E:"ABEGHKLMNOQSTVXY", P:"FPRW", B:"CDIJUZ", F:"" },
  JL: { E:"BGHKLMNOQSTVYZ", P:"EPRW", B:"CDIJUX", F:"AF" },
  LA: { E:"ABEGHKLMNOQSTVXY", P:"FPRW", B:"CDIJUZ", F:"" },
  LH: { E:"BHKLMQSTUVWXY", P:"EGNR", B:"CDIJPZ", F:"AFO" },
  LP: { E:"ABEGHKLMNOQSTVXY", P:"FPRW", B:"CDIJUZ", F:"" },
  LX: { E:"BHKLMQSTUVWXY", P:"EGNR", B:"CDIJPZ", F:"AFO" },
  OB: { E:"ABEGHIKLMNOPQRSTUVWXY", P:"", B:"CDJZ", F:"" },
  PZ: { E:"ABEGHKLMNOQSTVXY", P:"FPRW", B:"CDIJUZ", F:"" },
  QR: { E:"BEGHKLMNOQSTVWXY", P:"", B:"CDIJPRU", F:"AFZ" },
  TK: { E:"ABEGHLMNOPQSTUVWXY", P:"", B:"CDIJKRZ", F:"" },
  UA: { E:"BEGHKLMNQSTUVWXY", P:"AOR", B:"CDIJPZ", F:"" },
  UX: { E:"ABEGHKLMNPQRSTUVXYZ", P:"F", B:"CDIJOW", F:"" },
  WJ: { E:"ABCDEFGHIJKLMNOPQRSTUVWXZ", P:"", B:"", F:"" },
  XL: { E:"ABEGHKLMNOQSTVXY", P:"FPRW", B:"CDIJUZ", F:"" },
};
// Codigos de cias cuja aba da planilha tem tabela IDENTICA a de outra cia (copia?): sem tabela propria ate confirmar.
const CABINE_POR_CIA_EXCLUIDAS = ["DT","ET","G3","H2","IB","KE","KL","NH","SA","TP"];
const CABINE_POR_CIA_SELO = "6ac31d3bd6ba";
