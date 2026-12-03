// [80-ui-incompleta] UI: cotacao com dados faltando (sem valores, sem itinerario). Faixa vermelha sobre o e-mail e confirmacao ao
// copiar. O motor (50-core-modelo) lista o que falta em quote.meta.incompleta; aqui so se mostra e se pede confirmacao.
// Nada disso entra no e-mail: e so para o operador.

function incompletaDaTela(){
  const q = window._lastQuote;
  return (q && q.meta && Array.isArray(q.meta.incompleta)) ? q.meta.incompleta : [];
}

function renderIncompleta(quote){
  const banner = $("incompletoBanner");
  if(!banner) return;
  const lista = (quote && quote.meta && Array.isArray(quote.meta.incompleta)) ? quote.meta.incompleta : [];
  if(!lista.length){ banner.hidden = true; banner.innerHTML = ""; return; }
  banner.innerHTML = `<b>Cotação INCOMPLETA: não envie assim</b>O e-mail abaixo está com campos em branco. Veja os avisos e complete antes de enviar:` +
    `<ul>${lista.map(x => `<li>${escapeHtml(x)}</li>`).join("")}</ul>`;
  banner.hidden = false;
}

// true = pode copiar. Cotacao completa: sempre. Incompleta: so se o operador confirmar "Copiar mesmo assim".
// Sem <dialog>.showModal (navegador antigo) cai no confirm() do navegador.
async function confirmarCopiaIncompleta(){
  const lista = incompletaDaTela();
  if(!lista.length) return true;
  const dlg = $("incompletoModal");
  if(!dlg || typeof dlg.showModal !== "function"){
    return window.confirm("Cotação incompleta:\n- " + lista.join("\n- ") + "\n\nCopiar mesmo assim?") === true;
  }
  $("incompletoModalLista").innerHTML = lista.map(x => `<li>${escapeHtml(x)}</li>`).join("");
  dlg.returnValue = "";
  return new Promise(resolve => {
    function onClose(){ dlg.removeEventListener("close", onClose); resolve(dlg.returnValue === "copiar"); }
    dlg.addEventListener("close", onClose);
    dlg.showModal();
  });
}

$("btnClear").addEventListener("click", ()=> renderIncompleta(null));
