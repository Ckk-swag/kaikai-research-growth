const KEY = "kaikai_research_growth_3_0";
const SETTINGS_KEY = "kaikai_research_growth_3_0_settings";
const TODAY = localDateKey(new Date());

let state = loadState();
let settings = loadSettings();
let currentView = "today";
let poolFilter = "all";
let searchQuery = "";

const priorityLabel = {today:"今天必须动", week:"本周推进", low:"有空再说"};
const quotes = [
  "科研也可以像薄荷一样，清醒地生长。",
  "把任务写小，行动就会变轻。",
  "今天推进一寸，明天就少一点雾。",
  "不要等状态来，状态常常藏在开始之后。",
  "你的成长不会喧哗，但会留下年轮。"
];

const $ = id => document.getElementById(id);

function localDateKey(date){
  const y = date.getFullYear();
  const m = String(date.getMonth()+1).padStart(2,"0");
  const d = String(date.getDate()).padStart(2,"0");
  return `${y}-${m}-${d}`;
}

function loadState(){
  const base = {tasks:[], daily:{}, archive:{}};
  try{return Object.assign(base, JSON.parse(localStorage.getItem(KEY) || "{}"));}catch(e){return base;}
}
function loadSettings(){
  const base = {apiUrl:"", username:"", pin:""};
  try{return Object.assign(base, JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}"));}catch(e){return base;}
}
function saveLocal(){
  localStorage.setItem(KEY, JSON.stringify(state));
  render();
}
function saveSettings(){
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  renderSyncStatus();
}
function ensureToday(){
  if(!state.daily[TODAY]){
    state.daily[TODAY] = {date:TODAY, focus:"", energy:"中", mood:"稳定", note:"", createdAt:new Date().toISOString()};
  }
}
function toast(msg){
  const node = $("toast");
  node.textContent = msg;
  node.classList.add("show");
  setTimeout(()=>node.classList.remove("show"),1800);
}
function apiConfigured(){
  return Boolean(settings.apiUrl && settings.username && settings.pin);
}
function apiBase(){
  return settings.apiUrl.replace(/\/$/,"");
}
async function apiFetch(path, options={}){
  if(!apiConfigured()) throw new Error("还没有配置云端 API、用户名或 PIN。");
  const headers = Object.assign({
    "Content-Type":"application/json",
    "X-User":settings.username,
    "X-PIN":settings.pin
  }, options.headers || {});
  const res = await fetch(apiBase()+path, {...options, headers});
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error || "请求失败");
  return data;
}

async function testConnection(){
  settings.apiUrl = $("apiUrlInput").value.trim();
  settings.username = $("usernameInput").value.trim();
  settings.pin = $("pinInput").value.trim();
  saveSettings();

  if(!settings.apiUrl){
    toast("请先填写后端 API 地址。");
    return;
  }

  try{
    const res = await fetch(apiBase()+"/api/health");
    const data = await res.json().catch(()=>({}));
    if(!res.ok || !data.ok){
      toast("服务器能访问，但健康检查失败。");
      renderSyncStatus(false);
      return;
    }
    toast("服务器连接正常。现在可以保存并登录。");
    renderSyncStatus(true);
  }catch(e){
    toast("连不上服务器：请检查 API 地址、服务器是否启动、手机是否同一网络。");
    renderSyncStatus(false);
  }
}
async function loginCloud(){
  settings.apiUrl = $("apiUrlInput").value.trim();
  settings.username = $("usernameInput").value.trim();
  settings.pin = $("pinInput").value.trim();
  if(!apiConfigured()){ toast("请填写 API 地址、用户名和 PIN。"); return; }
  saveSettings();
  try{
    await apiFetch("/api/login", {method:"POST", body:JSON.stringify({username:settings.username, pin:settings.pin})});
    toast("云端登录成功。");
    await pushCloud();
  }catch(e){
    toast("登录失败：" + e.message);
  }
}
async function pushCloud(){
  try{
    await apiFetch("/api/state", {method:"PUT", body:JSON.stringify({state})});
    toast("已推送到云端。");
    renderSyncStatus(true);
  }catch(e){
    toast("推送失败：" + e.message);
    renderSyncStatus(false);
  }
}
async function pullCloud(){
  try{
    const data = await apiFetch("/api/state", {method:"GET"});
    if(data.state){
      state = Object.assign({tasks:[], daily:{}, archive:{}}, data.state);
      localStorage.setItem(KEY, JSON.stringify(state));
      renderDailyInputs();
      render();
      toast("已从云端拉取。");
      renderSyncStatus(true);
    }
  }catch(e){
    let msg = e.message || "未知错误";
    if(msg.includes("Failed to fetch") || msg.includes("NetworkError")){
      msg = "网络连不上后端。常见原因：API地址填错、服务器没启动、手机填了 localhost、HTTPS网页访问HTTP接口被拦截。";
    }
    toast("拉取失败：" + msg);
    renderSyncStatus(false);
  }
}
async function syncCloud(){
  if(!apiConfigured()){ switchView("settings"); toast("先配置云端同步。"); return; }
  await pushCloud();
}
function renderSyncStatus(ok){
  const node = $("syncStatus");
  if(apiConfigured()){
    node.textContent = ok === false ? "云端异常" : "云端已配置";
    node.className = ok === false ? "sync-badge offline" : "sync-badge online";
  }else{
    node.textContent = "本地模式";
    node.className = "sync-badge offline";
  }
}

function addTask(textOverride, typeOverride, priorityOverride){
  const text = (textOverride || $("taskInput").value).trim();
  if(!text){ toast("先写一个具体动作，越小越好。"); return; }
  const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
  state.tasks.unshift({id,text,type:typeOverride || $("typeSelect").value,priority:priorityOverride || $("prioritySelect").value,done:false,createdDate:TODAY,createdAt:new Date().toISOString(),completedDate:null,completedAt:null});
  $("taskInput").value = "";
  saveLocal();
  toast("已加入今日成长计划。");
}
function toggleTask(id){
  state.tasks = state.tasks.map(t=>{
    if(t.id !== id) return t;
    const done = !t.done;
    return {...t, done, completedDate:done?TODAY:null, completedAt:done?new Date().toISOString():null};
  });
  saveLocal();
}
function deleteTask(id){
  state.tasks = state.tasks.filter(t=>t.id!==id);
  saveLocal();
  toast("已删除。");
}
function saveCheckin(){
  ensureToday();
  state.daily[TODAY].focus = $("focusInput").value.trim();
  state.daily[TODAY].energy = $("energySelect").value;
  state.daily[TODAY].mood = $("moodSelect").value;
  state.daily[TODAY].note = $("noteInput").value.trim();
  state.daily[TODAY].updatedAt = new Date().toISOString();
  saveLocal();
  toast("今日打卡已保存。");
}
function autoPlan(){
  [
    ["读一篇文献，整理3个可借鉴点","文献","today"],
    ["推进一个核心科研任务25分钟，只追求打开局面","论文","today"],
    ["记录今天最大的卡点，并写出下一步尝试","论文","week"]
  ].forEach(t=>addTask(t[0],t[1],t[2]));
}
function matchesSearch(t){
  const q = searchQuery.trim().toLowerCase();
  return !q || t.text.toLowerCase().includes(q) || t.type.toLowerCase().includes(q);
}
function sortTasks(a,b){
  if(a.done !== b.done) return Number(a.done)-Number(b.done);
  const weight = {today:0,week:1,low:2};
  return weight[a.priority]-weight[b.priority] || new Date(b.createdAt)-new Date(a.createdAt);
}
function todayTasks(){
  return state.tasks.filter(t=>!t.done && (t.createdDate===TODAY || t.priority==="today")).filter(matchesSearch).sort(sortTasks);
}
function poolTasks(){
  return state.tasks.filter(t=>{
    if(poolFilter==="all") return true;
    if(poolFilter==="done") return t.done;
    return t.priority===poolFilter && !t.done;
  }).filter(matchesSearch).sort(sortTasks);
}
function renderTaskList(node,tasks){
  if(!tasks.length){node.innerHTML='<div class="empty">这里暂时很安静。<br>写一个 15 分钟能启动的小动作吧。</div>';return;}
  node.innerHTML = tasks.map(t=>`
    <article class="task ${t.done?"done":""}">
      <button class="check" onclick="toggleTask('${t.id}')">${t.done?"✓":""}</button>
      <div>
        <div class="task-title">${escapeHTML(t.text)}</div>
        <div class="task-meta">
          <span class="badge">${escapeHTML(t.type)}</span>
          <span class="badge ${t.priority}">${priorityLabel[t.priority]}</span>
          <span>${t.createdDate} 创建</span>
          ${t.completedDate ? `<span>${t.completedDate} 完成</span>` : ""}
        </div>
      </div>
      <button class="delete" onclick="deleteTask('${t.id}')">删除</button>
    </article>`).join("");
}
function buildLocalReview(){
  ensureToday();
  const d = state.daily[TODAY];
  const done = state.tasks.filter(t=>t.completedDate===TODAY);
  const left = state.tasks.filter(t=>!t.done && (t.createdDate===TODAY || t.priority==="today"));
  return `【${TODAY} 开开的科研成长复盘】

一、今日主线
${d.focus || "未填写。"}

二、今日状态
精力：${d.energy || "中"}
状态：${d.mood || "稳定"}

三、今日完成
${done.length ? done.map((t,i)=>`${i+1}. ${t.text}（${t.type}）`).join("\n") : "暂无完成任务。"}

四、仍需推进
${left.length ? left.map((t,i)=>`${i+1}. ${t.text}（${priorityLabel[t.priority]}）`).join("\n") : "今日主线已基本清空。"}

五、记录与卡点
${d.note || "暂无记录。"}

六、明日建议
${buildAdvice()}

一句话总结：
今天不必完美，但只要有一件事被推进，科研这棵树就没有停止生长。`;
}
async function generateReview(){
  if(apiConfigured()){
    try{
      const data = await apiFetch("/api/ai/review", {method:"POST", body:JSON.stringify({state, date:TODAY})});
      $("reviewText").value = data.text || buildLocalReview();
      toast("AI 复盘已生成。");
      return;
    }catch(e){
      toast("AI 暂不可用，已改用本地模板。");
    }
  }
  $("reviewText").value = buildLocalReview();
  toast("本地复盘已生成。");
}
function saveReview(){
  const text = $("reviewText").value.trim();
  if(!text){toast("先生成或填写复盘内容。");return;}
  state.archive[TODAY] = {date:TODAY,text,savedAt:new Date().toISOString(),doneCount:state.tasks.filter(t=>t.completedDate===TODAY).length,totalToday:state.tasks.filter(t=>t.createdDate===TODAY || t.completedDate===TODAY).length};
  saveLocal();
  toast("已保存到成长档案。");
}
function buildAdvice(){
  const leftToday = state.tasks.filter(t=>!t.done && (t.priority==="today" || t.createdDate===TODAY)).length;
  const doneToday = state.tasks.filter(t=>t.completedDate===TODAY).length;
  const d = state.daily[TODAY] || {};
  if(d.energy==="低") return "精力偏低时，别硬刚大任务。只做一个最小动作：打开文档、写三行、跑一次检查。";
  if(leftToday>=4) return "今天任务偏多，建议只保留 3 个核心任务，其余移入本周。";
  if(doneToday===0) return "先完成一个 15 分钟任务，给大脑一个启动信号。";
  return "保持节奏。明天优先处理一个最影响进度的卡点。";
}
function saveArchiveToTextarea(date){
  $("reviewText").value = state.archive[date].text;
  switchView("review");
}
function renderArchive(){
  const keys = Object.keys(state.archive).sort().reverse();
  $("navArchive").textContent = keys.length;
  $("metricArchive").textContent = keys.length;
  const node = $("archiveList");
  if(!keys.length){node.innerHTML='<div class="empty">还没有归档。今晚保存一次复盘，这里就会长出第一片叶子。</div>';return;}
  node.innerHTML = keys.map(k=>`<div class="archive-item">
    <strong>${k} · 完成 ${state.archive[k].doneCount || 0} 项</strong>
    <p>${escapeHTML((state.archive[k].text || "").split("\n").find(Boolean) || "复盘记录").slice(0,90)}...</p>
    <button class="ghost full" onclick="saveArchiveToTextarea('${k}')">查看到复盘框</button>
  </div>`).join("");
}
function report(days){
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate()-days+1);
  const startKey = localDateKey(start), endKey = localDateKey(end);
  const tasks = state.tasks.filter(t=>(t.createdDate>=startKey && t.createdDate<=endKey) || (t.completedDate>=startKey && t.completedDate<=endKey));
  const done = tasks.filter(t=>t.done || (t.completedDate>=startKey && t.completedDate<=endKey));
  const byType = {};
  done.forEach(t=>byType[t.type]=(byType[t.type]||0)+1);
  const types = Object.entries(byType).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`${k} ${v} 项`).join("、") || "暂无";
  const unfinished = state.tasks.filter(t=>!t.done).slice(0,8);
  const archiveKeys = Object.keys(state.archive).filter(k=>k>=startKey && k<=endKey).sort();
  $("reportText").value = `【开开的科研成长${days===7?"周报":"月报"}】
周期：${startKey} 至 ${endKey}

一、完成概况
本周期共记录相关任务 ${tasks.length} 项，完成 ${done.length} 项。
主要投入方向：${types}。

二、代表性完成
${done.length ? done.slice(0,10).map((t,i)=>`${i+1}. ${t.text}（${t.type}）`).join("\n") : "暂无完成记录。"}

三、仍需推进
${unfinished.length ? unfinished.map((t,i)=>`${i+1}. ${t.text}（${priorityLabel[t.priority]}）`).join("\n") : "暂无未完成任务。"}

四、复盘归档
本周期保存复盘 ${archiveKeys.length} 天。
${archiveKeys.length ? archiveKeys.map(k=>`- ${k}：完成 ${state.archive[k].doneCount || 0} 项`).join("\n") : "暂无归档。"}

五、下阶段建议
1. 每天只保留 1 个主线任务 + 2 个辅助任务。
2. 把高频卡点整理成固定流程，比如文献速读模板、模型排错清单、组会汇报结构。
3. 周末用 20 分钟回看成长档案，把零散努力沉淀成方法。`;
  switchView("report");
  toast(days===7?"周报已生成。":"月报已生成。");
}
async function aiPolishReport(){
  const draft = $("reportText").value.trim();
  if(!draft){toast("先生成周报或月报。");return;}
  if(!apiConfigured()){toast("需要先连接云端后端。");switchView("settings");return;}
  try{
    const data = await apiFetch("/api/ai/polish", {method:"POST", body:JSON.stringify({text:draft})});
    $("reportText").value = data.text || draft;
    toast("AI 润色完成。");
  }catch(e){toast("AI 润色失败：" + e.message);}
}
function exportText(filename, content){
  const blob = new Blob([content], {type:"text/markdown;charset=utf-8"});
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;a.download = filename;document.body.appendChild(a);a.click();a.remove();URL.revokeObjectURL(url);
}
function exportAll(){
  const content = ["# 开开的科研成长计划 3.0 导出","","## 任务",...state.tasks.map(t=>`- [${t.done?"x":" "}] ${t.text} #${t.type} #${priorityLabel[t.priority]} 创建:${t.createdDate}${t.completedDate?" 完成:"+t.completedDate:""}`),"","## 成长档案",...Object.keys(state.archive).sort().map(k=>`\n### ${k}\n${state.archive[k].text}`)].join("\n");
  exportText(`开开的科研成长计划_3.0_${TODAY}.md`, content);
}
function exportArchive(){
  const content = Object.keys(state.archive).sort().map(k=>`# ${k}\n\n${state.archive[k].text}`).join("\n\n---\n\n");
  exportText(`开开的科研成长档案_${TODAY}.md`, content || "暂无归档。");
}
function clearLocal(){
  if(!confirm("确定清空本地数据吗？云端数据不会被自动删除。")) return;
  state = {tasks:[], daily:{}, archive:{}};
  ensureToday();
  localStorage.setItem(KEY, JSON.stringify(state));
  renderDailyInputs();
  render();
}
function logout(){
  settings = {apiUrl:"",username:"",pin:""};
  saveSettings();
  renderSettingsInputs();
  toast("已退出云端配置。");
}
function renderStats(){
  const todayAll = state.tasks.filter(t=>t.createdDate===TODAY || t.completedDate===TODAY || (!t.done && t.priority==="today"));
  const todayDone = state.tasks.filter(t=>t.completedDate===TODAY);
  const rate = todayAll.length ? Math.round(todayDone.length/todayAll.length*100) : 0;
  const weekStart = new Date(); weekStart.setDate(weekStart.getDate()-6);
  const weekStartKey = localDateKey(weekStart);
  const weekDone = state.tasks.filter(t=>t.completedDate && t.completedDate>=weekStartKey && t.completedDate<=TODAY).length;
  $("rateText").textContent = rate + "%"; $("barFill").style.width = rate + "%";
  $("metricToday").textContent = todayAll.filter(t=>!t.done).length;
  $("metricWeekDone").textContent = weekDone;
  $("navToday").textContent = todayTasks().length;
  $("navTasks").textContent = state.tasks.length;
  $("navDone").textContent = todayDone.length;
  $("growthHint").textContent = todayAll.length ? `今日已完成 ${todayDone.length}/${todayAll.length} 项。` : "先添加一个小任务，给今天点火。";
  $("streakText").textContent = calcStreak();
  $("adviceText").textContent = buildAdvice();
}
function calcStreak(){
  let streak=0; const d = new Date();
  for(let i=0;i<365;i++){
    const k = localDateKey(d);
    const has = state.tasks.some(t=>t.completedDate===k) || state.archive[k];
    if(has){streak++;d.setDate(d.getDate()-1);} else break;
  }
  return streak;
}
function renderDailyInputs(){
  ensureToday();
  const d = state.daily[TODAY];
  $("focusInput").value = d.focus || "";
  $("energySelect").value = d.energy || "中";
  $("moodSelect").value = d.mood || "稳定";
  $("noteInput").value = d.note || "";
}
function renderSettingsInputs(){
  $("apiUrlInput").value = settings.apiUrl || "";
  $("usernameInput").value = settings.username || "";
  $("pinInput").value = settings.pin || "";
}
function render(){
  $("todayText").textContent = new Date().toLocaleDateString("zh-CN",{month:"long",day:"numeric",weekday:"long"});
  $("dailyQuote").textContent = quotes[new Date().getDate()%quotes.length];
  renderTaskList($("todayList"), todayTasks());
  renderTaskList($("taskPoolList"), poolTasks());
  renderStats();
  renderArchive();
  renderSyncStatus();
}
function switchView(view){
  currentView = view;
  document.querySelectorAll(".view").forEach(v=>v.classList.add("hidden"));
  $(`view-${view}`).classList.remove("hidden");
  document.querySelectorAll(".nav-btn").forEach(btn=>btn.classList.toggle("active", btn.dataset.view===view));
}
function escapeHTML(str){
  return String(str).replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[ch]));
}
function bind(){
  $("addBtn").addEventListener("click",()=>addTask());
  $("taskInput").addEventListener("keydown",e=>{if(e.key==="Enter") addTask();});
  $("searchInput").addEventListener("input",e=>{searchQuery=e.target.value;render();});
  $("autoPlanBtn").addEventListener("click",autoPlan);
  $("saveCheckinBtn").addEventListener("click",saveCheckin);
  $("generateReviewBtn").addEventListener("click",generateReview);
  $("saveReviewBtn").addEventListener("click",saveReview);
  $("weekReportBtn").addEventListener("click",()=>report(7));
  $("monthReportBtn").addEventListener("click",()=>report(30));
  $("aiReportBtn").addEventListener("click",aiPolishReport);
  $("exportAllBtn").addEventListener("click",exportAll);
  $("exportArchiveBtn").addEventListener("click",exportArchive);
  $("clearBtn").addEventListener("click",clearLocal);
  $("syncBtn").addEventListener("click",syncCloud);
  $("openSettingsBtn").addEventListener("click",()=>switchView("settings"));
  $("testConnectionBtn").addEventListener("click",testConnection);
  $("saveSettingsBtn").addEventListener("click",loginCloud);
  $("pullBtn").addEventListener("click",pullCloud);
  $("pushBtn").addEventListener("click",pushCloud);
  $("logoutBtn").addEventListener("click",logout);
  document.querySelectorAll(".nav-btn").forEach(btn=>btn.addEventListener("click",()=>switchView(btn.dataset.view)));
  document.querySelectorAll(".filter-btn").forEach(btn=>btn.addEventListener("click",()=>{poolFilter=btn.dataset.filter;render();}));
  document.querySelectorAll(".quick button").forEach(btn=>btn.addEventListener("click",()=>{$("taskInput").value=btn.dataset.template;$("typeSelect").value=btn.dataset.type || "论文";$("prioritySelect").value="today";$("taskInput").focus();}));
}
function init(){
  ensureToday();
  if(state.tasks.length===0){
    state.tasks = [
      {id:"demo-1",text:"确定今天最重要的科研主线，并拆成一个15分钟动作",type:"论文",priority:"today",done:false,createdDate:TODAY,createdAt:new Date().toISOString(),completedDate:null,completedAt:null},
      {id:"demo-2",text:"整理组会汇报：完成、卡点、下周计划各写三行",type:"组会",priority:"week",done:false,createdDate:TODAY,createdAt:new Date().toISOString(),completedDate:null,completedAt:null}
    ];
  }
  bind();
  renderDailyInputs();
  renderSettingsInputs();
  saveLocal();
  if("serviceWorker" in navigator){
    navigator.serviceWorker.register("./service-worker.js").catch(()=>{});
  }
}
init();
