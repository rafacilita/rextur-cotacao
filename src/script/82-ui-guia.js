// [82-ui-guia] UI: guia por etapas. Etapa 1 = colar o GDS (CRC, passageiros, itinerario, mascaras); etapa 2 = valores e e-mail
// (RC, cambio, markup, RAV, pagamento, condicoes) e Gerar previa. So esconde/mostra blocos por CSS: nenhum campo, id ou valor muda.
// "Tela unica" (guardado no navegador) volta ao formulario inteiro. O bloco Conferir e a barra de acao aparecem em todas as etapas.

const GUIA_CHAVE = "cotacao_guia_v1";

function guiaAtivo(){ return document.body.classList.contains("guiado"); }

function irParaEtapa(n){
  const etapa = n === 2 ? 2 : 1;
  document.body.setAttribute("data-etapa", String(etapa));
  document.querySelectorAll(".guiaPasso").forEach(b => {
    if(Number(b.dataset.passo) === etapa) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
  });
  const guiado = guiaAtivo();
  $("btnProximo").hidden = !(guiado && etapa === 1);
  $("btnVoltar").hidden = !(guiado && etapa === 2);
  $("btnBuild").hidden = guiado && etapa === 1;
  $("btnCopy").hidden = guiado && etapa === 1;
  if(guiado && etapa === 2){
    $("grpValores").open = true;
    $("grpOpcoes").open = true;
  }
  if(guiado && typeof window.scrollTo === "function"){ try{ window.scrollTo({ top: 0 }); }catch(e){ /* sem rolagem */ } }
}

function definirGuia(ativo){
  document.body.classList.toggle("guiado", !!ativo);
  $("guiaTelaUnica").checked = !ativo;
  try{ localStorage.setItem(GUIA_CHAVE, ativo ? "1" : "0"); }catch(e){ /* sem armazenamento */ }
  irParaEtapa(ativo ? Number(document.body.getAttribute("data-etapa")) || 1 : 1);
}

$("btnProximo").addEventListener("click", ()=>{
  if(!$("itin").value.trim()){
    setStatus("Cole o itinerário do GDS antes de seguir.", true);
    $("itin").focus();
    return;
  }
  irParaEtapa(2);
});
$("btnVoltar").addEventListener("click", ()=> irParaEtapa(1));
document.querySelectorAll(".guiaPasso").forEach(b => b.addEventListener("click", ()=> irParaEtapa(Number(b.dataset.passo))));
$("guiaTelaUnica").addEventListener("change", ()=> definirGuia(!$("guiaTelaUnica").checked));

// Gerar previa com erro: leva para a etapa do primeiro campo com erro (este listener roda depois do de 78, que ja marcou os campos).
$("btnBuild").addEventListener("click", ()=>{
  if(!guiaAtivo()) return;
  const bad = document.querySelector(".is-invalid");
  const bloco = bad ? bad.closest("[data-etapa]") : null;
  if(bloco) irParaEtapa(Number(bloco.dataset.etapa));
});

$("btnClear").addEventListener("click", ()=>{ if(guiaAtivo()) irParaEtapa(1); });

(function iniciarGuia(){
  let guardado = null;
  try{ guardado = localStorage.getItem(GUIA_CHAVE); }catch(e){ /* sem armazenamento */ }
  definirGuia(guardado !== "0");
})();
