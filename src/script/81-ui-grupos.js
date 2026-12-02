// [81-ui-grupos] UI: grupos recolhiveis "Valores" e "Mais opcoes do e-mail". O titulo mostra o que esta preenchido, para
// nada ficar escondido em silencio (ex.: markup). O grupo abre sozinho quando a cotacao reaberta (rascunho ou CRC) traz
// conteudo nele ou quando a validacao aponta erro em um campo dele. Nenhum campo mudou de id nem de valor padrao.

// function (nao const): applyDraftPayload (74) chama abrirGruposComConteudo() ja durante o carregamento do rascunho,
// antes deste arquivo executar; declaracoes de funcao sao hoisted, `const` ainda estaria na zona morta.
function valorDe(id){ const el = $(id); return el ? String(el.value || "").trim() : ""; }

function resumoValores(){
  const mk = valorDe("fldMarkup"), rav = valorDe("fldRAV"), rc = valorDe("fldRC"), fx = valorDe("fldFX");
  return [
    "Markup " + (mk ? mk + "%" : "—"),
    "RAV " + (rav ? rav + "%" : "a definir"),
    "RC " + (rc ? "USD " + rc : "—"),
    "Câmbio " + (fx || "—")
  ].join(" · ");
}

// Campos de "Mais opcoes" que o operador mexeu (padroes ficam de fora: "Incluir a RAV" e o resto em branco)
function opcoesPreenchidas(){
  const out = [];
  if(valorDe("fldLOC")) out.push("LOC " + valorDe("fldLOC"));
  if(valorDe("fldMandataria")) out.push("Mandatária " + valorDe("fldMandataria"));
  const pg = [];
  if($("payFaturado").checked) pg.push("Faturado");
  if($("payCartao").checked) pg.push("Cartão " + (valorDe("payParcel") || "1x"));
  if($("payDeposito").checked) pg.push("Transferência");
  if(pg.length) out.push(pg.join(" + "));
  let outros = 0;
  if(valorDe("fldCondicao") !== "Incluir a RAV") outros++;
  if(valorDe("fldAssentosMode")) outros++;
  if(valorDe("fldMultaReembolso")) outros++;
  if(valorDe("fldMultaRemarcacao")) outros++;
  if(valorDe("fldOpenTicket")) outros++;
  if(outros) out.push(outros === 1 ? "1 condição" : outros + " condições");
  return out;
}

function resumoOpcoes(){
  const p = opcoesPreenchidas();
  return p.length ? p.join(" · ") : "pagamento, condições, localizador (nada preenchido)";
}

function atualizarResumos(){
  const a = $("resumoValores"), b = $("resumoOpcoes");
  if(a) a.textContent = resumoValores();
  if(b) b.textContent = resumoOpcoes();
}

// Cambio nao conta: o app o preenche sozinho (BCB) em toda abertura.
function valoresTemConteudo(){ return !!(valorDe("fldMarkup") || valorDe("fldRAV") || valorDe("fldRC")); }
function opcoesTemConteudo(){ return opcoesPreenchidas().length > 0; }

// Depois de reabrir rascunho ou CRC: abre o grupo que tem conteudo (nunca fecha um que o operador abriu).
function abrirGruposComConteudo(){
  atualizarResumos();
  if(valoresTemConteudo()) $("grpValores").open = true;
  if(opcoesTemConteudo()) $("grpOpcoes").open = true;
}

// Depois da validacao: abre o grupo que tem campo marcado com erro/aviso.
function abrirGruposComErro(){
  for(const id of ["grpValores", "grpOpcoes"]){
    const g = $(id);
    if(g && g.querySelector(".is-invalid, .is-warning")) g.open = true;
  }
}

document.querySelector("main").addEventListener("input", atualizarResumos);
document.querySelector("main").addEventListener("change", atualizarResumos);

$("btnClear").addEventListener("click", ()=>{
  $("grpValores").open = false;
  $("grpOpcoes").open = false;
  atualizarResumos();
});

abrirGruposComConteudo();     // a tela abre com o rascunho ja restaurado (78)
