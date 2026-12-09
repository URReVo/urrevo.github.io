(function(root){
"use strict";

/* ---------- Bowling scoring (pure, testable) ---------- */

function sum(list){var t=0;for(var i=0;i<list.length;i++)t+=list[i];return t;}

function frame10Complete(r){return r.length===3||(r.length===2&&r[0]+r[1]<10);}

function splitFrames(rolls){
  var frames=[],i=0;
  for(var f=0;f<10&&i<rolls.length;f++){
    var fr={start:i,rolls:[]};
    if(f<9){
      fr.rolls.push(rolls[i]);
      if(rolls[i]===10){i+=1;}
      else{if(i+1<rolls.length)fr.rolls.push(rolls[i+1]);i+=2;}
    }else{
      fr.rolls=rolls.slice(i,i+3);i+=3;
    }
    frames.push(fr);
  }
  return frames;
}

function mark(value){return value===0?"-":String(value);}

function frameMarks(f,r){
  if(f<9){
    if(r[0]===10)return ["","X"];
    var a=r.length>0?mark(r[0]):"";
    var b=r.length>1?(r[0]+r[1]===10?"/":mark(r[1])):"";
    return [a,b];
  }
  var m=["","",""];
  if(r.length>0)m[0]=r[0]===10?"X":mark(r[0]);
  if(r.length>1){
    if(r[0]===10)m[1]=r[1]===10?"X":mark(r[1]);
    else m[1]=r[0]+r[1]===10?"/":mark(r[1]);
  }
  if(r.length>2){
    if(r[0]===10&&r[1]!==10)m[2]=r[1]+r[2]===10?"/":mark(r[2]);
    else m[2]=r[2]===10?"X":mark(r[2]);
  }
  return m;
}

function analyze(rolls){
  var raw=splitFrames(rolls),frames=[],cum=0;
  for(var f=0;f<raw.length;f++){
    var r=raw[f].rolls,complete,final,bonus=0;
    if(f<9){
      var bonusNeeded=0;
      if(r[0]===10){complete=true;bonusNeeded=2;}
      else{complete=r.length===2;if(complete&&r[0]+r[1]===10)bonusNeeded=1;}
      var after=rolls.slice(raw[f].start+r.length,raw[f].start+r.length+bonusNeeded);
      bonus=sum(after);
      final=complete&&after.length===bonusNeeded;
    }else{
      complete=frame10Complete(r);final=complete;
    }
    cum+=sum(r)+bonus;
    var marks=frameMarks(f,r);
    frames.push({index:f,rolls:r.slice(),marks:marks,complete:complete,final:final,cum:cum});
  }
  var done=frames.length===10&&frames[9].complete;
  var strikes=0,spares=0;
  frames.forEach(function(fr){fr.marks.forEach(function(m){if(m==="X")strikes++;else if(m==="/")spares++;});});
  return {frames:frames,total:cum,done:done,completedFrames:frames.filter(function(x){return x.complete;}).length,strikes:strikes,spares:spares};
}

/* Pins standing for the next roll (10 = fresh rack). */
function pinsStanding(rolls){
  var a=analyze(rolls);
  if(a.done)return 0;
  var last=a.frames[a.frames.length-1];
  if(!last||last.complete)return 10;
  var r=last.rolls;
  if(last.index<9)return 10-r[0];
  if(r.length===1)return r[0]===10?10:10-r[0];
  if(r[0]===10)return r[1]===10?10:10-r[1];
  return 10;
}

/* Where the next roll lands: frame index (0–9) and roll number in that frame (0–2). */
function nextPosition(rolls){
  var a=analyze(rolls);
  if(a.done)return null;
  var last=a.frames[a.frames.length-1];
  if(!last||last.complete)return {frame:a.frames.length,roll:0};
  return {frame:last.index,roll:last.rolls.length};
}

function canRoll(rolls,pins){
  if(typeof pins!=="number"||pins<0||pins>10||Math.floor(pins)!==pins)return false;
  if(analyze(rolls).done)return false;
  return pins<=pinsStanding(rolls);
}

function maxPossible(rolls){
  var sim=rolls.slice(),guard=0;
  while(!analyze(sim).done&&guard++<30)sim.push(pinsStanding(sim));
  return analyze(sim).total;
}

var Score={analyze:analyze,pinsStanding:pinsStanding,nextPosition:nextPosition,canRoll:canRoll,maxPossible:maxPossible,frameMarks:frameMarks};
if(typeof module!=="undefined"&&module.exports){module.exports=Score;return;}
root.BowlingScore=Score;
if(typeof document==="undefined")return;

/* ---------- UI ---------- */

var PREFIX="imposterGames.prototype.game.bowling.";
var STORAGE_PLAYERS=PREFIX+"players.v1";
var STORAGE_GAME=PREFIX+"game.v1";
var MIN_PLAYERS=1,MAX_PLAYERS=8;
var avatarPool=["🎳","😎","🦊","🐼","🐸","🦁","🐙","🦄","🤠","👻","🤖","🥷"];

var count=2,savedNames=[],avatars=[];
var game=null; /* {players:[{name,avatar,rolls:[]}],history:[playerIndex],startedAt} */
var audioCtx=null,flashTimer=null;

function byId(id){return document.getElementById(id);}
function get(key,fallback){try{var v=localStorage.getItem(key);return v?JSON.parse(v):fallback;}catch(e){return fallback;}}
function set(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch(e){}}
function remove(key){try{localStorage.removeItem(key);}catch(e){}}
function clean(v){return String(v==null?"":v).trim().slice(0,24);}

function prefs(){
  try{if(root.CIAppState&&root.CIAppState.getPreferences)return root.CIAppState.getPreferences();}catch(e){}
  return {sound:true,haptics:true,animations:true};
}
function tone(freq,duration,delay){
  if(prefs().sound===false)return;
  try{
    var Ctx=root.AudioContext||root.webkitAudioContext;if(!Ctx)return;
    if(!audioCtx)audioCtx=new Ctx();
    if(audioCtx.state==="suspended")audioCtx.resume();
    var t=audioCtx.currentTime+(delay||0),o=audioCtx.createOscillator(),g=audioCtx.createGain();
    o.type="triangle";o.frequency.setValueAtTime(freq,t);
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.09,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+duration);
    o.connect(g);g.connect(audioCtx.destination);o.start(t);o.stop(t+duration+.02);
  }catch(e){}
}
function pulse(ms){if(prefs().haptics===false)return;try{if(navigator.vibrate)navigator.vibrate(ms);}catch(e){}}

function show(id){
  ["setup","play","final"].forEach(function(s){byId(s).classList.toggle("hidden",s!==id);});
  document.body.classList.toggle("game-active",id!=="setup");
  try{window.scrollTo(0,0);}catch(e){}
}

/* --- setup --- */

function loadPlayers(){
  var saved=get(STORAGE_PLAYERS,null);
  if(saved&&Array.isArray(saved.players)&&saved.players.length){
    savedNames=saved.players.map(function(p){return clean(p.name);});
    avatars=saved.players.map(function(p,i){return p.avatar||avatarPool[i%avatarPool.length];});
    count=Math.max(MIN_PLAYERS,Math.min(MAX_PLAYERS,saved.players.length));
  }
}
function savePlayers(){
  var nodes=byId("names").querySelectorAll("input"),list=[];
  for(var i=0;i<count;i++){list.push({name:clean(nodes[i]&&nodes[i].value)||("Spieler "+(i+1)),avatar:avatars[i]});}
  savedNames=list.map(function(p){return p.name;});
  set(STORAGE_PLAYERS,{players:list});
}
function renderPlayers(){
  var box=byId("names");box.innerHTML="";
  while(savedNames.length<count)savedNames.push("Spieler "+(savedNames.length+1));
  while(avatars.length<count)avatars.push(avatarPool[avatars.length%avatarPool.length]);
  savedNames=savedNames.slice(0,count);avatars=avatars.slice(0,count);
  for(let i=0;i<count;i++){
    var row=document.createElement("div");row.className="playerRow";
    var av=document.createElement("button");av.type="button";av.className="playerAvatarButton";av.textContent=avatars[i];
    av.setAttribute("aria-label","Avatar wechseln");
    av.addEventListener("click",function(){var pos=avatarPool.indexOf(avatars[i]);avatars[i]=avatarPool[(pos+1)%avatarPool.length];this.textContent=avatars[i];savePlayers();tone(510,.04);});
    var input=document.createElement("input");input.type="text";input.className="playerInput";input.autocomplete="off";input.maxLength=24;
    input.value=savedNames[i];input.placeholder="Spieler "+(i+1);
    input.addEventListener("blur",savePlayers);
    row.append(av,input);box.appendChild(row);
  }
  byId("minus").disabled=count<=MIN_PLAYERS;
  byId("plus").disabled=count>=MAX_PLAYERS;
}
function renderResume(){
  var box=byId("resumeBox"),has=!!(game&&!isGameOver());
  box.classList.toggle("hidden",!has);
  if(has){
    var pos=currentTurn();
    byId("resumeText").textContent=game.players.length+" Spieler · Frame "+(pos?pos.frame+1:10)+" von 10";
  }
}
function collectPlayers(){
  var nodes=byId("names").querySelectorAll("input"),seen={},players=[];
  for(var i=0;i<count;i++){
    var name=clean(nodes[i]&&nodes[i].value);
    if(!name)return {ok:false,message:"Bitte für jeden Spieler einen Namen eintragen."};
    var key=name.toLocaleLowerCase("de-DE");
    if(seen[key])return {ok:false,message:"Jeder Spieler braucht einen anderen Namen."};
    seen[key]=true;
    players.push({name:name,avatar:avatars[i],rolls:[]});
  }
  savePlayers();
  return {ok:true,players:players};
}
function startGame(players){
  game={players:players,history:[],startedAt:new Date().toISOString()};
  saveGame();
  tone(523,.08);tone(784,.12,.08);pulse(10);
  show("play");renderPlay(true);
}

/* --- game state --- */

function saveGame(){if(game)set(STORAGE_GAME,game);else remove(STORAGE_GAME);}
function loadGame(){
  var g=get(STORAGE_GAME,null);
  if(!g||!Array.isArray(g.players)||!g.players.length)return null;
  var ok=g.players.every(function(p){
    if(!p||!Array.isArray(p.rolls))return false;
    var rolls=[];
    for(var i=0;i<p.rolls.length;i++){if(!canRoll(rolls,p.rolls[i]))return false;rolls.push(p.rolls[i]);}
    return true;
  });
  if(!ok)return null;
  if(!Array.isArray(g.history))g.history=[];
  return g;
}
function isGameOver(){return !!game&&game.players.every(function(p){return analyze(p.rolls).done;});}
/* Classic order: everyone bowls frame 1, then everyone bowls frame 2, … */
function currentPlayerIndex(){
  var best=-1,bestFrames=99;
  game.players.forEach(function(p,i){
    var a=analyze(p.rolls);
    if(a.done)return;
    if(a.completedFrames<bestFrames){bestFrames=a.completedFrames;best=i;}
  });
  return best;
}
function currentTurn(){
  var i=currentPlayerIndex();if(i<0)return null;
  var pos=nextPosition(game.players[i].rolls);
  return {player:i,frame:pos.frame,roll:pos.roll};
}

/* --- play --- */

function frameCell(fr,f,isCurrent){
  var cell=document.createElement("div");
  cell.className="bowlFrame"+(f===9?" tenth":"")+(isCurrent?" current":"");
  var no=document.createElement("div");no.className="bowlFrameNo";no.textContent=f+1;
  var marks=document.createElement("div");marks.className="bowlMarks";
  var list=fr?fr.marks:(f===9?["","",""]:["",""]);
  list.forEach(function(m){
    var s=document.createElement("span");s.textContent=m;
    if(m==="X")s.className="strike";else if(m==="/")s.className="spare";
    marks.appendChild(s);
  });
  var cum=document.createElement("div");cum.className="bowlCum";
  if(fr&&fr.rolls.length){cum.textContent=fr.cum;if(!fr.final)cum.classList.add("pending");}
  cell.append(no,marks,cum);
  return cell;
}
function playerCard(p,i,turn){
  var a=analyze(p.rolls),active=turn&&turn.player===i;
  var card=document.createElement("div");
  card.className="bowlCard"+(active?" active":"")+(a.done?" done":"");
  card.dataset.player=i;
  var head=document.createElement("div");head.className="bowlCardHead";
  var who=document.createElement("div");who.className="bowlWho";
  var av=document.createElement("span");av.className="bowlAvatar";av.textContent=p.avatar||"🎳";
  var nm=document.createElement("strong");nm.textContent=p.name;
  who.append(av,nm);
  var score=document.createElement("div");score.className="bowlScore";
  var total=document.createElement("strong");total.textContent=a.total;
  var sub=document.createElement("small");
  sub.textContent=a.done?"fertig":"max. "+maxPossible(p.rolls);
  score.append(total,sub);
  head.append(who,score);
  var frames=document.createElement("div");frames.className="bowlFrames";
  for(var f=0;f<10;f++)frames.appendChild(frameCell(a.frames[f],f,active&&turn.frame===f));
  card.append(head,frames);
  return card;
}
function renderBoard(turn){
  var board=byId("board");board.innerHTML="";
  game.players.forEach(function(p,i){board.appendChild(playerCard(p,i,turn));});
}
function renderKeypad(turn){
  var standing=turn?pinsStanding(game.players[turn.player].rolls):0;
  byId("keypad").querySelectorAll("button[data-pins]").forEach(function(b){
    var v=b.dataset.pins;
    if(v==="X")b.disabled=standing!==10;
    else if(v==="/")b.disabled=standing===10||standing===0;
    else b.disabled=Number(v)>standing||(standing===10&&Number(v)===10);
  });
  byId("undo").disabled=!game.history.length;
}
function renderPlay(scrollActive){
  var turn=currentTurn();
  if(!turn){showFinal();return;}
  var p=game.players[turn.player];
  byId("turnAvatar").textContent=p.avatar||"🎳";
  byId("turnName").textContent=p.name;
  byId("turnInfo").textContent="Frame "+(turn.frame+1)+" · Wurf "+(turn.roll+1)+" · "+pinsStanding(p.rolls)+" Pins stehen";
  renderBoard(turn);
  renderKeypad(turn);
  if(scrollActive){
    var el=byId("board").querySelector(".bowlCard.active");
    if(el&&el.scrollIntoView)try{el.scrollIntoView({block:"nearest",behavior:"smooth"});}catch(e){el.scrollIntoView();}
  }
}
function flash(text,kind){
  var el=byId("flash");
  el.textContent=text;el.className="bowlFlash show "+(kind||"");
  clearTimeout(flashTimer);
  flashTimer=setTimeout(function(){el.className="bowlFlash";},1100);
}
function strikeStreak(rolls){
  var a=analyze(rolls),n=0;
  for(var f=a.frames.length-1;f>=0;f--){
    var m=a.frames[f].marks,xs=m.filter(function(x){return x==="X";}).length;
    if(f===9){if(!xs)break;n+=xs;if(xs<m.filter(Boolean).length)break;}
    else{if(m[1]!=="X")break;n++;}
  }
  return n;
}
function roll(input){
  var turn=currentTurn();if(!turn)return;
  var p=game.players[turn.player],standing=pinsStanding(p.rolls),pins;
  if(input==="X")pins=10;
  else if(input==="/")pins=standing;
  else pins=Number(input);
  if(!canRoll(p.rolls,pins))return;
  var freshRack=standing===10;
  p.rolls.push(pins);
  game.history.push(turn.player);
  saveGame();
  if(freshRack&&pins===10){
    var streak=strikeStreak(p.rolls);
    if(streak>=2){duoCelebration(streak,p.name);}
    else{flash("STRIKE!","strike");tone(660,.08);tone(880,.08,.08);tone(1175,.16,.16);pulse([12,40,18]);}
  }else if(!freshRack&&pins===standing&&pins>0){
    flash("SPARE!","spare");tone(587,.08);tone(880,.14,.08);pulse(14);
  }else if(pins===0){
    flash("Gutter","gutter");tone(220,.12);pulse(6);
  }else{
    tone(440+pins*22,.06);pulse(6);
  }
  var next=currentTurn();
  renderPlay(!next||next.player!==turn.player);
}
function undo(){
  if(!game||!game.history.length)return;
  var i=game.history.pop();
  game.players[i].rolls.pop();
  saveGame();tone(330,.06);pulse(5);
  show("play");renderPlay(true);
}

/* --- double-strike celebration with the duo photo --- */

var duoTimer=null;
function duoCelebration(streak,name){
  var fx=byId("duoFx");if(!fx)return;
  byId("duoTitle").textContent=streak===2?"DOUBLE!":streak===3?"TURKEY! 🦃":streak+"-BAGGER!";
  byId("duoSub").textContent=name+" · "+streak+" Strikes in Folge";
  var sparks=byId("duoSparks");sparks.innerHTML="";
  var colors=["#ff7a59","#ffd166","#9fd8ff","#ff5fa2","#ffffff","#7cf2b5"];
  var reduced=prefs().animations===false||(root.matchMedia&&root.matchMedia("(prefers-reduced-motion: reduce)").matches);
  if(!reduced){
    for(var i=0;i<46;i++){
      var sp=document.createElement("i"),a=Math.random()*Math.PI*2,d=140+Math.random()*260;
      sp.style.setProperty("--x",(Math.cos(a)*d).toFixed(0)+"px");
      sp.style.setProperty("--y",(Math.sin(a)*d).toFixed(0)+"px");
      sp.style.setProperty("--r",(Math.random()*720-360).toFixed(0)+"deg");
      sp.style.setProperty("--d",(Math.random()*.25).toFixed(2)+"s");
      sp.style.background=colors[i%colors.length];
      if(i%3===0)sp.className="round";
      sparks.appendChild(sp);
    }
  }
  fx.classList.remove("show");void fx.offsetWidth;fx.classList.add("show");
  fx.setAttribute("aria-hidden","false");
  tone(523,.09);tone(659,.09,.09);tone(784,.09,.18);tone(1047,.12,.27);tone(1319,.28,.38);
  pulse([20,40,20,40,60]);
  clearTimeout(duoTimer);duoTimer=setTimeout(hideDuo,2600);
}
function hideDuo(){
  var fx=byId("duoFx");if(!fx)return;
  clearTimeout(duoTimer);fx.classList.remove("show");fx.setAttribute("aria-hidden","true");
}

/* --- final --- */

function showFinal(){
  var ranked=game.players.map(function(p,i){var a=analyze(p.rolls);return {p:p,a:a,i:i};})
    .sort(function(x,y){return y.a.total-x.a.total||x.i-y.i;});
  var box=byId("ranking");box.innerHTML="";
  var medals=["🥇","🥈","🥉"],place=0,prev=null;
  ranked.forEach(function(r,idx){
    if(prev===null||r.a.total!==prev)place=idx;
    prev=r.a.total;
    var row=document.createElement("div");row.className="bowlRankRow"+(place===0?" winner":"");
    var pos=document.createElement("span");pos.className="bowlRankPos";pos.textContent=medals[place]||(place+1)+".";
    var who=document.createElement("div");who.className="bowlRankWho";
    var nm=document.createElement("strong");nm.textContent=(r.p.avatar||"")+" "+r.p.name;
    var st=document.createElement("small");st.textContent=r.a.strikes+(r.a.strikes===1?" Strike":" Strikes")+" · "+r.a.spares+(r.a.spares===1?" Spare":" Spares");
    who.append(nm,st);
    var sc=document.createElement("strong");sc.className="bowlRankScore";sc.textContent=r.a.total;
    row.append(pos,who,sc);box.appendChild(row);
  });
  var winners=ranked.filter(function(r){return r.a.total===ranked[0].a.total;});
  byId("finalTitle").textContent=winners.length>1?"Unentschieden!":winners[0].p.name+" gewinnt!";
  var fb=byId("finalBoard");fb.innerHTML="";
  game.players.forEach(function(p,i){fb.appendChild(playerCard(p,i,null));});
  show("final");
  tone(523,.1);tone(659,.1,.1);tone(784,.1,.2);tone(1047,.22,.3);pulse([15,50,15,50,25]);
}

/* --- wiring --- */

function init(){
  loadPlayers();
  game=loadGame();
  renderPlayers();renderResume();
  byId("plus").addEventListener("click",function(){savePlayers();if(count<MAX_PLAYERS){count++;renderPlayers();tone(560,.04);}});
  byId("minus").addEventListener("click",function(){savePlayers();if(count>MIN_PLAYERS){count--;renderPlayers();tone(420,.04);}});
  byId("start").addEventListener("click",function(){
    var res=collectPlayers();
    if(!res.ok){byId("error").textContent=res.message;return;}
    byId("error").textContent="";
    startGame(res.players);
  });
  byId("resume").addEventListener("click",function(){if(game){show("play");renderPlay(true);}});
  byId("keypad").addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest("button[data-pins]");
    if(b&&!b.disabled)roll(b.dataset.pins);
  });
  byId("undo").addEventListener("click",undo);
  byId("duoFx").addEventListener("click",hideDuo);
  byId("finalUndo").addEventListener("click",undo);
  byId("leaveGame").addEventListener("click",function(){renderPlayers();renderResume();show("setup");});
  byId("again").addEventListener("click",function(){
    startGame(game.players.map(function(p){return {name:p.name,avatar:p.avatar,rolls:[]};}));
  });
  byId("changePlayers").addEventListener("click",function(){
    game=null;saveGame();renderPlayers();renderResume();show("setup");
  });
  if(game&&isGameOver()){showFinal();}
  else show("setup");
  document.body.classList.remove("booting");
  document.body.removeAttribute("aria-busy");
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();

})(typeof window!=="undefined"?window:globalThis);
