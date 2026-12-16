// 教材已隨狀態下載，依實際選項核對同音字。無法唯一判斷時交回伺服器。
function kanaSolution(q, lessons) {
  const pairs = new Map(lessons.filter(l => l.origins || l.tip).flatMap(l => l.pairs));
  if (q.text.includes("（　）")) {
    const line = q.text.split("　空格")[0];
    for (const script of [0,1]) {
      const chars = lessons.slice(0,46).map(l => l.pairs[script][0]).join("");
      const answer = q.options.find(o => chars.includes(line.replace("（　）", o)));
      if (answer) return answer;
    }
  }
  const key = q.text.split(" 的")[0];
  if (pairs.has(key) && q.options.includes(pairs.get(key))) return pairs.get(key);
  const matches = q.options.filter(o => pairs.get(o) === key);
  return matches.length === 1 ? matches[0] : null;
}

function previewKana(data) {
  const t = S.kanaTest;
  if (!t || data.id !== t.q.id) return false;
  if (pendingKana.length) data.prior = pendingKana.slice();
  const answer = t.preview?.[0]?.id === data.id && kanaSolution(t.q,S.lessons);
  if (!answer) return false;
  const correct = data.answer === answer;
  const msg = correct ? "答對了！" : "正解是 " + answer;
  if (!t.preview[1]) {
    const choices = document.querySelector(".kana-challenge-content .choices");
    const score = t.score + Number(correct);
    const count = document.querySelector(".kana-score");
    if (count) count.textContent = score === t.total ? "全部正確！" : "答對 " + score + " 題";
    if (choices) choices.textContent = score === t.total ? "" : msg;
    return false;
  }
  pendingKana.push({id:data.id,answer:data.answer});
  if (correct) t.score++;
  t.index++;
  t.preview.shift();
  t.q = t.preview[0];
  feedback = "五十音挑戰：" + msg;
  const panel = document.querySelector(".kana-challenge-content");
  if (panel) panel.outerHTML = kanaPanel();
  else render();
  return true;
}

// 分頁重載時僅重送原題號與作答。若伺服器已收件或重設，直接捨棄舊紀錄。
window.addEventListener("pagehide", () => {
  if (!S || (!pendingKana.length && !pendingAnswers.length)) return;
  try {
    sessionStorage.setItem("nihongo.quiz:" + S.name, JSON.stringify({
      kana:pendingKana, battle:pendingAnswers, resumeId
    }));
  } catch {}
});
async function restoreChallenge(v) {
  const key = "nihongo.quiz:" + v.name;
  try {
    const record = JSON.parse(sessionStorage.getItem(key));
    if (!record) return v;
    sessionStorage.removeItem(key);
    for (const [a, list, id] of [
      ["kanaAnswer",record.kana,v.kanaTest?.q.id],
      ["answer",record.battle,v.battle?.q.id]
    ]) {
      if (id && list?.length && list[0].id === id)
        v = await api(a,{...list.at(-1),prior:list.slice(0,-1),resumeId:record.resumeId});
    }
  } catch { $("#notice").textContent = "請依最新進度繼續挑戰"; }
  return v;
}

function leaveBattle() {
  const previous = S.battle, event = current;
  const opening = openingMonster;
  if (event) {
    event.fled = true;
    const recorded = travelEvents().find(e => e.id === event.id);
    if (recorded) recorded.fled = true;
  }
  current = null;
  S.battle = null;
  pendingAnswers.length = 0;
  resumeId = feedback = wrongFeedback = "";
  encounter = "walk";
  keys.clear();
  saveRoute();
  render();
  if (!previous) return;
  const previousSave = escapeSave;
  escapeSave = (async () => {
    try {
      if (previousSave) await previousSave;
      if (opening) await opening;
      if (inventoryPending()) await inventoryTail;
      const v = await cloudApi("flee");
      S.practice = v.practice;
    } catch (err) {
      try {
        const server = await cloudApi("state");
        S.battle = server.battle;
        S.practice = server.practice;
      } catch { S.battle = previous; }
      if (S.battle) {
        current = event;
        if (event) {
          delete event.fled;
          const recorded = travelEvents().find(e => e.id === event.id);
          if (recorded) delete recorded.fled;
        }
        encounter = "monster";
        render();
        $("#notice").textContent = err.message;
      }
    } finally { escapeSave = null; }
  })();
}

// 複習只覆蓋這段路的相遇順序，不覆寫正式課程、原始足跡或玩家獎勵。
let reviewPath;
function travelEvents() {
  const stops = route.reviewStops;
  if (!stops?.length) return route.events;
  if (reviewPath?.stops !== stops || reviewPath.last !== route.events.at(-1)) {
    reviewPath = { stops, last: route.events.at(-1), events: [
      ...route.events.filter(e => e.x < stops[0].x), ...stops,
      ...route.events.filter(e => e.x > stops.at(-1).x)
    ] };
  }
  return reviewPath.events;
}
function reviewStops(start) {
  const rows = courseRows(S.lessons).map(row => row.indices.filter(learnedCourse))
    .filter(indices => indices.length);
  const first = rows.findIndex(indices => indices.includes(start));
  if (first < 0) return [];
  const stops = [];
  for (const indices of rows.slice(first)) {
    const i = indices[0];
    const point = route.events.find(e => e.type === "npc" && e.lessons?.includes(i));
    const previous = stops.at(-1);
    const x = previous ? (point && point.x >= previous.x + 100 ? point.x : previous.x + 340)
      : point?.x ?? (140 + first * 340);
    if (previous) {
      const monster = route.events.find(e => e.type === "monster" && e.x > previous.x && e.x < x);
      stops.push({id:"practice-"+i, type:"monster", skin:monster?.skin ?? 69 + i % 5,
        x:monster?.x ?? Math.floor((previous.x + x) / 2)});
    }
    stops.push({id:"review-"+i, type:"npc", story:1, x, lessons:indices,
      skin:S.lessons[i].villager ?? point?.skin ?? 7 + i % 5});
  }
  return stops;
}
function rememberMeeting(index, variant = 0) {
  const meetings = {
    51: [["川に着きましたね。","我們散步到河邊了。"],["公園に着きましたね。","我們走到公園了。"],["映画、楽しかったですね。","剛剛一起看的電影真有趣。"]],
    52: [["九時ですね。木の下で少し休みましょう。","九點了，我們在樹下休息一下吧。"],["十時ぴったりですね。駅の前で会えてよかったです。","剛好十點，很高興在車站前見到你。"],["午後二時ですね。お店の前で待っていました。","下午兩點了，我在店門口等你呢。"]],
    59: [["ちょうど九時です。駅の前で会えましたね。","剛好九點，我們在車站前碰面了。"]],
    63: [["九時ですね。二人そろったので、出発しましょう。","九點了，兩個人都到了，出發吧。"],["正午ですね。東口の時計の下で会えましたね。","正好中午，我們在東出口的鐘下碰面了。"],["あ、友達が来ましたよ。","啊，朋友到了！"]],
    66: [["傘を返してくれてありがとう。","謝謝你把傘還給我。"],["ノートを返してくれてありがとう。","謝謝你把筆記本還給我。"]],
    72: [["海に着きましたよ。","我們搭車到海邊了。"]],
    70: [["二時ですね。図書館に着きましたよ。","兩點了，我們到圖書館了。"]]
  };
  route.meeting = meetings[index]?.[variant] ? {next:index+1,line:meetings[index][variant]} : null;
}
function enterVillage(npc) {
  turnKey = "";
  const i = npc.lessons?.[0] ?? S.nextLesson;
  if (i == null || !n5Topics[i-46]) return;
  npc.skin = S.lessons[i].villager;
  npc.arrival = route.meeting?.next === i ? route.meeting.line : null;
  route.visits ??= {};
  const visit = route.visits[i] ?? (learnedCourse(i) ? 1 : 0);
  npc.variant = visit % 3;
  route.visits[i] = visit + 1;
  route.topic = {index:i,variant:npc.variant,review:!!npc.lessons?.length};
}
function routeLabel() {
  const meters = Math.floor(position / 10);
  const location = travelEvents().findLast(e => e.x <= position && e.lessons?.length);
  const lesson = location && S.lessons[location.lessons[0]];
  return "⌖ " + meters + " m · " + (lesson?.level || (S.kanaPassed ? "N5" : "新手村")) +
    " · " + (lesson ? courseRows(S.lessons).find(row => row.indices.includes(location.lessons[0])).label : "起點") + " ｜ 定位";
}
function learnedCourse(i) {
  const l = S.lessons[i];
  if (!l) return false;
  if (l.origins) return i < (S.kanaBeforePass ?? S.learned);
  if (l.tip) return i < S.lessons.length - (S.kanaTotal - 46) + S.kanaExtra;
  return S.kanaPassed && i < S.learned;
}
function routePanel() {
  const rows = new Map();
  for (const event of route.events) {
    for (const i of event.lessons || []) rows.set(i, event.x);
  }
  const stops = new Map();
  const courses = courseRows(S.lessons);
  for (const row of courses) {
    const learned = row.indices.filter(learnedCourse);
    if (!learned.length) continue;
    const i = learned[0];
    const level = row.kana ? "五十音" : S.lessons[i].level || "N5";
    if (!stops.has(level)) stops.set(level,[]);
    const anchor = learned.find(n => rows.has(n));
    const meter = anchor != null ? Math.floor(rows.get(anchor) / 10) + " m" : "複習";
    stops.get(level).push('<button data-warp="'+i+'">'+E(row.label)+' <small>'+meter+'</small></button>');
  }
  const stage = S.requiredBoss ? "下一關 · "+E(S.requiredBoss)+" BOSS" :
    S.nextLesson != null ? "下一課 · "+E(courses.find(row => row.indices.includes(S.nextLesson))?.label) :
    S.kanaPassed ? "已完成目前教材" : "五十音畢業挑戰";
  return '<h1>冒險足跡</h1><p>A / D 或 ← / → 移動，點選學過的課程即可複習。</p><p>'+stage+'</p><button data-warp="home">回到起點</button> '+
    '<button data-warp="latest">回到最遠足跡</button>'+
    [...stops].map(([level,buttons])=>'<h2>'+E(level)+' · '+buttons.length+' 課</h2><div class="waypoints">'+buttons.join("")+'</div>').join("");
}
function warpTo(value) {
  if (overlay !== "journey" || S.battle || busy || pendingLessons.length || encounter === "npc") return;
  const index = Number(value);
  if (Number.isInteger(index) && !learnedCourse(index)) return;
  delete route.reviewStops;
  delete route.topic;
  delete route.meeting;
  if (Number.isInteger(index)) route.reviewStops = reviewStops(index);
  const point = route.reviewStops?.[0];
  position = value === "home" ? 0 : value === "latest" ? route.farthest || 0 : point?.x ?? position;
  camera = position - heroScreen * innerWidth / 100;
  current = null;
  replay = -1;
  encounter = "walk";
  if (Number.isInteger(index)) {
    current = point;
    replay = 0;
    enterVillage(current);
    encounter = "npc";
  }
  overlay = "";
  keys.clear();
  saveRoute();
  render();
}

// 只記錄本分頁已放棄的試卷。按開始後才換卷，保留通關資格。
let kanaIntroId = "";
function kanaIntroKey() {
  return "nihongo.kanaIntro:" + S.name;
}
function showKanaIntro() {
  if (busy || S.battle) return;
  if (S.kanaTest && !confirm("回到挑戰說明頁？本次答題進度將放棄，已通過的資格與學習紀錄都會保留。")) return;
  kanaIntroId = pendingKana[0]?.id || S.kanaTest?.q.id || "done";
  try { sessionStorage.setItem(kanaIntroKey(),kanaIntroId); } catch {}
  pendingKana.length = 0;
  S.kanaTest = null;
  feedback = "";
  render();
}
function kanaPanel() {
    if (!kanaIntroId) {
      try { kanaIntroId = sessionStorage.getItem(kanaIntroKey()) || ""; } catch {}
    }
    const intro = kanaIntroId && (!S.kanaTest || S.kanaTest.q.id === kanaIntroId);
    const t = intro ? null : S.kanaTest;
    const restart = btn("重新挑戰","kanaIntro",{},!!S.battle);
    const start = btn("開始挑戰","kanaStart",{},!!S.battle);
    return `<div class="kana-challenge-content"><h1>五十音畢業挑戰</h1><p>${S.kanaPassed ? "已通過，可領養寵物及挑戰 BOSS。" : "共50題，答對45題即可畢業。"}</p><p>${E(!intro && feedback.startsWith("五十音挑戰") ? feedback : "")}</p>${t ? `<h2 class="kana-question"><span class="kana-count">${t.index + 1}/${t.total}</span><span>${E(t.q.text)}</span></h2><p class="kana-score">目前答對 ${t.score} 題</p><div class="choices">${t.q.options.map((answer) => btn(answer, "kanaAnswer", { id: t.q.id, answer })).join("")}</div>${restart}` : !intro && (S.kanaPassed || feedback.startsWith("五十音挑戰")) ? restart : start}<p>假名研習 ${Math.min(46, S.kanaBeforePass ?? S.learned) + S.kanaExtra}/${S.kanaTotal}</p>${t ? "" : kanaReview()}</div>`;
  }
