"use strict";
const $=id=>document.getElementById(id);
const STORE="solvex-novena-2026-v3",LAST_STEP=MOMENTS.length-1,SONG_STEP=MOMENTS.findIndex(m=>m.key==="songs");
function getLocal(){try{const current=localStorage.getItem(STORE);if(current)return JSON.parse(current)||{};const previous=JSON.parse(localStorage.getItem("solvex-novena-2026-v2")||"{}");const map=[0,3,4,6,7,8,9,10,11,13];const remap=v=>map[Number(v)]??0;
return {...previous,resume:Object.fromEntries(Object.entries(previous.resume||{}).map(([d,v])=>[d,remap(v)])),passed:Object.fromEntries(Object.entries(previous.passed||{}).map(([d,v])=>[d,Array.isArray(v)?v.map(remap):[]])),prayerCounts:Object.fromEntries(Object.entries(previous.prayerCounts||{}).map(([k,v])=>{const [d,i,...rest]=k.split("-");return [[d,remap(i),...rest].join("-"),v]}))}}catch{return {}}}
let persisted=getLocal();
let previousDone=[];try{previousDone=JSON.parse(localStorage.getItem("solvex-navidad-2026")||"[]")}catch{}
let done=new Set((Array.isArray(persisted.done)?persisted.done:Array.isArray(previousDone)?previousDone:[]).filter(x=>Number.isInteger(x)&&x>=0&&x<9));
let resume=persisted.resume&&typeof persisted.resume==="object"?persisted.resume:{};
let prayerCounts=persisted.prayerCounts&&typeof persisted.prayerCounts==="object"?persisted.prayerCounts:{};
let passed=persisted.passed&&typeof persisted.passed==="object"?persisted.passed:{};let standaloneSongs=false;
let todayPart=Number(new Intl.DateTimeFormat("en-US",{day:"numeric",timeZone:"America/Bogota"}).format(new Date()));
const dateParts=Object.fromEntries(new Intl.DateTimeFormat("en-US",{day:"numeric",month:"numeric",year:"numeric",timeZone:"America/Bogota"}).formatToParts(new Date()).map(x=>[x.type,x.value]));
const realToday=Number(dateParts.year)===2026&&Number(dateParts.month)===12&&todayPart>=16&&todayPart<=24;
const today=Number(dateParts.year)>2026||Number(dateParts.year)===2026&&Number(dateParts.month)===12&&todayPart>24?8:realToday?todayPart-16:0;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,Number.isFinite(Number(x))?Number(x):a));
let day=today,step=clamp(resume[today]||0,0,LAST_STEP),verse=0,allGozos=false,song=0,view="home",font=clamp(persisted.font||1.15,1,1.65);
let audioCtx=null,musicState=null,speechActive=false,speechToken=0,toastTimer,silenceTimer=null,silenceSeconds=60,songFilter="Todos",musicMode="spotify",spotifySelection=0,spotifyLoaded=false,volume=clamp(persisted.volume??65,0,100);
function save(){try{localStorage.setItem(STORE,JSON.stringify({done:[...done],resume,font,passed,prayerCounts,volume}))}catch{}}
function notify(t){$("toast").textContent=t;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),3500)}
function element(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}
function button(cls,txt,fn){const b=element("button",cls,txt);b.type="button";b.addEventListener("click",fn);return b}
function paragraph(txt,cls){return element("p",cls,txt)}
function appendParagraphs(parent,texts){texts.forEach(t=>parent.append(paragraph(t)))}
function scrollTop(){window.scrollTo({top:0,behavior:"instant"})}
function focusReading(){requestAnimationFrame(()=>$("reading-title").focus({preventScroll:true}))}
function setView(v){view=v;$("home").hidden=v!=="home";$("experience").hidden=v!=="experience";$("completion").hidden=v!=="completion";if(v==="home")renderHome();scrollTop()}
function stopSpeech(){speechToken++;if("speechSynthesis"in window)window.speechSynthesis.cancel();speechActive=false;if($("read-aloud")){$("read-aloud").classList.remove("playing");$("read-aloud").innerHTML="▶ <span>Escuchar</span>";$("read-aloud").setAttribute("aria-label","Escuchar lectura")}}
function stopMusic(){if(musicState){musicState.stopped=true;clearInterval(musicState.timer);musicState.nodes.forEach(n=>{try{n.stop()}catch{}});try{musicState.master.disconnect()}catch{};musicState=null}updatePlayer(0,false)}
function stopSpotify(){const frame=$("spotify-player-frame");if(frame)frame.remove();spotifyLoaded=false}
function stopEverything(){stopSpeech();stopMusic();stopSpotify();stopSilence(true)}
function chooseHome(e){e?.preventDefault();stopEverything();standaloneSongs=false;setView("home");history.replaceState(null,"",location.pathname+location.search.replace(/([?&])dia=\d+(&|$)/,"$1").replace(/[?&]$/,"")+"#inicio")}
function openDay(i,s=undefined){stopEverything();standaloneSongs=false;day=clamp(i,0,8);step=clamp(s===undefined?(resume[day]||0):s,0,LAST_STEP);verse=0;allGozos=false;setView("experience");renderExperience();history.replaceState(null,"",location.pathname+"?dia="+(day+16)+"#novena");focusReading()}
function setStep(i){stopEverything();step=clamp(i,0,LAST_STEP);verse=0;allGozos=false;resume[day]=step;save();renderExperience();scrollTop();focusReading()}
function goSongs(e){e?.preventDefault();stopEverything();musicMode="spotify";spotifySelection=0;if(view!=="experience")day=today;standaloneSongs=true;step=SONG_STEP;setView("experience");renderExperience();history.replaceState(null,"",location.pathname+"#cancionero");focusReading()}
function openDefault(e){e?.preventDefault();openDay(today)}
function setFont(n){font=clamp(n,1,1.65);document.documentElement.style.setProperty("--reader-size",font+"rem");save();$("font-less").disabled=font<=1.001;$("font-more").disabled=font>=1.649}
function dateCard(i,quick=false){
 const d=NOVENA_DAYS[i],cls=quick?"quick-day"+(day===i?" active":"")+(done.has(i)?" completed":""):"date-card"+(realToday&&i===today?" is-today":"")+(done.has(i)?" complete":"");
 const b=button(cls,"",()=>openDay(i));b.setAttribute("aria-label",d.date+" de diciembre: "+d.title+(done.has(i)?", completado":"")+(realToday&&i===today?", hoy":""));if(quick){b.setAttribute("aria-pressed",String(day===i));b.append(element("span","",String(d.date)),element("span","day-mini"," DIC"),element("span","",done.has(i)?" ✓":""))}
 else {b.append(element("strong","",String(d.date)),element("small","","Diciembre"),element("span","date-status",done.has(i)?"✓ REALIZADO":realToday&&i===today?"HOY":"DÍA "+(i+1)))}return b
}
function renderHome(){
 $("home-days").replaceChildren(...NOVENA_DAYS.map((_,i)=>dateCard(i)));
 $("total-progress").textContent=done.size+" de 9 días realizados";$("progress-fill").style.width=done.size/9*100+"%";
 $("today-date").textContent=String(NOVENA_DAYS[today].date);document.querySelector(".hero-date span").textContent=realToday?"HOY":"NOVENA";
 $("feature-tag").textContent=realToday?"Novena de hoy · "+NOVENA_DAYS[today].date+" de diciembre":"Día "+(today+1)+" · "+NOVENA_DAYS[today].date+" de diciembre";
 $("feature-title").textContent=NOVENA_DAYS[today].title;
 $("feature-desc").textContent=done.has(today)?"Ya realizaste este día. Puedes volver a rezarlo.":resume[today]?"Continúa desde "+MOMENTS[clamp(resume[today],0,LAST_STEP)].short.toLowerCase()+".":"Alabanza, Palabra de Dios, lectio divina, oración, gozos y cantos.";
 $("resume-today").textContent=done.has(today)?"Volver a rezar":resume[today]?"Continuar la novena ›":"Comenzar este día ›";
}
function createMoment(i){const m=MOMENTS[i],visited=Array.isArray(passed[day])&&passed[day].includes(i),b=button("moment-button"+(i===step?" active":"")+(visited?" visited":""),"",()=>setStep(i));b.append(element("span","moment-n",visited?"✓":String(i+1)),element("span","",m.short));b.setAttribute("aria-current",i===step?"step":"false");return b}
function renderExperience(){
 const d=NOVENA_DAYS[day],m=MOMENTS[step];
 $("experience").classList.toggle("standalone-songs",standaloneSongs);
 $("day-label").textContent="DÍA "+(day+1)+" · "+d.date+" DE DICIEMBRE";$("day-heading").textContent=standaloneSongs?"Cancionero de alabanza y Navidad":d.title;if(standaloneSongs)$("day-label").textContent="CANTA EN FAMILIA · SOLVEX";$("date-label").textContent=d.date+" DIC";
 $("quick-days").replaceChildren(...NOVENA_DAYS.map((_,i)=>dateCard(i,true)));
 $("moments").replaceChildren(...MOMENTS.map((_,i)=>createMoment(i)));$("moment-drawer").replaceChildren(...MOMENTS.map((_,i)=>createMoment(i)));
 $("moment-drawer").hidden=true;$("moment-menu").setAttribute("aria-expanded","false");
 $("day-back").disabled=day===0;$("day-next").disabled=day===8;
 $("step-status").textContent=$("mobile-progress-label").textContent="Momento "+(step+1)+" de "+MOMENTS.length;
 $("step-progress").style.width=(step+1)/MOMENTS.length*100+"%";$("step-progress").parentElement.setAttribute("aria-valuenow",String(step+1));$("step-progress").parentElement.setAttribute("aria-valuemax",String(MOMENTS.length));
 $("reading-icon").textContent=m.icon;$("reading-kind").textContent=m.type;$("reading-title").textContent=m.title;
 $("nav-counter").textContent=standaloneSongs?"":(step+1)+" / "+MOMENTS.length;$("prev").disabled=step===0;
 $("prev").innerHTML=standaloneSongs?"<span aria-hidden='true'>‹</span> Inicio":"<span aria-hidden='true'>‹</span> Anterior";
 $("next").innerHTML=standaloneSongs?"Rezar la novena <span aria-hidden='true'>›</span>":step===LAST_STEP?"Finalizar día <span aria-hidden='true'>✓</span>":"Siguiente <span aria-hidden='true'>›</span>";
 $("read-aloud").hidden=!("speechSynthesis"in window)||!("SpeechSynthesisUtterance"in window)||step===SONG_STEP;
 renderMoment();if(!standaloneSongs){resume[day]=step;save();}
}
function sectionBox(label,text){const div=element("div","note-box");div.append(element("div","small-title",label),paragraph(text));return div}
function repeatedPrayer(parent,key,name,text,total){
 const k=day+"-"+step+"-"+key,count=prayerCounts[k]||0;
 const box=element("div","repeat-prayer");const h=element("div","repeat-head");h.append(element("b","",name),element("span","",count+" de "+total));box.append(h,paragraph(text));
 if(count<total)box.append(button("mini-btn","Marcar oración rezada ("+(count+1)+"/"+total+")",()=>{prayerCounts[k]=count+1;save();renderMoment()}));
 else box.append(element("div","text-small","✓ Oraciones completadas"),button("mini-btn","Reiniciar contador",()=>{prayerCounts[k]=0;save();renderMoment()}));
 parent.append(box);
}
function guide(parent,text){parent.append(element("div","guide-role","Guía"),paragraph(text))}
function invocation(parent,label,text){const q=element("div","invocation");q.append(element("div","eyebrow",label),paragraph(text));parent.append(q)}
function responses(parent,items,response){items.forEach(t=>{const box=element("div","response-card"),g=element("div"),a=element("div","assembly");g.append(element("div","guide-role","Guía"),paragraph(t));a.append(element("div","guide-role","Todos · respuesta libre"),paragraph(response));box.append(g,a);parent.append(box)})}
function bibleCard(ref,lines,link){const box=element("div","scripture");box.append(element("div","scripture-label","Lectura en paráfrasis"),element("cite","",ref));appendParagraphs(box,lines);const a=element("a","bible-link","Leer el pasaje completo en la Biblia católica");a.href=link;a.target="_blank";a.rel="noopener";box.append(a);return box}
function stopSilence(reset=false){if(silenceTimer!==null){clearInterval(silenceTimer);silenceTimer=null}if(reset)silenceSeconds=60;updateSilence()}
function updateSilence(){if($("silence-clock"))$("silence-clock").textContent=fmtTime(silenceSeconds);if($("silence-toggle"))$("silence-toggle").textContent=silenceTimer?"Pausar silencio":silenceSeconds===0?"Repetir silencio":silenceSeconds===60?"Iniciar 60 segundos":"Continuar silencio"}
function toggleSilence(){if(silenceTimer!==null){stopSilence(false);return}stopSpeech();stopMusic();if(silenceSeconds===0)silenceSeconds=60;silenceTimer=setInterval(()=>{silenceSeconds=Math.max(0,silenceSeconds-1);if(silenceSeconds===0){stopSilence(false);notify("El minuto de silencio ha terminado. Continúa a tu ritmo.")}else updateSilence()},1000);updateSilence()}
function renderSilence(b){const box=element("div","silence-box");box.append(element("div","eyebrow","Contemplación libre"),paragraph("Permanece un minuto en silencio ante el Señor. También puedes continuar sin usar el temporizador."));const clock=element("div","silence-clock",fmtTime(silenceSeconds));clock.id="silence-clock";clock.setAttribute("role","timer");clock.setAttribute("aria-label","Tiempo de silencio restante");const controls=element("div","silence-controls"),toggle=button("gold-btn","Iniciar 60 segundos",toggleSilence);toggle.id="silence-toggle";controls.append(toggle,button("outline","Reiniciar",()=>stopSilence(true)));box.append(clock,controls);b.append(box);updateSilence()}
function renderMoment(){
 const b=$("reading-body"),d=NOVENA_DAYS[day];b.replaceChildren();
 switch(MOMENTS[step].key){
 case "opening":
 guide(b,"Hermanos y hermanas, reunidos como familia ante el pesebre, dispongamos el corazón para encontrarnos con Jesucristo. No necesitamos sentir ni demostrar nada especial. Cada persona puede orar en voz alta o en silencio, con libertad y respeto.");
 appendParagraphs(b,PRAYERS.opening);b.append(sectionBox("Preparación","Reúne a la familia, coloca la Biblia cerca del pesebre y elige, si lo deseas, un guía y un lector. Presentemos al Señor nuestras intenciones."));break;
 case "spirit":
 guide(b,"Pidamos al Padre que nos conceda la luz del Espíritu Santo por Jesucristo. Invoquémoslo en comunión con María y con toda la Iglesia.");
 appendParagraphs(b,RENEWAL_PRAYERS.spirit);invocation(b,"Invocación del día · "+d.gift,d.invocation);
 responses(b,["Por las personas aquí reunidas y por quienes nos acompañan desde lejos.","Para que nuestros dones sirvan a la unidad, la evangelización y el cuidado de los pobres."],"Ven, Espíritu Santo.");break;
 case "praise":
 guide(b,"Antes de presentar peticiones, alabemos al Señor por quien es. Quien quiera puede presentar espontáneamente una acción de gracias.");
 appendParagraphs(b,RENEWAL_PRAYERS.praise);
 responses(b,d.praise,"Te alabamos y te bendecimos, Señor.");invocation(b,"Respuesta de fe",d.declaration);break;
 case "daily":
 appendParagraphs(b,PRAYERS.daily);repeatedPrayer(b,"gloria","Gloria al Padre · tres veces",PRAYERS.glory,3);break;
 case "scripture":
 guide(b,"El Espíritu Santo nos abre a la escucha de la Sagrada Escritura. Leamos despacio el pasaje del día. Puedes abrir el texto completo desde una Biblia católica.");
 b.append(bibleCard(d.citation,d.readingFull,d.bible),bibleCard(d.companion,[d.companionText],d.companionLink));
 b.append(paragraph("Las narraciones de esta edición son paráfrasis originales para meditar; los enlaces conducen a los libros bíblicos de la Conferencia Episcopal Española. Busca el capítulo y los versículos indicados.", "text-small"));break;
 case "lectio": {
 const items=[["Lectura · ¿Qué dice el texto?",d.key],["Meditación · ¿Qué me dice?",d.question],["Oración · ¿Qué respondo a Dios?",d.declaration],["Contemplación · Descansar en su presencia","Permite que la Palabra permanezca en tu corazón sin forzar emociones, señales o respuestas."]];
 items.forEach(([title,body],i)=>{const n=element("div","lectio-step"),c=element("div");c.append(element("h3","",title),paragraph(body));n.append(element("div","number",String(i+1)),c);b.append(n)});renderSilence(b);break}
 case "meditation":
 guide(b,"Escuchemos esta exhortación para llevar la Palabra a nuestra vida de cada día.");
 invocation(b,"Tema del día · "+d.gift,d.key);appendParagraphs(b,d.proclamation);b.append(sectionBox("Para compartir",d.question),sectionBox("Compromiso · "+d.value,d.mission));break;
 case "mary":
 guide(b,"María, Madre de Dios, es ejemplo de fe y docilidad al Espíritu. Pidámosle que interceda por nosotros y nos lleve a su Hijo.");
 appendParagraphs(b,PRAYERS.mary);repeatedPrayer(b,"ave","Ave María · tres veces",PRAYERS.hail,3);break;
 case "joseph":
 guide(b,"Contemplemos la fidelidad silenciosa de San José. Que su ejemplo nos enseñe servicio, prudencia y responsabilidad.");
 appendParagraphs(b,PRAYERS.joseph);repeatedPrayer(b,"padre","Padre nuestro",PRAYERS.father,1);repeatedPrayer(b,"ave","Ave María",PRAYERS.hail,1);repeatedPrayer(b,"gloria","Gloria al Padre",PRAYERS.glory,1);break;
 case "gozos":renderGozos(b);break;
 case "jesus":
 guide(b,"Acerquémonos al Niño Jesús con confianza filial, presentando nuestras necesidades según la voluntad amorosa de Dios.");
 appendParagraphs(b,PRAYERS.jesus);b.append(sectionBox("Intención personal","Presentemos las intenciones que guardamos en el corazón. Si una situación requiere ayuda práctica, pidamos la gracia y la valentía para buscarla."));break;
 case "intercession":
 guide(b,"Pongamos ahora ante Jesús las necesidades de la Iglesia, nuestras familias y el mundo. Después de cada intención, respondamos juntos o en silencio.");
 responses(b,[d.intention,...d.intentions,"Por la Iglesia, el papa León XIV, nuestros obispos y sacerdotes, y quienes sirven a los demás con humildad.","Por nuestros clientes, colaboradores, aliados y todos los trabajadores y sus familias."],d.response);
 b.append(sectionBox("Intercesión espontánea","Quien lo desee puede nombrar una intención breve, sin juzgar ni revelar asuntos privados de otros. Oremos con respeto y confianza; no prometemos resultados ni curaciones."));
 repeatedPrayer(b,"padre","Padre nuestro",PRAYERS.father,1);break;
 case "renewal":
 guide(b,"Pidamos una renovación de nuestra relación con Cristo, en comunión con la Iglesia y con libertad. No se trata de un nuevo sacramento ni de una experiencia que podamos producir o garantizar.");
 appendParagraphs(b,RENEWAL_PRAYERS.repent);invocation(b,"Oración personal",d.declaration);b.append(sectionBox("Misión concreta",d.mission),paragraph("Si necesitas reconciliación sacramental, busca el acompañamiento de un sacerdote. La oración familiar no sustituye los sacramentos ni la vida de la comunidad parroquial.","text-small"));break;
 case "songs":renderSongs(b);break;
 case "closing":
 guide(b,"Demos gracias al Señor por este encuentro. Pidamos que la oración de hoy se convierta en vida durante toda la semana.");
 appendParagraphs(b,RENEWAL_PRAYERS.end);invocation(b,"Envío del día",d.mission);repeatedPrayer(b,"gloria","Gloria al Padre",PRAYERS.glory,1);break;
 }
}
function renderGozos(b){
 b.append(paragraph("Alternemos cada estrofa con el estribillo. Todos pueden responder juntos.","text-small"),element("div","chorus",CHORUS));
 const switcher=element("div","gozo-controls");switcher.append(button("mini-btn",allGozos?"Ver estrofa por estrofa":"Ver los 12 gozos",()=>{stopSpeech();allGozos=!allGozos;renderMoment()}),element("span","",allGozos?"Texto completo":(verse+1)+" de "+GOZOS.length));b.append(switcher);
 if(allGozos){const full=element("div","gozo-full");GOZOS.forEach((t,i)=>{const c=element("div","gozo-card");c.append(element("div","eyebrow","Gozo "+(i+1)),element("blockquote","",t),element("div","chorus",CHORUS));full.append(c)});b.append(full)}
 else {const c=element("div","gozo-card");c.append(element("div","eyebrow","Gozo "+(verse+1)),element("blockquote","",GOZOS[verse]));b.append(c,element("div","chorus",CHORUS));const controls=element("div","gozo-controls"),p=button("mini-btn","‹ Gozo anterior",()=>{stopSpeech();verse=Math.max(0,verse-1);renderMoment()}),n=button("mini-btn","Siguiente gozo ›",()=>{stopSpeech();verse=Math.min(GOZOS.length-1,verse+1);renderMoment()});p.disabled=verse===0;n.disabled=verse===GOZOS.length-1;controls.append(p,element("span","",(verse+1)+" / "+GOZOS.length),n);b.append(controls)}
}
function selectSong(i){stopMusic();song=clamp(i,0,SONGS.length-1);renderMoment()}
function visibleSongs(){return SONGS.map((_,i)=>i).filter(i=>songFilter==="Todos"||SONGS[i].category===songFilter)}
// Grabaciones de terceros: únicamente mediante el reproductor oficial o enlace de Spotify.
const SPOTIFY_REPERTOIRE=[
 {kind:"playlist",id:"52VnHzs3AQSyuv029ODTMg",title:"Villancicos Tradicionales",detail:"Playlist compartida por la dirección de SOLVEX",mood:"Selección principal"},
 {kind:"track",id:"78EHaQHKjJPx7vshRpEwFP",title:"Pastores Venid",detail:"20 Villancicos Tradicionales, Vol. 1 · 1:42",mood:"Alegre · Bienvenida"},
 {kind:"track",id:"5spybRTcgAvFJFVXyoadsP",title:"Ha Nacido el Niño",detail:"20 Villancicos Tradicionales, Vol. 1 · 2:04",mood:"Alegre · Natividad"},
 {kind:"track",id:"0OEd8kcN6R53Rd30nD22U1",title:"Dulce Jesús Mío",detail:"20 Villancicos Tradicionales, Vol. 2 · 2:45",mood:"Oración al Niño"},
 {kind:"track",id:"4Yvjp1M0SxoKQ6JJEX8dEn",title:"La Nanita Nana",detail:"Los Niños Cantores de Navidad - Vol. 1 · 2:46",mood:"Tierno · Pesebre"},
 {kind:"track",id:"0TTMCgTnUIsQDfIoLErIip",title:"A la Huella Huella (Peregrinación)",detail:"20 Villancicos Tradicionales, Vol. 2 · 2:43",mood:"Camino a Belén"}
];
function spotifyLink(item,cls,label){
 const a=element("a",cls,label);a.href="https://open.spotify.com/"+item.kind+"/"+item.id;a.target="_blank";a.rel="noopener noreferrer";return a
}
function renderSpotify(b){
 const cover=element("section","spotify-feature"),head=element("div","spotify-feature-head"),art=element("div","spotify-art","♫");art.setAttribute("aria-hidden","true");
 const heading=element("div","spotify-feature-copy");heading.append(element("span","spotify-kicker","VILLANCICOS TRADICIONALES"),element("h3","","Los Niños Cantores de Navidad"),paragraph("Cantemos con alegría en torno al pesebre, con la selección musical recomendada por la dirección de SOLVEX."));
 head.append(art,heading);cover.append(head);
 const current=SPOTIFY_REPERTOIRE[spotifySelection];
 const player=element("div","spotify-player-panel");player.id="spotify-player-panel";
 const title=element("div","spotify-player-heading");title.append(element("div","spotify-kicker",current.mood),element("h4","",current.title),paragraph(current.detail));player.append(title);
 const host=element("div","spotify-embed-host");host.id="spotify-embed-host";
 const controls=element("div","spotify-player-actions");
 const load=button("spotify-button",spotifyLoaded?"Cerrar reproductor":"Escuchar aquí en Spotify",()=>{
   stopSpeech();stopMusic();
   if(spotifyLoaded){stopSpotify();renderMoment();return}
   spotifyLoaded=true;renderMoment()
 });
 if(spotifyLoaded){
   const frame=element("iframe","spotify-frame");frame.id="spotify-player-frame";frame.title=current.title+" · Reproductor de Spotify";frame.src="https://open.spotify.com/embed/"+current.kind+"/"+current.id+"?utm_source=generator&theme=0";frame.width="100%";frame.height=current.kind==="playlist"?"380":"152";frame.allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";frame.setAttribute("allowfullscreen","");frame.loading="lazy";frame.referrerPolicy="strict-origin-when-cross-origin";host.append(frame)
 }else{const hint=element("div","spotify-placeholder");hint.append(element("span","spotify-play-symbol","▶"),paragraph("Activa el reproductor oficial para escuchar esta selección. No inicia música automáticamente."));host.append(hint)}
 controls.append(load,spotifyLink(current,"spotify-open","Abrir en Spotify"));
 player.append(host,controls,paragraph("Spotify reproduce sus propias grabaciones. Puede ofrecer solo una vista previa o requerir iniciar sesión; si el reproductor no carga, usa «Abrir en Spotify».","spotify-note"));
 cover.append(player);b.append(cover);
 const sub=element("div","spotify-library-head");sub.append(element("h3","","Canciones recomendadas"),paragraph("Selección complementaria del mismo intérprete; elige una canción o vuelve a la playlist completa."));
 b.append(sub);
 const list=element("div","spotify-track-list");
 SPOTIFY_REPERTOIRE.forEach((item,i)=>{
  const row=element("div","spotify-track"+(i===spotifySelection?" selected":""));
  const select=button("spotify-track-select","",()=>{stopSpeech();stopMusic();stopSpotify();spotifySelection=i;spotifyLoaded=true;renderMoment();$("spotify-player-panel")?.scrollIntoView({block:"nearest",behavior:"smooth"})});
  select.setAttribute("aria-pressed",String(i===spotifySelection));select.setAttribute("aria-label","Seleccionar "+item.title);
  const symbol=element("span","spotify-track-symbol",i===0?"♫":"▶");symbol.setAttribute("aria-hidden","true");
  const info=element("span","spotify-track-info");info.append(element("b","",item.title),element("small","",item.mood));
  select.append(symbol,info);const external=spotifyLink(item,"spotify-track-link","Spotify");external.setAttribute("aria-label","Abrir "+item.title+" en Spotify");row.append(select,external);list.append(row)
 });
 b.append(list);
}
function renderSongs(b){
 const modes=element("div","music-modes");modes.setAttribute("role","group");modes.setAttribute("aria-label","Elegir modalidad de cantos");
 [["spotify","♫ Villancicos en Spotify"],["instrumental","Instrumentales y letras"]].forEach(([key,label])=>{
  const tab=button("music-mode"+(musicMode===key?" active":""),label,()=>{if(musicMode===key)return;stopSpeech();stopMusic();stopSpotify();musicMode=key;renderMoment()});
  tab.setAttribute("aria-pressed",String(musicMode===key));modes.append(tab)
 });b.append(modes);
 if(musicMode==="spotify"){renderSpotify(b);return}
 renderInstrumentalSongs(b)
}
function renderInstrumentalSongs(b){
 b.append(paragraph("Canta libremente, escucha o acompaña en silencio. Los acompañamientos son instrumentales, con melodías históricas y composiciones nuevas; se repiten para las estrofas y se generan en el navegador.","text-small"));
 const filters=element("div","song-filters");["Todos","Alabanza","Villancicos"].forEach(category=>{const f=button("song-filter"+(songFilter===category?" active":""),category,()=>{stopMusic();songFilter=category;if(!visibleSongs().includes(song))song=visibleSongs()[0];renderMoment()});f.setAttribute("aria-pressed",String(songFilter===category));filters.append(f)});b.append(filters);
 const indices=visibleSongs(),list=element("div","song-list");indices.forEach(i=>{const s=SONGS[i],btn=button("song-option"+(song===i?" active":""),"",()=>selectSong(i));const box=element("div");box.append(element("b","",s.title),element("span","",s.category+" · Letra + melodía"));btn.append(element("div","music-note","♫"),box);btn.setAttribute("aria-pressed",String(i===song));list.append(btn)});b.append(list);
 const s=SONGS[song],panel=element("div","song-panel");panel.append(element("h3","",s.title),element("div","song-subtitle",s.subtitle));
 const player=element("div","player-row");const play=button("gold-btn play-btn","▶ Reproducir",()=>musicState?stopMusic():playSong());play.id="music-play";const timeline=element("div","time-line");const status=element("span","","0:00");status.id="played-time";const track=element("div","progress-track");const fill=element("span");fill.id="music-fill";fill.style.width="0%";track.append(fill);const duration=element("span","",fmtTime(songDuration(s)));duration.id="song-duration";timeline.append(status,track,duration);player.append(play,timeline);panel.append(player);
 const vol=element("label","volume-row","Volumen");const slider=element("input");slider.type="range";slider.min="0";slider.max="100";slider.value=String(volume);slider.setAttribute("aria-label","Volumen del acompañamiento");slider.oninput=()=>{volume=Number(slider.value);if(musicState)musicState.master.gain.setTargetAtTime(volume/100*.54,audioCtx.currentTime,.06);save()};vol.append(slider);panel.append(vol);
 const lyrics=element("div","song-lyrics");s.lyrics.forEach(t=>lyrics.append(paragraph(t)));panel.append(lyrics);
 const pos=indices.indexOf(song),ctr=element("div","song-controls"),prev=button("mini-btn","‹ Canto anterior",()=>selectSong(indices[pos-1])),next=button("mini-btn","Siguiente canto ›",()=>selectSong(indices[pos+1]));prev.disabled=pos===0;next.disabled=pos===indices.length-1;ctr.append(prev,next);panel.append(ctr);b.append(panel);
}
function fmtTime(t){return Math.floor(t/60)+":"+String(Math.floor(t%60)).padStart(2,"0")}
const noteFreqs={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
function pitch(note){const m=note.match(/^([A-G])([#b]?)([0-9])$/);if(!m)return 0;const midi=12*(+m[3]+1)+noteFreqs[m[1]]+(m[2]==="#"?1:m[2]==="b"?-1:0);return 440*Math.pow(2,(midi-69)/12)}
function melody(s){return s.notes.split(/\s+/).map(x=>{const [n,v]=x.split(":");return {f:pitch(n),duration:Number(v)*60/s.tempo}})}
function parseNotes(s){const n=melody(s),times=s.title==="Adeste fideles"?2:s.lyrics.length;return Array.from({length:times},()=>n).flat()}
function songDuration(s){return parseNotes(s).reduce((t,n)=>t+n.duration,0)}
function updatePlayer(elapsed,playing){const b=$("music-play"),f=$("music-fill"),t=$("played-time");if(!b||!f||!t)return;b.textContent=playing?"■ Detener":"▶ Reproducir";const current=SONGS[song],total=songDuration(current);f.style.width=Math.min(100,elapsed/total*100)+"%";t.textContent=fmtTime(elapsed);const verses=[...document.querySelectorAll(".song-lyrics p")],part=Math.min(verses.length-1,Math.floor(elapsed/total*verses.length));verses.forEach((v,i)=>v.classList.toggle("singing",playing&&i===part&&current.title!=="Adeste fideles"))}
async function playSong(){
 stopSpeech();if(musicState){stopMusic();return}
 const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio){notify("Este navegador no permite acompañamiento instrumental.");return}
 try{
  audioCtx=audioCtx||new Audio();const which=song;await audioCtx.resume();if(view!=="experience"||step!==SONG_STEP||musicMode!=="instrumental"||song!==which||musicState)return;
  const s=SONGS[which],notes=parseNotes(s),master=audioCtx.createGain();master.gain.value=volume/100*.54;master.connect(audioCtx.destination);const start=audioCtx.currentTime+.04,total=songDuration(s);let offset=0;
  const state={nodes:[],master,start,total,stopped:false,timer:null};musicState=state;
  notes.forEach(({f,duration})=>{if(f>0){const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type="sine";o.frequency.value=f;const t=start+offset;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.23,t+.018);g.gain.exponentialRampToValueAtTime(.0001,t+Math.max(.1,duration*.90));o.connect(g);g.connect(master);o.start(t);o.stop(t+Math.max(.11,duration*.96));state.nodes.push(o);
    const overtone=audioCtx.createOscillator(),g2=audioCtx.createGain();overtone.type="sine";overtone.frequency.value=f*2;g2.gain.setValueAtTime(.0001,t);g2.gain.exponentialRampToValueAtTime(.045,t+.013);g2.gain.exponentialRampToValueAtTime(.0001,t+Math.max(.07,duration*.50));overtone.connect(g2);g2.connect(master);overtone.start(t);overtone.stop(t+Math.max(.1,duration*.72));state.nodes.push(overtone);
   }offset+=duration;});
  // Warm sustained triads and gentle arpeggios for the new original worship songs.
  if(Array.isArray(s.chords)&&s.chords.length){
   const chords={C:["C3","E3","G3"],G:["G2","B2","D3"],Am:["A2","C3","E3"],F:["F2","A2","C3"]};
   const bar=4*60/s.tempo,count=Math.ceil(total/bar);
   for(let j=0;j<count;j++){
     const frequencies=chords[s.chords[j%s.chords.length]]||chords.C,begin=start+j*bar,len=Math.min(bar,total-j*bar);
     frequencies.forEach((n,k)=>{const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type="sine";o.frequency.value=pitch(n);const t=begin+k*.025;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.055,t+.18);g.gain.exponentialRampToValueAtTime(.0001,t+Math.max(.21,len-.04));o.connect(g);g.connect(master);o.start(t);o.stop(t+Math.max(.22,len));state.nodes.push(o)});
     for(let k=0;k<4;k++){const n=frequencies[k%3],o=audioCtx.createOscillator(),g=audioCtx.createGain(),t=begin+k*bar/4;if(t>=start+total)break;o.type="triangle";o.frequency.value=pitch(n)*2;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.045,t+.025);g.gain.exponentialRampToValueAtTime(.0001,t+.23);o.connect(g);g.connect(master);o.start(t);o.stop(t+.25);state.nodes.push(o)}
   }
  }
  updatePlayer(0,true);state.timer=setInterval(()=>{if(musicState!==state)return;const elapsed=Math.max(0,audioCtx.currentTime-start);if(elapsed>=total){stopMusic();updatePlayer(total,false)}else updatePlayer(elapsed,true)},120);
 }catch(e){stopMusic();notify("No fue posible iniciar el audio. Prueba de nuevo.")}
}
function readingText(){
 // Read only the content of the current moment, including the guide and communal responses.
 const visible=[...$("reading-body").querySelectorAll("p,blockquote,.chorus,cite")].map(e=>e.textContent.trim()).filter(Boolean);
 return MOMENTS[step].key==="songs"?"":visible.join(". ");
}
function speak(){
 if(!("speechSynthesis"in window))return;if(speechActive){stopSpeech();return}stopMusic();stopSilence(false);const text=readingText();if(!text)return;stopSpeech();
 // Chain short utterances for more reliable mobile text-to-speech.
 const chunks=(text.match(/[^.!?;]+[.!?;]*/g)||[text]).map(s=>s.trim()).filter(Boolean);const token=++speechToken;
 speechActive=true;$("read-aloud").classList.add("playing");$("read-aloud").innerHTML="■ <span>Detener</span>";$("read-aloud").setAttribute("aria-label","Detener lectura");let i=0;
 const next=()=>{if(token!==speechToken)return;if(i>=chunks.length){stopSpeech();return}const u=new SpeechSynthesisUtterance(chunks[i++]);u.lang="es-CO";u.rate=.85;const voices=speechSynthesis.getVoices();const v=voices.find(v=>v.lang.toLowerCase()==="es-co")||voices.find(v=>v.lang.startsWith("es"));if(v)u.voice=v;u.onend=next;u.onerror=e=>{if(token===speechToken){stopSpeech();if(e.error!=="canceled"&&e.error!=="interrupted")notify("La lectura de voz no está disponible en este dispositivo.")}};speechSynthesis.speak(u)};
 next();
}
function finishDay(){
 stopEverything();done.add(day);resume[day]=0;save();$("completion-title").textContent=done.size===9?"¡Novena completada!":"¡Día "+(day+1)+" completado!";
 $("completion-text").textContent=done.size===9?"Nueve días de oración, esperanza y amor. Que Jesús nazca en tu corazón. ¡Feliz Navidad de parte de SOLVEX!":"Has realizado "+done.size+" de 9 días. Que el Niño Jesús bendiga tu familia y tu hogar.";
 const actions=$("completion-actions");actions.replaceChildren(button("outline","Volver al calendario",chooseHome));if(day<8)actions.append(button("gold-btn","Comenzar día "+(day+2),()=>openDay(day+1,0)));const wa=$("share").cloneNode(true);wa.removeAttribute("id");wa.classList.remove("toolbar");wa.querySelector("span").textContent="Compartir novena por WhatsApp";actions.append(wa);setView("completion");
}
document.querySelectorAll("[data-home]").forEach(x=>x.addEventListener("click",chooseHome));document.querySelectorAll("[data-open]").forEach(x=>x.addEventListener("click",openDefault));document.querySelectorAll("[data-songs]").forEach(x=>x.addEventListener("click",goSongs));$("resume-today").onclick=()=>openDay(today);
$("day-back").onclick=()=>openDay(day-1);$("day-next").onclick=()=>openDay(day+1);
function advanceMoment(){const a=new Set(Array.isArray(passed[day])?passed[day]:[]);a.add(step);passed[day]=[...a];setStep(step+1)}
$("prev").onclick=()=>standaloneSongs?chooseHome():setStep(step-1);$("next").onclick=()=>standaloneSongs?openDay(day):step===LAST_STEP?finishDay():advanceMoment();$("read-aloud").onclick=speak;
$("font-less").onclick=()=>setFont(font-.1);$("font-more").onclick=()=>setFont(font+.1);$("moment-menu").onclick=()=>{const d=$("moment-drawer");d.hidden=!d.hidden;$("moment-menu").setAttribute("aria-expanded",String(!d.hidden))};
window.addEventListener("pagehide",stopEverything);
const q=new URLSearchParams(location.search),requested=Number(q.get("dia"));
setFont(font);renderHome();if(requested>=16&&requested<=24)openDay(requested-16);else if(location.hash==="#novena")openDay(today);else if(location.hash==="#cancionero")goSongs();
