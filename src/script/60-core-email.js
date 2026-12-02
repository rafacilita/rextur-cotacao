// [60-core-email] NUCLEO: montagem do e-mail/HTML de saida (puro, sem DOM)
// Sem DOM/window/localStorage: roda em qualquer motor JS (ver tests/core-sem-dom.test.cjs).

// Largura FIXA do e-mail (px). Com width="100%" o Outlook (motor do Word) ignora a largura da div e
// trata a tabela como "Autoajuste a janela": ela estica, fica espacosa e atrapalha escrever texto antes/depois.
// Vale para TUDO que vai no e-mail (tabelas, barras, notas e o rodape do CRC). Para mudar, mude so aqui.
const EMAIL_W = 680;

// ═══════════════════════════════════════════════════════════════════════════════
// buildEmail — agora recebe QuoteModel
// Compat layer no topo mapeia quote → variáveis internas.
// TODO: corpo abaixo permanece inalterado.
// ═══════════════════════════════════════════════════════════════════════════════

function buildEmail(quote) {
  // ── Compat layer: QuoteModel → variáveis internas ───────────────────────────
  const cabine          = quote.commercial.cabine;
  const condicao        = quote.commercial.condicao;
  const rcUSD           = quote.commercial.rcUSD;
  const fxRate          = quote.iataRate ? quote.iataRate.rate : null;
  const fxCur           = quote.iataRate ? quote.iataRate.from : 'USD';
  const assentosText    = quote.commercial.assentosText;
  const multaReembolso  = (quote.commercial.penalties && quote.commercial.penalties.refund)  ? quote.commercial.penalties.refund  : '';
  const multaRemarcacao = (quote.commercial.penalties && quote.commercial.penalties.reissue) ? quote.commercial.penalties.reissue : '';
  const openTicket      = quote.commercial.openTicket;
  const loc             = quote.commercial.loc;
  const pax             = quote.passengers.counts;
  const paxNames        = quote.passengers.names;
  const itinSegs        = quote.itinerary;
  const prices          = quote.pricing;
  // (a largura fixa do e-mail, EMAIL_W, esta no topo deste arquivo)
  // ─────────────────────────────────────────────────────────────────────────────

  // Cabines divergem entre trechos (pos-confirmacao do popup, com fallback na
  // RBD crua): mostra a coluna "Classe" por trecho so quando ha divergencia;
  // caso contrario a coluna e redundante com o campo unico "Cabine" em
  // CONDICOES. Quando divergem, o campo unico de CONDICOES vira enganoso (so
  // aceita um valor) e e omitido em favor da coluna por trecho.
  const cabineMista = effectiveCabinMista(itinSegs);

  // Paleta do documento, igual a do app (ver :root em <style>), para a cotação
  // na tela e o e-mail enviado lerem como o mesmo produto.
  //
  // BRAND é o roxo do e-mail (decisão do usuário em 02/12/2026; antes era o azul-marinho
  // #002554 do logo): pinta o cabeçalho e as barras de seção. As quatro cores do laço
  // aparecem no filete sob o cabeçalho (o #8c4593 dele fica visível porque é mais claro
  // que o BRAND). Alerta e atenção seguem em vermelho e âmbar de propósito: são sinais
  // de estado e não podem virar cor de marca, senão a agência perde a leitura de risco.
  // O e-mail da Reemissão usa outro roxo (#3b2a6e), de propósito, para diferenciar os dois.
  const BRAND   = "#5b2d8e";
  const BRAND_LABEL = "#e3d5f5";   // "RexturAdvance" sobre o roxo
  const SWIRL   = ["#ed458f", "#8c4593", "#04a8db", "#f2a75e"];
  const LINE    = "#d7dee7";
  const SECTION = "#f3f5f8";
  const INK     = "#1a2433";
  const MUTED   = "#5a6a7d";
  const ACCENT  = BRAND;
  const ALERT_BG  = "#fdf4f2";
  const ALERT_INK = "#a8321f";
  const WARN_INK  = "#8a5a06";
  // Filete da marca em celulas solidas: gradiente CSS nao sobrevive ao Outlook.
  const brandRule = `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse; width:100%; margin:0; mso-table-lspace:0pt; mso-table-rspace:0pt;"><tr>`
    + SWIRL.map(c => `<td width="25%" style="width:25%; height:3px; line-height:3px; font-size:0; background-color:${c};">&nbsp;</td>`).join("")
    + `</tr></table>`;
  const cell = `border:1px solid ${LINE}; padding:8px 10px;`;
  // Tudo que fica fora de uma tabela (barras de secao, notas, total) tambem e uma tabela de largura FIXA:
  // o Outlook ignora a largura de <div> e esticaria esses blocos ate a borda da janela.
  const fixedTable = (rows) =>
    `<table role="presentation" width="${EMAIL_W}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse; width:${EMAIL_W}px; max-width:${EMAIL_W}px; mso-table-lspace:0pt; mso-table-rspace:0pt;">${rows}</table>`;
  // Espaco vertical em linha de tabela (margin-top em tabela nao e confiavel no Outlook).
  const spacerRow = (px) => `<tr><td style="height:${px}px; line-height:${px}px; font-size:1px; padding:0; border:0;">&nbsp;</td></tr>`;
  const sectionBar = (text) => fixedTable(spacerRow(16)
    + `<tr><td style="padding:8px 16px; background:${SECTION}; border:1px solid ${LINE}; border-left:3px solid ${ACCENT}; font-weight:700; font-size:12px; letter-spacing:.03em; color:${INK}; text-transform:uppercase;">${text}</td></tr>`);
  const noteBlock = (innerHtml, { top = 8, size = 12 } = {}) => fixedTable(spacerRow(top)
    + `<tr><td style="padding:0; border:0; font-size:${size}px; color:${MUTED};">${innerHtml}</td></tr>`);

  // bagSegs vem indexado por trecho AEREO precificado, mas itinSegs inclui
  // linhas de superficie (ARNK). Sem essa projecao a coluna BAG desalinha.
  const airSegs = itinSegs.filter(s => s && !s.surface);
  const airIndexOf = [];
  { let n = 0; itinSegs.forEach((s, i) => { airIndexOf[i] = (s && s.surface) ? -1 : n++; }); }

  const route = buildRouteString(itinSegs);
  const carrier = airSegs[0] ? airSegs[0].airline : "—";

  const segCount = airSegs.length;
  const typesPresent = [];
  if(pax.adt>0) typesPresent.push("ADT");
  if(pax.chd>0) typesPresent.push("CHD");
  if(pax.inf>0) typesPresent.push("INF");

  const bagByType = {};
  for(const t of typesPresent){
    const pr = prices ? prices[t] : null;
    let arr = (pr && Array.isArray(pr.bagSegs)) ? pr.bagSegs.slice() : [];
    if((!arr || !arr.length) && pr && pr.bag){ arr = Array(segCount).fill(pr.bag); }
    if(!arr) arr = [];
    if(arr.length && arr.length < segCount){ const last = arr[arr.length-1]; while(arr.length < segCount) arr.push(last); }
    if(arr.length > segCount) arr = arr.slice(0, segCount);
    bagByType[t] = arr;
  }

  const bagSameAcrossTypes = (() => {
    if(!typesPresent.length) return true;
    for(let i=0;i<segCount;i++){
      let v=null;
      for(const t of typesPresent){
        const b = (bagByType[t] && bagByType[t][i]) ? bagByType[t][i] : null;
        if(b==null) continue;
        if(v==null) v=b;
        else if(b!==v) return false;
      }
    }
    return true;
  })();

  const itinHeadExtra = (!typesPresent.length) ? "" : (
    bagSameAcrossTypes
      ? `<th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Bagagem</th>`
      : typesPresent.map(t => `<th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Bagagem ${t}</th>`).join("")
  );

  const itinColspan = (cabineMista ? 5 : 4) + (!typesPresent.length ? 0 : (bagSameAcrossTypes ? 1 : typesPresent.length));

  const itinRows = itinSegs.map((s, idx) => {
    // Trecho terrestre (ARNK): o cliente troca de aeroporto por terra, sem voo.
    if (s.surface) {
      return `
      <tr>
        <td colspan="${itinColspan}" style="${cell} font-size:12px; color:${MUTED}; font-style:italic; text-align:center; background:${SECTION};">
          Trecho terrestre, sem voo associado
        </td>
      </tr>`;
    }

    const vooLabel = `${escapeHtml(s.airline)} ${escapeHtml(s.flight)}`.trim();
    const op = (s.opCarrier && s.opFlight)
      ? `${escapeHtml(s.opCarrier)}${escapeHtml(s.opFlight)}`
      : (s.opName ? escapeHtml(s.opName) : '');
    const subLines = [];
    if (op) subLines.push(`Operado por ${op}`);
    if (s.equipment) {
      // Nome legivel quando conhecido. Codigo desconhecido aparece cru, mas
      // rotulado, para a agencia saber que e codigo e nao nome de aviao.
      const nomeEquip = equipmentName(s.equipment);
      subLines.push(nomeEquip ? escapeHtml(nomeEquip) : `Equip. ${escapeHtml(s.equipment)}`);
    }
    let vooCell = `<div style="font-weight:600;">${vooLabel}</div>`;
    vooCell += subLines.map(t => `<div style="font-size:11px; color:${MUTED}; margin-top:2px;">${t}</div>`).join("");

    // Manual Amadeus p.12: "1525+1" é horário estimado de chegada no dia seguinte.
    const chegadaDisplay = `${escapeHtml(s.arrDateFmt)} ${escapeHtml(s.arrTimeFmt)}`
      + (s.arrDayOffset ? `<span style="color:${WARN_INK}; font-weight:600;"> (+${s.arrDayOffset} dia)</span>` : '');

    // Ordinal do trecho aereo: e por ele que bagSegs deve ser consultado, nunca por idx.
    const bagIdx = airIndexOf[idx];
    const renderBagTd = (v) => {
      const txt = v || "—";
      const noBag = normalizeBagAllowance(txt) === "Sem Bag";
      const extra = noBag ? `font-weight:700; color:${ALERT_INK}; background:${ALERT_BG};` : "";
      return `<td style="${cell} ${extra}">${escapeHtml(txt)}</td>`;
    };
    let bagCells = "";
    if (typesPresent.length) {
      if (bagSameAcrossTypes) {
        let b = null;
        for (const t of typesPresent) {
          const v = (bagByType[t] && bagByType[t][bagIdx]) ? bagByType[t][bagIdx] : null;
          if(v != null){ b = v; break; }
        }
        bagCells = renderBagTd(b);
      } else {
        bagCells = typesPresent.map(t => {
          const v = (bagByType[t] && bagByType[t][bagIdx]) ? bagByType[t][bagIdx] : null;
          return renderBagTd(v);
        }).join("");
      }
    }

    const orgName = iataToName(s.org);
    const dstName = iataToName(s.dst);
    const orgDisplay = orgName ? escapeHtml(orgName) : escapeHtml(s.org||'—');
    const dstDisplay = dstName ? escapeHtml(dstName) : escapeHtml(s.dst||'—');
    const codesSub = (orgName || dstName)
      ? `<div style="font-size:11px; color:${MUTED}; margin-top:1px;">${escapeHtml(s.org||'')} → ${escapeHtml(s.dst||'')}</div>`
      : '';
    const trechoCell = `<div style="font-weight:600;">${orgDisplay} → ${dstDisplay}</div>${codesSub}`;

    return `
    <tr>
      <td style="${cell}">${vooCell}</td>
      ${cabineMista ? `<td style="${cell}">${escapeHtml(s.cabinConfirmed || s.rbd || "—")}</td>` : ""}
      <td style="${cell}">${trechoCell}</td>
      <td style="${cell}">${escapeHtml(s.depDateFmt)} ${escapeHtml(s.depTimeFmt)}</td>
      <td style="${cell}">${chegadaDisplay}</td>
      ${bagCells}
    </tr>
  `;
  }).join("");

  const pay = (quote.commercial && quote.commercial.payment) || { methods: [], link: "" };

  // Totais vem prontos de applyTotalsByPax. Recalcular aqui era a origem da
  // divergencia de centavos entre o e-mail e o KPI: o motor arredonda o RC por
  // passageiro antes de multiplicar, que e a ordem correta para cobranca.
  const modelTotals = quote.totals || {};
  const byType = modelTotals.byType || {};
  const rows = [{t:"ADT", q:pax.adt},{t:"CHD", q:pax.chd},{t:"INF", q:pax.inf}]
    .filter(o => o.q > 0)
    .map(o => Object.assign({ type:o.t, qty:o.q }, byType[o.t] || {}));
  const groupTotal = (modelTotals.group && modelTotals.group.grandTotal != null)
    ? modelTotals.group.grandTotal
    : null;

  // Algum tipo com passageiros sem valores: o total do grupo seria parcial, entao a linha nao e emitida
  // (o operador e avisado em applyValidations).
  const totalParcial = rows.some(r => r.grandTotal == null);

  // Descrição legível da composição do grupo, para quem lê o e-mail sem
  // precisar conhecer os códigos ADT/CHD/INF do GDS.
  const pluralize = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;
  const noteParts = [];
  if (pax.adt) noteParts.push(pluralize(pax.adt, "adulto", "adultos"));
  if (pax.chd) noteParts.push(pluralize(pax.chd, "criança", "crianças"));
  if (pax.inf) noteParts.push(pluralize(pax.inf, "bebê", "bebês"));

  const optItems = [];
  const fareFamilies = [];
  for(const t of typesPresent){
    const pr = prices ? prices[t] : null;
    const arr = pr && Array.isArray(pr.fareFamilies) && pr.fareFamilies.length ? pr.fareFamilies : (pr && pr.fareFamily ? [pr.fareFamily] : []);
    arr.forEach(f => {
      const label = `${t}: ${f}`;
      if(f && !fareFamilies.includes(label)) fareFamilies.push(label);
    });
  }
  // Familia por trecho: so quando o GDS informa quais trechos cada familia cobre E ha mais de uma
  // familia no mesmo bilhete (ex.: CLASICA nos 2 primeiros voos, PREMIER no 3o). Sem isso, mantem
  // a lista de nomes de sempre. Mostrado na mesma linha discreta de Condicoes, sem destaque.
  const fareFamilyLine = (() => {
    const segLabel = (n) => {
      const sg = airSegs[n - 1];
      return sg && sg.airline && sg.org && sg.dst ? `${sg.airline} ${sg.flight} ${sg.org}-${sg.dst}` : `trecho ${n}`;
    };
    const porTipo = [];
    let algumPorTrecho = false;
    for(const t of typesPresent){
      const pr = prices ? prices[t] : null;
      const fsegs = pr && Array.isArray(pr.fareFamilySegs) ? pr.fareFamilySegs : [];
      if(fsegs.length >= 2){
        algumPorTrecho = true;
        porTipo.push([t, fsegs.map(f => `${f.name}: ${f.segs.map(segLabel).join(", ")}`).join("; ")]);
      } else {
        // este tipo nao traz familia por trecho: continua so com o(s) nome(s)
        const arr = pr && Array.isArray(pr.fareFamilies) && pr.fareFamilies.length ? pr.fareFamilies : (pr && pr.fareFamily ? [pr.fareFamily] : []);
        if(arr.length) porTipo.push([t, arr.join(", ")]);
      }
    }
    if(!algumPorTrecho) return "";
    // todos os tipos iguais -> uma vez so, sem prefixo; senão, prefixa o tipo
    const iguais = porTipo.length === typesPresent.length && porTipo.every(p => p[1] === porTipo[0][1]);
    return iguais ? porTipo[0][1] : porTipo.map(([t, txt]) => `${t} — ${txt}`).join(" | ");
  })();
  // Informacao para a consolidacao, nao para a agencia: fica numa nota pequena e cinza sob o
  // itinerario (e nao como linha de destaque em Condicoes).
  const fareFamilyText = fareFamilyLine || fareFamilies.join(" | ");
  if(cabine && !cabineMista) optItems.push(["Cabine", escapeHtml(cabine)]);
  if(pay.methods.length) optItems.push(["Forma de pagamento", escapeHtml(pay.methods.join(", ")) + (pay.link ? ` — link: ${escapeHtml(pay.link)}` : "")]);
  if(condicao) optItems.push(["Condição", escapeHtml(condicao)]);
  if(assentosText) optItems.push(["Assentos", escapeHtml(assentosText)]);
  if(multaReembolso) optItems.push(["Multa de reembolso", escapeHtml(multaReembolso)]);
  if(multaRemarcacao) optItems.push(["Multa de remarcação", escapeHtml(multaRemarcacao)]);
  if(openTicket) optItems.push(["Permite bilhete em aberto", escapeHtml(openTicket)]);

  const subject = `Cotação INTER – ${route} – ${carrier}${loc ? " – LOC "+loc : ""}`;

  const includeRC = (parseAmountAny(rcUSD)!=null && parseAmountAny(rcUSD)>0 && fxRate!=null && fxRate>0);
  // RAV = comissao da agencia: coluna propria, somada ao total. So aparece com percentual definido
  // (vazio = "A definir": o e-mail sai como sempre saiu). O markup NAO aparece em lugar nenhum: ja esta na tarifa.
  const includeRAV = rows.some(r => r.ravPerPax != null && r.ravPerPax > 0);
  const valuesColspan = 5 + (includeRC ? 1 : 0) + (includeRAV ? 1 : 0);

  const valuesHead = `
      <tr>
        <th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Tipo</th>
        <th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Tarifa (moeda)</th>
        <th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Tarifa (BRL)</th>
        <th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Taxas (BRL)</th>
        ${includeRC ? `<th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">RC (BRL)</th>` : ``}${includeRAV ? `<th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">RAV (BRL)</th>` : ``}
        <th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Total (BRL)</th>
      </tr>`;

  const PAX_LABEL = { ADT: "Adulto", CHD: "Criança", INF: "Bebê" };

  const valuesRows = rows.map(r => {
    // Linha e total do grupo usam a MESMA base: o total do GDS (fonte de verdade) + markup + RC + RAV,
    // que e totalPerPax. Assim linha x quantidade soma exatamente o total do grupo, mesmo quando as
    // taxas lidas nao fecham com o GDS por centavos. So sem total do GDS cai na soma tarifa + taxas.
    const finalTotal = r.totalPerPax != null
      ? r.totalPerPax
      : (r.equivPerPax != null && r.taxesPerPax != null ? +(r.equivPerPax + r.taxesPerPax + (includeRC ? (r.rcPerPax || 0) : 0) + (includeRAV ? (r.ravPerPax || 0) : 0)).toFixed(2) : null);
    return `
    <tr>
      <td style="${cell} font-weight:600;">${PAX_LABEL[r.type] || r.type} × ${r.qty}</td>
      <td style="${cell}">${(r.fareCurrency && r.farePerPax!=null) ? escapeHtml(moneyCurrency(r.farePerPax, r.fareCurrency)) : "—"}</td>
      <td style="${cell}">${r.equivPerPax!=null ? moneyBRL(r.equivPerPax) : "—"}</td>
      <td style="${cell}">${r.taxesPerPax!=null ? moneyBRL(r.taxesPerPax) : "—"}</td>
      ${includeRC ? `<td style="${cell}">${moneyBRL(r.rcPerPax||0)}</td>` : ``}${includeRAV ? `<td style="${cell}">${r.ravPerPax!=null ? moneyBRL(r.ravPerPax) : "—"}</td>` : ``}
      <td style="${cell} font-weight:700;">${finalTotal!=null ? moneyBRL(finalTotal) : "—"}</td>
    </tr>
  `;
  }).join("");

  const fxRateDisplay = fxRate!=null ? String(+fxRate.toFixed(4)).replace(".", ",") : null;

  const html = `
  <div style="font-family: Arial, Helvetica, sans-serif; font-size: 13px; color:${INK};">
  <div style="width:${EMAIL_W}px; max-width:${EMAIL_W}px;">
    <table width="${EMAIL_W}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse; width:${EMAIL_W}px; max-width:${EMAIL_W}px; font-size:14px; mso-table-lspace:0pt; mso-table-rspace:0pt;">
      <tr>
        <td colspan="2" style="padding:0; border:0;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse; width:100%; mso-table-lspace:0pt; mso-table-rspace:0pt;">
            <tr>
              <td bgcolor="${BRAND}" style="background-color:${BRAND}; padding:14px 16px 2px 16px;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse; width:100%; mso-table-lspace:0pt; mso-table-rspace:0pt;">
                  <tr>
                    <td width="${EMAIL_SIMBOLO.w + 14}" valign="middle" style="width:${EMAIL_SIMBOLO.w + 14}px; padding:0 14px 0 0;"><img src="${EMAIL_SIMBOLO.src}" width="${EMAIL_SIMBOLO.w}" height="${EMAIL_SIMBOLO.h}" alt="" style="display:block; border:0; width:${EMAIL_SIMBOLO.w}px; height:${EMAIL_SIMBOLO.h}px;"></td>
                    <td valign="middle">
                      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse; mso-table-lspace:0pt; mso-table-rspace:0pt;">
                        <tr><td style="font-family:Arial, Helvetica, sans-serif; font-size:17px; font-weight:bold; letter-spacing:0.3px; color:${BRAND_LABEL};">RexturAdvance</td></tr>
                        <tr><td style="font-family:Arial, Helvetica, sans-serif; font-size:17px; font-weight:bold; color:#ffffff; padding-top:3px; padding-bottom:12px;">Cotação INTER &mdash; Nova emissão</td></tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
          ${brandRule}
        </td>
      </tr>
      <tr>
        <td colspan="2" style="${cell} font-size:12px; color:${MUTED};">
          Valores sujeitos a disponibilidade e a alteração tarifária até a emissão do bilhete.
        </td>
      </tr>
      <tr>
        <td style="${cell} width:30%;"><b>Cia aérea</b></td>
        <td style="${cell}">${escapeHtml(carrier||"—")}</td>
      </tr>
      <tr>
        <td style="${cell}"><b>Prazo / validade</b></td>
        <td style="${cell}">${escapeHtml("Imediato")}</td>
      </tr>
      ${fxRateDisplay ? `
      <tr>
        <td style="${cell}"><b>Câmbio (BRL/${escapeHtml(fxCur||"USD")})</b></td>
        <td style="${cell}">${escapeHtml(fxRateDisplay)}</td>
      </tr>` : ``}
      ${loc ? `
      <tr>
        <td style="${cell}"><b>Localizador</b></td>
        <td style="${cell}">${escapeHtml(loc)}</td>
      </tr>` : ``}
    </table>

    ${optItems.length ? `
      ${sectionBar("Condições")}
      <table width="${EMAIL_W}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse; width:${EMAIL_W}px; max-width:${EMAIL_W}px; font-size:13px; border-top:none; mso-table-lspace:0pt; mso-table-rspace:0pt;">
        ${optItems.map(([label, val]) => `<tr><td style="${cell} width:30%;"><b>${label}</b></td><td style="${cell}">${val}</td></tr>`).join("")}
      </table>
    ` : ""}

    ${(paxNames && (paxNames.ADT.length || paxNames.CHD.length || paxNames.INF.length)) ? `
      ${sectionBar("Passageiros")}
      <table width="${EMAIL_W}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse; width:${EMAIL_W}px; max-width:${EMAIL_W}px; font-size:13px; border-top:none; mso-table-lspace:0pt; mso-table-rspace:0pt;">
        ${(paxNames.ADT||[]).map(n=>`<tr><td style="${cell} width:14%;"><b>Adulto</b></td><td style="${cell}">${escapeHtml(n)}</td></tr>`).join("")}
        ${(paxNames.CHD||[]).map(n=>`<tr><td style="${cell} width:14%;"><b>Criança</b></td><td style="${cell}">${escapeHtml(n)}</td></tr>`).join("")}
        ${(paxNames.INF||[]).map(n=>`<tr><td style="${cell} width:14%;"><b>Bebê</b></td><td style="${cell}">${escapeHtml(n)}</td></tr>`).join("")}
      </table>
    ` : ""}

    ${sectionBar("Itinerário")}
    ${(!typesPresent.length) ? "" : fixedTable(`<tr><td style="${cell} border-top:none; font-size:12px; color:${MUTED};">${bagSameAcrossTypes ? "Franquia de bagagem por trecho de voo." : "Franquia de bagagem por trecho de voo, podendo variar entre os tipos de passageiro."}</td></tr>`)}
    <table width="${EMAIL_W}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse; width:${EMAIL_W}px; max-width:${EMAIL_W}px; font-size:13px; margin-bottom:4px; border-top:none; mso-table-lspace:0pt; mso-table-rspace:0pt;">
      <tr>
        <th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Voo</th>
        ${cabineMista ? `<th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Classe</th>` : ""}
        <th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Trecho</th>
        <th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Saída</th>
        <th style="${cell} background:${SECTION}; color:${INK}; text-align:left;">Chegada</th>
        ${itinHeadExtra}
      </tr>
      ${itinRows || `<tr><td colspan="${itinColspan}" style="${cell}">Cole o itinerário para exibir os trechos.</td></tr>`}
    </table>
    ${fareFamilyText ? noteBlock(`Família tarifária: ${escapeHtml(fareFamilyText)}`, { top: 2, size: 11 }) : ""}

    ${sectionBar("Valores por passageiro")}
    <table width="${EMAIL_W}" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse; width:${EMAIL_W}px; max-width:${EMAIL_W}px; font-size:13px; border-top:none; mso-table-lspace:0pt; mso-table-rspace:0pt;">
      ${valuesHead}
      ${valuesRows || `<tr><td colspan="${valuesColspan}" style="${cell}">Cole as máscaras para exibir os valores.</td></tr>`}
    </table>
    ${includeRC ? noteBlock(`O RC é cobrado <b>por passageiro</b>, em USD, e somado ao total em BRL.`) : ``}${includeRAV ? noteBlock(`A RAV (comissão da agência) é de <b>${escapeHtml(String(+parsePercent(quote.commercial.ravPct).toFixed(2)).replace(".", ","))}%</b> sobre a tarifa, por passageiro, e já está somada ao total.`) : ``}

    ${totalParcial ? `` : fixedTable(spacerRow(14) + `<tr><td style="padding:0; border:0; font-size:13px; color:${INK};"><b>Total estimado da cotação:</b> ${groupTotal != null ? moneyBRL(groupTotal) : "—"}${noteParts.length ? ` (${escapeHtml(noteParts.join(", "))})` : ""}</td></tr>`)}
  </div>
  </div>`.trim();

  return { html, subject };
}
