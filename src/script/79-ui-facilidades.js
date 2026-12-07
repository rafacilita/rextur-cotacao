// [79-ui-facilidades] UI: cia mandataria (campo editavel), aviso obrigatorio "o que a cia oferece" ao gerar a cotacao
// e botao "Oportunidades da cia" para rever o aviso depois
// A regra da mandataria e os dados vem do nucleo (31-core-mandataria, 22-core-dados-facilidades).
// O aviso e SO para o operador: nunca entra no e-mail da agencia.

// Aviso ja reconhecido ("Ciente") para este itinerario + mandataria: nao repete a cada clique em Gerar,
// mas volta se o itinerario ou a mandataria mudarem.
let facilidadesCiente = null;

function trechosAereosDaTela(){
  const t = $("itin").value;
  return parseItinerary(t, detectGDSFromItin(t), inferYearFromText(t)).filter(s => s && !s.surface);
}
function textoDoGdsNaTela(){
  return ["itin","maskAll","maskADT","maskCHD","maskINF"].map(id => $(id) ? $(id).value : "").join("\n");
}
function mandatariaDaTela(){
  return mandatariaEfetiva(trechosAereosDaTela(), textoDoGdsNaTela(), $("fldMandataria").value);
}

function dataBR(iso){
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
}

function criterioMandataria(m){
  if(m.criterio === "GDS") return "O GDS informa esta cia como validadora.";
  if(m.criterio === "INTERNACIONAL") return "Primeira cia em trecho internacional (o GDS não informa a validadora).";
  if(m.criterio === "PRIMEIRA") return "Itinerário sem trecho internacional: primeira cia do itinerário.";
  if(m.criterio === "MANUAL") return "Definida manualmente" + (m.automatica ? " (a automática seria " + m.automatica + ")." : ".");
  return "";
}

// HTML do aviso (o mesmo no popup e no painel fixo)
function facilidadesHtml(m){
  const fac = facilidadesDaCia(m.cia);
  const nome = fac.nome || m.cia;     // nome de exibicao vem pronto nos dados (siglas como KLM, ANA)
  let h = `<div class="facTitulo"><b>${escapeHtml(nome)}</b><span class="facCod">${escapeHtml(m.cia)}</span></div>`;
  h += `<div class="facMeta">${escapeHtml(criterioMandataria(m))}</div>`;
  if(m.divergente) h += `<div class="facAviso">O GDS informa ${escapeHtml(m.declarada)}, mas a primeira cia em trecho internacional é ${escapeHtml(m.porRegra)}. Confira qual emite.</div>`;
  if(m.desconhecidos && m.desconhecidos.length) h += `<div class="facAviso">Aeroporto(s) fora da tabela do app (${escapeHtml(m.desconhecidos.join(", "))}): confira se a cia está certa.</div>`;
  if(fac.estado === "OK"){
    h += `<ul class="facLista">` + fac.itens.map(i =>
      `<li><b>${escapeHtml(i.rotulo)}</b><span>${i.texto ? escapeHtml(i.texto) : "procedimento não informado na planilha"}</span></li>`).join("") + `</ul>`;
  } else if(fac.estado === "NENHUMA"){
    h += `<div class="facVazio">Segundo a planilha, esta cia não tem facilidades de venda.</div>`;
  } else if(fac.estado === "SEM_DADOS"){
    h += `<div class="facVazio">Sem facilidades cadastradas para esta cia na planilha.</div>`;
  } else {
    h += `<div class="facVazio">Esta cia não consta na planilha de facilidades.</div>`;
  }
  h += `<div class="facFonte">Segundo a planilha de facilidades de ${escapeHtml(dataBR(FACILIDADES_POR_CIA_DATA))}.</div>`;
  return h;
}

function atualizarHintMandataria(m){
  const hint = $("hintMandataria"), campo = $("fldMandataria");
  if(!hint || !campo) return;
  const auto = m && m.automatica;
  campo.placeholder = auto || "Automática";
  if(m && m.criterio === "MANUAL") hint.textContent = "Corrigida manualmente" + (auto ? " (a automática seria " + auto + ")." : ".");
  else if(m && m.cia) hint.textContent = "Automática: " + m.cia + " (" + criterioMandataria(m).replace(/\.$/, "").replace(/^O GDS informa esta cia como validadora/, "GDS informa a validadora").replace(/^Primeira/, "primeira").replace(/^Itinerário/, "itinerário") + ").";
  else hint.textContent = "Preencha só para corrigir a automática (código da cia, ex.: AA).";
}

// Botao "Oportunidades da cia (AF) · 5": reabre o aviso quando o operador quiser rever.
function rotuloBotaoFacilidades(m){
  const fac = facilidadesDaCia(m.cia);
  const resumo = fac.estado === "OK" ? String(fac.itens.length) : (fac.estado === "NENHUMA" ? "nenhuma" : "sem dados");
  return "Oportunidades da cia (" + m.cia + ") · " + resumo;
}
function atualizarBotaoFacilidades(m){
  const btn = $("btnFacilidades");
  if(!btn || btn.hidden) return;      // so depois de gerar (renderFacilidades o mostra)
  if(m && m.cia) btn.textContent = rotuloBotaoFacilidades(m);
  else btn.hidden = true;
}

// Atualiza o botao e o campo; devolve a mandataria da tela.
function renderFacilidades(){
  const m = mandatariaDaTela();
  atualizarHintMandataria(m);
  const btn = $("btnFacilidades");
  if(m.cia){ btn.hidden = false; btn.textContent = rotuloBotaoFacilidades(m); }
  else btn.hidden = true;
  return m;
}

// obrigatorio = aviso do Gerar (so fecha no "Ciente"); senao e a revisao pelo botao (pode fechar com ESC).
function abrirDialogoFacilidades(m, obrigatorio){
  const dlg = $("facilidadesModal");
  $("facilidadesModalBody").innerHTML = facilidadesHtml(m);
  $("facilidadesModalTitulo").textContent = obrigatorio ? "Antes de enviar: o que a cia oferece" : "O que a cia oferece";
  $("facilidadesCiente").textContent = obrigatorio ? "Ciente" : "Fechar";
  dlg.dataset.obrigatorio = obrigatorio ? "1" : "";
  if(typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
  return dlg;
}

// Chamado por Gerar prévia depois de montar o e-mail. Obrigatorio: so segue quando o operador clica "Ciente".
// Sem <dialog>.showModal (navegador antigo, jsdom nos testes) so atualiza o botao.
async function avisoFacilidades(){
  const m = renderFacilidades();
  if(!m.cia) return;
  const key = $("itin").value + "|" + m.cia;
  if(facilidadesCiente === key) return;
  const dlg = $("facilidadesModal");
  if(!dlg || typeof dlg.showModal !== "function"){ facilidadesCiente = key; return; }
  await new Promise(resolve => {
    function onClose(){ dlg.removeEventListener("close", onClose); resolve(); }
    dlg.addEventListener("close", onClose);
    abrirDialogoFacilidades(m, true);
  });
  facilidadesCiente = key;
}

$("btnFacilidades").addEventListener("click", ()=>{
  const m = mandatariaDaTela();
  if(m.cia) abrirDialogoFacilidades(m, false);
});

// ESC nao fecha o aviso obrigatorio (so o "Ciente"); na revisao pelo botao, fecha normalmente.
$("facilidadesModal").addEventListener("cancel", (e)=>{ if($("facilidadesModal").dataset.obrigatorio === "1") e.preventDefault(); });

// ─── Parcelamento sem juros preenchido pela cia (regras em 32-core-parcelamento) ───────────────────────────────
// Regra da cia mandataria da tela (null = cia sem regra cadastrada ou sem itinerario).
function segsParcelamentoDaTela(){
  try{ return trechosAereosDaTela(); }catch(e){ return []; }
}

function origemExteriorDaTela(){
  try{ return origemForaDoBrasil(trechosAereosDaTela()); }catch(e){ return false; }
}

function regraParcelamentoDaTela(){
  try{
    const m = mandatariaDaTela();
    if(!m || !m.cia) return null;
    return regraComVia(parcelamentoDaCia(m.cia), $("fldVia").value);
  }catch(e){ return null; }
}

// "Tarifado via": so aparece quando a cia da cotacao esta nas listas HR/GP; as opcoes sao so as plataformas dessa cia.
function atualizarViaDaTela(){
  const wrap = $("fldViaWrap"), sel = $("fldVia"), hint = $("hintVia");
  if(!wrap) return;
  let vias = [], detectada = "";
  try{
    const m = mandatariaDaTela();
    vias = m && m.cia ? viasDaCia(m.cia) : [];
    detectada = m && m.via ? m.via : "";
  }catch(e){ vias = []; }
  const unica = vias.length === 1 ? vias[0] : "";   // cia que so emite por uma plataforma
  const exclusiva = vias.length > 0;                // cia sem emissao direta
  if(detectada && vias.indexOf(detectada) < 0) vias.push(detectada);
  if(sel.value && vias.indexOf(sel.value) < 0){ sel.value = ""; sel.dataset.manual = ""; }
  // Marca sozinho (salvo escolha manual do operador): o GDS declara a validadora HR/GP, ou a cia so tem uma plataforma.
  sel.dataset.auto = "";
  if(sel.dataset.manual !== "1"){
    if(detectada){ sel.value = detectada; sel.dataset.auto = "GDS"; }
    else if(unica){ sel.value = unica; sel.dataset.auto = "UNICA"; }
  }
  wrap.style.display = vias.length ? "" : "none";
  for(const o of sel.options) o.hidden = o.value !== "" && vias.indexOf(o.value) < 0;
  sel.options[0].hidden = !!unica;
  sel.options[0].textContent = exclusiva ? "Escolha a fornecedora…" : "Direto (emissão da cia)";
  if(sel.value === "HR"){
    hint.innerHTML = 'Confira se a emissão é possível para esta cia no mercado Brasil: <a href="https://www.hahnair.com/pt" target="_blank" rel="noopener">hahnair.com/pt</a> (Quick Check).';
    hint.hidden = false;
  }else{
    hint.textContent = "";
    hint.hidden = true;
  }
}

// Cartao marcado + cia com regra + operador ainda nao escolheu o numero de parcelas: preenche o teto sem juros da cia.
// "Escolheu" = qualquer evento change no seletor (a gravacao pelo codigo nao dispara change) ou valor vindo de rascunho/CRC.
// Texto so para o operador embaixo do seletor (ex.: "em NDC so no POS interno da RA"). Nunca vai para o e-mail.
function atualizarHintParcelamento(){
  const hint = $("hintParcel");
  if(!hint) return;
  const regra = $("payCartao").checked ? regraParcelamentoDaTela() : null;
  hint.textContent = regra && regra.avisoOperador ? regra.avisoOperador : "";
  hint.hidden = !hint.textContent;
}

function aplicarParcelamentoDaCia(){
  atualizarViaDaTela();
  atualizarHintParcelamento();
  const sel = $("payParcel");
  if(!sel || !$("payCartao").checked || sel.dataset.manual === "1") return;
  const regra = regraParcelamentoDaTela();
  if(!regra) return;
  const v = tetoSemJuros(regra, origemExteriorDaTela(), segsParcelamentoDaTela()) + "x";
  if(sel.value !== v && [...sel.options].some(o => o.value === v)) sel.value = v;
}

$("payParcel").addEventListener("change", ()=>{ $("payParcel").dataset.manual = "1"; });
$("payCartao").addEventListener("change", aplicarParcelamentoDaCia);
$("fldVia").addEventListener("change", ()=>{ $("fldVia").dataset.manual = "1"; $("payParcel").dataset.manual = ""; aplicarParcelamentoDaCia(); });

// Campo da mandataria: so letras/numeros, maiusculo.
$("fldMandataria").addEventListener("input", (e)=>{
  e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
});

// Mantem o campo/dica em dia enquanto o operador cola o itinerario (debounce: o parser nao precisa rodar a cada tecla).
let hintMandatariaTimer = null;
document.querySelector("main").addEventListener("input", (event)=>{
  if(!event.target.matches("#itin,#maskAll,#maskADT,#maskCHD,#maskINF,#fldMandataria")) return;
  clearTimeout(hintMandatariaTimer);
  hintMandatariaTimer = setTimeout(()=>{ try{ const m = mandatariaDaTela(); atualizarHintMandataria(m); atualizarBotaoFacilidades(m); aplicarParcelamentoDaCia(); }catch(e){ /* so a dica */ } }, 300);
});

$("btnClear").addEventListener("click", ()=>{
  facilidadesCiente = null;
  $("fldVia").value = "";
  $("fldVia").dataset.manual = "";
  $("fldMandataria").value = "";
  $("btnFacilidades").hidden = true;
  atualizarHintMandataria(null);
});

try{ atualizarHintMandataria(mandatariaDaTela()); }catch(e){ /* tela em branco */ }
