
(() => {
  const EVENTS = [
    "Un big guy attiva il suo negatrait", "Doppio Uno", "Doppio sei", "Fallisci un blocco tre dadi sopra", "Tira un blocco tre dadi sotto", "Surfa un pezzo", "Cadi su un rush", "Finisci i reroll", "Vieni visto dall’arbitro durante un fallo", "Autosubisci una casualty", "Subisci blitz come evento kickoff", "Il meteo è uno degli estremi, Sweltering Heat o Blizzard", "Finisci i reroll prima del turno 4", "Tutti i KO dell’avversario rientrano", "Tutti i blocchi sulla linea di scrimmage possibili mandano a terra i pezzi avversari", "Fallisci un passaggio", "Usi l’apotecario ma il giocatore rimane nelle cas", "Touchback", "Blitz in gabbia fa cadere la palla al portatore avversario", "Due reroll in un turno", "Doppio teschio", "Fallisci dopo aver usato un reroll", "Fallisci un dodge", "Subisci cas al primo turno", "Hai rimosso 0 giocatori al tuo avversario alla fine di un drive", "Meta in un turno", "Fallisci un pick up", "La palla rimbalza in mano ad un tuo pezzo e la prende", "Rischia la pietra per aver fatto stalling", "Doppio Flash"
  ];

  const cfg = window.NUFFLE_CONFIG || {};
  const configured = cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && !cfg.SUPABASE_URL.includes("INSERISCI-") && !cfg.SUPABASE_ANON_KEY.includes("INSERISCI-");
  const supabase = configured && window.supabase ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, { realtime: { params: { eventsPerSecond: 10 } } }) : null;

 let cards = [], reservations = [], marked = new Set(), currentCard = null, adminCode = "", channel = null;
let cardsLoaded = false;
  let cardsLoaded = false;

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const toast = msg => { const el=$("toast"); el.textContent=msg; el.classList.add("show"); clearTimeout(window.__nuffleToast); window.__nuffleToast=setTimeout(()=>el.classList.remove("show"),2800); };
  const setNotice=(id,msg,kind="")=>{const el=$(id);if(el){el.textContent=msg;el.className="notice"+(kind?" "+kind:"");}};
  const eventName=id=>EVENTS[Number(id)-1]||"Evento sconosciuto";
  const getCard=id=>cards.find(c=>String(c.id)===String(id));

  // Regola ufficiale: mira a 72 caselle complessive, con un minimo inderogabile di 6 e un massimo di 12 eventi per cartella.
  function eventsPerCard(players){return Math.min(12,Math.max(6,Math.ceil(72/players)));}

  function updateFormulaPreview(){
    const n=Number($("player-count")?.value);
    const el=$("formula-preview");
    if(!el)return;
    if(!Number.isInteger(n)||n<1||n>100){
      el.textContent="Inserisci un numero di giocatori compreso tra 1 e 100.";
      return;
    }
    const e=eventsPerCard(n),t=n*e,q=Math.floor(t/30),r=t%30;
    el.innerHTML=`<strong>${e} eventi per cartella</strong> · ${t} caselle totali<br>${r?`${r} eventi compariranno ${q+1} volte e ${30-r} eventi ${q} volte.`:`Tutti i 30 eventi compariranno ${q} volte.`}<br><small>Il generatore applica 3 livelli: ricorrenza esatta, equilibrio delle coppie e diversità tra cartelle.</small>`;
  }

  function navigate(page){
    document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
    const target=$("page-"+page);
    if(target)target.classList.add("active");
    document.querySelectorAll("nav a").forEach(a=>a.classList.toggle("active",a.dataset.page===page));
    $("main-nav").classList.remove("open");
    if(page==="cartelle")renderCards();
    if(page==="eventi")renderEvents();
    if(page==="organizzatore"){
      renderAdminStats();
      updateFormulaPreview();
    }
    window.scrollTo({top:0,behavior:"smooth"});
  }

  // Gestione dei link diretti alle cartelle condivise.
  function route(){
  const hash=location.hash.slice(1);
  const [raw]=hash.split("?");

  if(raw.startsWith("cartella=")){
    if(!cardsLoaded)return;
    openCard(decodeURIComponent(raw.slice(8)));
    return;
  }

  navigate(["home","cartelle","eventi","organizzatore"].includes(raw)?raw:"home");
}
  window.addEventListener("hashchange",route);
  document.querySelectorAll('a[href^="#"]').forEach(a=>a.addEventListener("click",()=>setTimeout(route,0)));
  $("menu-toggle").addEventListener("click",()=>$("main-nav").classList.toggle("open"));

  function renderCards(){
    const grid=$("cards-grid");
    if(!cards.length){
      grid.innerHTML='<div class="notice">Non ci sono ancora cartelle. L’organizzatore deve generare una partita.</div>';
      return;
    }

    const term=$("card-search").value.trim();
    const list=cards.filter(c=>!term||String(c.card_number).includes(term));

    grid.innerHTML=list.map(c=>{
      const ids=(c.events||[]).map(Number);
      const count=ids.filter(id=>marked.has(id)).length;
      const res=reservations.find(r=>String(r.card_id)===String(c.id));

      return `<article class="card-tile">
        <div class="tile-top">
          <span class="tile-number">CARTELLA #${c.card_number}</span>
          <span class="tile-count">${count}/${ids.length} segnati</span>
        </div>
        ${res?`<div class="notice">🔒 Prenotata da <strong>${esc(res.player_name)}</strong></div>`:'<div class="notice success">🟢 Disponibile</div>'}
        <div class="mini-events">${ids.map(id=>`<div class="mini-event ${marked.has(id)?"done":""}">
          <span class="event-badge">${String(id).padStart(2,"0")}</span>
          <span>${esc(eventName(id))}</span>
        </div>`).join("")}</div>
        <div class="tile-actions">
          ${res?"":`<button class="btn btn-gold" data-reserve="${esc(c.id)}">Prenota</button>`}
          <button class="btn btn-ghost" data-open="${esc(c.id)}">Apri</button>
          <button class="btn btn-ghost" data-share="${esc(c.id)}">↗</button>
        </div>
      </article>`;
    }).join("")||'<div class="notice">Nessuna cartella corrisponde alla ricerca.</div>';

    // Il pulsante apre direttamente l'oggetto già caricato in memoria.
    grid.querySelectorAll("[data-open]").forEach(b=>{
      b.onclick=()=>{
        const selectedCard=getCard(b.dataset.open);
        if(selectedCard){
          showCard(selectedCard);
        }else{
          toast("Cartella non trovata nell'elenco caricato. Ricarica la pagina.");
        }
      };
    });

    grid.querySelectorAll("[data-share]").forEach(b=>b.onclick=()=>shareCard(b.dataset.share));
    grid.querySelectorAll("[data-reserve]").forEach(b=>b.onclick=()=>reserveCard(b.dataset.reserve));
  }

  async function reserveCard(cardId){
    if(!supabase)return toast("Supabase non è configurato.");
    const name=prompt("Inserisci il tuo nome per prenotare questa cartella:");
    if(name===null)return;
    const playerName=name.trim();
    if(playerName.length<2||playerName.length>30)return toast("Il nome deve contenere da 2 a 30 caratteri.");
    const {error}=await supabase.rpc("reserve_nuffle_card",{p_card_id:cardId,p_player_name:playerName});
    if(error)return toast(error.message.includes("già prenotata")||error.message.includes("nome già utilizzato")?"Cartella già prenotata oppure nome già utilizzato.":"Prenotazione non riuscita.");
    await loadReservations();
    toast("Cartella prenotata!");
  }

  async function loadReservations(){
    if(!supabase)return;
    const {data,error}=await supabase.from("nuffle_reservations").select("card_id,player_name,created_at");
    if(!error){
      reservations=data||[];
      refreshViews();
    }
  }

  // Mostra la cartella selezionata.
  function showCard(card){
    if(!card)return;

    currentCard=card;
    navigate("mia-cartella");

    $("my-card-title").textContent="Cartella #"+card.card_number;

    const name=$("player-name").value.trim();
    $("my-card-subtitle").textContent=name
      ?"Giocatore: "+name+" · Segna gli eventi quando accadono."
      :"Segna gli eventi quando si verificano in partita.";

    renderSingleCard();
  }

  // Apertura tramite ID, utilizzata anche dai link condivisi.
  function openCard(id){
    const card=getCard(id);

    if(!card){
      toast("Cartella non trovata nell'elenco caricato.");
      return;
    }

    showCard(card);
  }

  function renderSingleCard(){
    if(!currentCard)return;
    const ids=(currentCard.events||[]).map(Number);
    const count=ids.filter(id=>marked.has(id)).length;

    $("my-card").innerHTML=`<div class="single-card-head">
      <span>✦ BOLOGNABOWL · LA SMORFIA DI NUFFLE ✦</span>
      <h2>CARTELLA #${currentCard.card_number}</h2>
      <p>${ids.length} eventi. Infinite possibilità di disastro.</p>
    </div>
    <div class="big-events">${ids.map(id=>`<button class="event-cell ${marked.has(id)?"done":""}" data-event="${id}">
      <span class="event-badge">${String(id).padStart(2,"0")}</span>
      <span class="cell-text">${esc(eventName(id))}</span>
      <span class="check">${marked.has(id)?"✓":"○"}</span>
    </button>`).join("")}</div>
    <div class="card-foot">
      <span>AVANZAMENTO</span>
      <strong>${count} / ${ids.length} EVENTI</strong>
    </div>`;

    $("my-card").querySelectorAll("[data-event]").forEach(b=>b.onclick=()=>toggleEvent(Number(b.dataset.event)));
  }

  function renderEvents(){
    $("events-grid").innerHTML=EVENTS.map((name,i)=>{
      const id=i+1,done=marked.has(id);
      return `<button class="global-event ${done?"done":""}" data-event="${id}">
        <span class="event-badge">${String(id).padStart(2,"0")}</span>
        <span class="event-name">${esc(name)}</span>
        <span class="check">${done?"✓":"○"}</span>
      </button>`;
    }).join("");

    $("events-grid").querySelectorAll("[data-event]").forEach(b=>b.onclick=()=>toggleEvent(Number(b.dataset.event)));
    $("event-progress-text").textContent=`${marked.size} / 30 eventi segnati`;
    $("event-progress-bar").style.width=`${marked.size/30*100}%`;
  }

  async function toggleEvent(id){
    if(!supabase)return toast("Supabase non è configurato.");
    const {error}=await supabase.rpc("toggle_nuffle_event",{p_event_id:id});
    if(error){
      console.error(error);
      toast("Non è stato possibile aggiornare l'evento.");
      return loadMarks();
    }
    if(marked.has(id))marked.delete(id);
    else marked.add(id);
    refreshViews();
  }

  function refreshViews(){
    renderCards();
    renderEvents();
    if(currentCard)renderSingleCard();
    renderAdminStats();
  }

  async function loadData(){
    if(!supabase){
      setNotice("cards-status","Configura il nuovo progetto Supabase seguendo SETUP.md.","error");
      renderCards();
      renderEvents();
      return;
    }

    try{
      const [c,m,r]=await Promise.all([
        supabase.from("nuffle_cards").select("id,card_number,events").order("card_number"),
        supabase.from("nuffle_event_marks").select("event_id,marked"),
        supabase.from("nuffle_reservations").select("card_id,player_name,created_at")
      ]);

      if(c.error)throw c.error;
      if(m.error)throw m.error;
      if(r.error)throw r.error;

      cards=c.data||[];
      reservations=r.data||[];
      marked=new Set((m.data||[]).filter(x=>x.marked).map(x=>Number(x.event_id)));
      cardsLoaded=true;

      setNotice("cards-status",cards.length?`${cards.length} cartelle disponibili · eventi sincronizzati in tempo reale.`:"Nessuna cartella generata: l'organizzatore deve avviare una partita.","success");

      cardsLoaded = true;
refreshViews();
subscribeRealtime();
route();

      // Se è stato aperto un link diretto, lo gestisce dopo il caricamento.
      route();

    }catch(e){
      console.error(e);
      setNotice("cards-status","Errore Supabase. Controlla configurazione e schema SQL.","error");
    }
  }

  async function loadMarks(){
    if(!supabase)return;
    const {data,error}=await supabase.from("nuffle_event_marks").select("event_id,marked");
    if(!error){
      marked=new Set((data||[]).filter(x=>x.marked).map(x=>Number(x.event_id)));
      refreshViews();
    }
  }

  async function reloadCards(){
    if(!supabase)return;
    const {data,error}=await supabase.from("nuffle_cards").select("id,card_number,events").order("card_number");

    if(!error){
      cards=data||[];
      cardsLoaded=true;

      if(currentCard){
        const updatedCard=getCard(currentCard.id);
        if(updatedCard){
          currentCard=updatedCard;
        }else{
          currentCard=null;
          location.hash="cartelle";
        }
      }

      refreshViews();
    }
  }

  function subscribeRealtime(){
    if(channel)supabase.removeChannel(channel);

    channel=supabase.channel("nuffle-variable-game")
      .on("postgres_changes",{event:"*",schema:"public",table:"nuffle_event_marks"},p=>{
        const row=p.new?.event_id?p.new:p.old;
        if(row?.event_id){
          if(p.eventType==="DELETE"||row.marked===false)marked.delete(Number(row.event_id));
          else marked.add(Number(row.event_id));
          refreshViews();
        }else loadMarks();
      })
      .on("postgres_changes",{event:"*",schema:"public",table:"nuffle_cards"},reloadCards)
      .on("postgres_changes",{event:"*",schema:"public",table:"nuffle_reservations"},loadReservations)
      .subscribe();
  }

  function renderAdminStats(){
    const el=$("admin-stats");
    if(!el)return;
    const all=cards.reduce((s,c)=>s+(c.events||[]).filter(id=>marked.has(Number(id))).length,0);
    const e=cards[0]?.events?.length||0;

    el.innerHTML=`<div class="stat"><b>${cards.length}</b><span>CARTELLE</span></div>
      <div class="stat"><b>${e||"—"}</b><span>EVENTI PER CARTELLA</span></div>
      <div class="stat"><b>${marked.size}/30</b><span>EVENTI SEGNATI</span></div>
      <div class="stat"><b>${all}</b><span>SPUNTE SULLE CARTELLE</span></div>`;

    renderAdminReservations();
  }

  function renderAdminReservations(){
    const tools=$("admin-tools");
    if(!tools)return;
    let panel=$("admin-reservations");

    if(!panel){
      panel=document.createElement("section");
      panel.id="admin-reservations";
      panel.className="admin-reservations";
      tools.appendChild(panel);
    }

    const sorted=[...reservations].sort((a,b)=>(getCard(a.card_id)?.card_number||0)-(getCard(b.card_id)?.card_number||0));

    panel.innerHTML=`<h3>Gestione prenotazioni</h3>${sorted.length?sorted.map(r=>`
      <div class="notice reservation-admin-row">
        <span><strong>Cartella #${getCard(r.card_id)?.card_number||"?"}</strong> — ${esc(r.player_name)}</span>
        <button class="btn btn-ghost" data-cancel="${esc(r.card_id)}">Annulla</button>
      </div>`).join(""):'<div class="notice">Non ci sono prenotazioni attive.</div>'}`;

    panel.querySelectorAll("[data-cancel]").forEach(b=>b.onclick=()=>{
      const r=reservations.find(x=>String(x.card_id)===b.dataset.cancel);
      if(r&&confirm(`Annullare la prenotazione di ${r.player_name}?`))
        adminAction({action:"cancel-reservation",card_id:r.card_id});
    });
  }

  async function shareCard(id){
    const c=getCard(id);
    if(!c)return;

    const url=`${location.origin}${location.pathname}#cartella=${encodeURIComponent(c.id)}`;

    try{
      if(navigator.share)await navigator.share({title:`La Smorfia di Nuffle — Cartella #${c.card_number}`,url});
      else{
        await navigator.clipboard.writeText(url);
        toast("Link copiato!");
      }
    }catch(e){
      if(e.name!=="AbortError")prompt("Copia il link della cartella:",url);
    }
  }

  $("share-card").onclick=()=>currentCard&&shareCard(currentCard.id);
  $("card-search").oninput=renderCards;

  $("player-name").oninput=()=>{
    if(currentCard)$("my-card-subtitle").textContent=$("player-name").value.trim()
      ?`Giocatore: ${$("player-name").value.trim()} · Segna gli eventi quando accadono.`
      :"Segna gli eventi quando si verificano in partita.";
  };

  $("player-count").addEventListener("input",updateFormulaPreview);

  $("admin-login-form").onsubmit=async e=>{
    e.preventDefault();
    const code=$("admin-code").value.trim();
    if(!code)return;
    adminCode=code;
    const ok=await adminRequest({action:"check"},true);

    if(ok){
      $("admin-login").classList.add("hidden");
      $("admin-tools").classList.remove("hidden");
      $("admin-code").value="";
      renderAdminStats();
      updateFormulaPreview();
      toast("Accesso organizzatore effettuato.");
    }else{
      adminCode="";
      toast("Codice organizzatore non valido.");
    }
  };

  $("admin-logout").onclick=()=>{
    adminCode="";
    $("admin-tools").classList.add("hidden");
    $("admin-login").classList.remove("hidden");
    toast("Sei uscito dall'area organizzatore.");
  };

  $("generate-form").onsubmit=async e=>{
    e.preventDefault();
    const players=Number($("player-count").value);

    if(!Number.isInteger(players)||players<1||players>100)
      return toast("Inserisci da 1 a 100 giocatori.");

    const epc=eventsPerCard(players);

    if(!confirm(`Generare ${players} cartelle con ${epc} eventi ciascuna? Le cartelle, le prenotazioni e le spunte attuali saranno sostituite.`))
      return;

    await adminAction({action:"generate",count:players,players});
  };

  $("reset-marks").onclick=async()=>{
    if(confirm("Azzerare tutti gli eventi segnati per tutti?"))
      await adminAction({action:"reset"});
  };

  async function adminRequest(payload,quiet=false){
    if(!supabase||!adminCode){
      if(!quiet)toast("Accedi nuovamente all'area organizzatore.");
      return false;
    }

    try{
      const response=await fetch(`${cfg.SUPABASE_URL}/functions/v1/generate-game`,{
        method:"POST",
        headers:{
          "Content-Type":"application/json",
          "apikey":cfg.SUPABASE_ANON_KEY,
          "Authorization":`Bearer ${cfg.SUPABASE_ANON_KEY}`,
          "x-organizer-code":adminCode
        },
        body:JSON.stringify(payload)
      });

      const result=await response.json();
      if(!response.ok)throw new Error(result.error||"Operazione non riuscita");
      return result;

    }catch(e){
      console.error(e);
      if(!quiet){
        $("admin-message").classList.remove("hidden");
        setNotice("admin-message",e.message,"error");
      }
      return false;
    }
  }

  async function adminAction(payload){
    const result=await adminRequest(payload);
    if(!result)return;

    if(payload.action==="cancel-reservation")await loadReservations();
    else await Promise.all([reloadCards(),loadMarks(),loadReservations()]);

    $("admin-message").classList.remove("hidden");

    let msg="Operazione completata.";

    if(payload.action==="generate")
      msg=`Nuova partita: ${result.count} cartelle, ${result.eventsPerCard} eventi per cartella (${result.totalCells} caselle). Ricorrenza esatta; coppie ripetute: ${result.pairCollisions}; massima sovrapposizione tra due cartelle: ${result.maxCardOverlap} eventi.`;

    if(payload.action==="reset")msg="Tutti gli eventi sono stati azzerati.";
    if(payload.action==="cancel-reservation")msg="Prenotazione annullata.";

    setNotice("admin-message",msg,"success");
    toast("Operazione completata.");
  }

  $("main-nav").addEventListener("click",e=>{
    const a=e.target.closest("a[data-page]");
    if(a){
      e.preventDefault();
      location.hash=a.getAttribute("href").slice(1);
    }
  });

  updateFormulaPreview();
  renderAdminStats();

  if(supabase){
    loadData();
  }else{
    setNotice("cards-status","Da configurare: inserisci le credenziali del nuovo Supabase in config.js e completa SETUP.md.","error");
    renderCards();
    renderEvents();
  }

  route();
})();
