let port=null,requestId=0,activeRequests=new Map();
let lastThreads=null, lastHash=null;
let logHistory = [];

function addLog(text) {
  const time = new Date().toLocaleTimeString();
  const formatted = `[${time}] ${text}`;
  logHistory.push(formatted);
  if (logHistory.length > 500) logHistory.shift();
  chrome.runtime.sendMessage({ type: 'new_log', text: formatted }).catch(() => {});
}

function connectNative(){
  if(port)return port;
  try{
    port=chrome.runtime.connectNative('com.chess.helper.bridge');
  }catch(e){
    console.error('connectNative',e);
    addLog('❌ Native connect failed: '+e.message);
    port=null;
    return null;
  }
  port.onMessage.addListener(m=>{
    if(m.type==='result'&&m.id!=null){
      const r=activeRequests.get(m.id);
      if(r){
        activeRequests.delete(m.id);
        r(m);
      }
    } else if(m.type==='log'){
      addLog(m.text);
    }
  });
  port.onDisconnect.addListener(()=>{
    const e=chrome.runtime.lastError;
    if(e){
      console.warn('native disconnect',e.message);
      addLog('⚠️ Native disconnect: '+e.message);
    }
    port=null;
    lastThreads=null; lastHash=null;   // a new bridge process starts with defaults: always re-send settings
    const err={error:'Native disconnected'};
    for(const r of activeRequests.values())r(err);
    activeRequests.clear();
  });
  syncConfig();   // settings go out right away, before the first search (no double engine start)
  return port;
}

function supersede(){
  if(activeRequests.size===0)return;
  for(const r of activeRequests.values())r({superseded:true});
  activeRequests.clear();
}

function askNative(p){
  const pt=connectNative();
  if(!pt)return Promise.resolve({error:'No native port'});
  if(p.type==='ponder'||p.type==='stop'||p.type==='config'){
    try{
      pt.postMessage(p);
      return Promise.resolve({ok:true});
    }catch(e){
      return Promise.resolve({error:'Failed: '+e.message});
    }
  }
  if(p.type==='analyze'||p.type==='analyzeMultiPV'||p.type==='ponderhit')supersede();
  return new Promise(res=>{
    const id=++requestId;
    const t=setTimeout(()=>{
      if(activeRequests.delete(id))res({error:'Engine timeout'});
    },(p.movetime||1000)+8000);
    activeRequests.set(id,r=>{
      clearTimeout(t);
      res(r);
    });
    try{
      pt.postMessage({...p,id});
    }catch(e){
      activeRequests.delete(id);
      clearTimeout(t);
      res({error:'Failed: '+e.message});
    }
  });
}

function syncConfig(){
  chrome.storage.local.get(['threads','hash'],v=>{
    const t = v.threads||1, h = v.hash||64;
    if(port && (lastThreads!==t || lastHash!==h)){
      try{ port.postMessage({type:'config',threads:t,hash:h}); lastThreads=t; lastHash=h; }catch(e){ addLog('❌ config send failed: '+e.message); }
    }
  });
}

chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&(changes.threads||changes.hash))syncConfig();
});

if (chrome.commands) {
  chrome.commands.onCommand.addListener((command) => {
    if (command === "suggest_now") {
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) chrome.tabs.sendMessage(tabs[0].id, { type: 'suggest-now' }, () => void chrome.runtime.lastError);
      });
    }
  });
}

chrome.runtime.onMessage.addListener((m,s,send)=>{
  if(!m||!m.type)return;
  if(m.type==='get_logs'){send({logs:logHistory});return false;}
  if(m.type==='clear_logs'){logHistory=[];return false;}
  if(m.type==='log'){addLog(m.text);return false;}
  if(m.type==='bg:keepalive'){const pt=connectNative();send({ok:!!pt});return false;}
  if(m.type==='bg:warmup'){connectNative();askNative({type:'ping'}).then(r=>send(r&&!r.error?{ready:true}:{ready:false,error:r&&r.error}));return true;}
  if(m.type==='bg:ponder'){askNative({type:'ponder',fen:m.fen,move:m.move,movetime:m.movetime}).then(r=>send(r||{ok:true}));return true;}
  if(m.type==='bg:analyze'){askNative({type:'analyze',fen:m.fen,movetime:m.movetime}).then(r=>send(r||{error:'No response'}));return true;}
  if(m.type==='bg:ponderhit'){askNative({type:'ponderhit',movetime:m.movetime}).then(r=>send(r||{error:'No response'}));return true;}
  if(m.type==='bg:analyzeMultiPV'){askNative({type:'analyzeMultiPV',fen:m.fen,multipv:m.multipv,movetime:m.movetime}).then(r=>send(r||{error:'No response'}));return true;}
  if(m.type==='bg:status'){if(!port){send({ready:false});return false;}askNative({type:'ping'}).then(r=>send({ready:r&&r.ready}));return true;}
});
