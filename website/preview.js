const pendingKana = [];
// 暫存本次對話與連續答題。只預覽已下載的教材，不發放任何獎勵。
const pendingLessons = [];
const pendingAnswers = [];
let resumeId = "";
const checkedAnswers = new Map();
let lessonPairs, lessonSource;

function answerKey(q) {
  return JSON.stringify([
    S.name,
    S.battle?.level,
    q.text,
    [...q.options].sort(),
  ]);
}

// 只在此分頁暫存已由伺服器批改的題目，最多 128 筆。
function rememberChecked(q, checked) {
  if (!q || checked?.id !== q.id || !q.options.includes(checked.answer)) return;
  checkedAnswers.set(answerKey(q), checked);
  if (checkedAnswers.size > 128)
    checkedAnswers.delete(checkedAnswers.keys().next().value);
}

function cachedSolution(battle) {
  const q = battle.preview?.[0];
  if (!q || q.id !== battle.q.id) return null;
  if (q.kanaPair) {
    const lesson = S.lessons.find(l=>l.pairs.some(p=>p[0]===q.kanaPair));
    const answer = lesson?.pairs.find(p=>p[0]!==q.kanaPair)?.[0];
    if (answer && q.options.includes(answer)) return {answer,explanation:lesson.pairs[0][1]};
  }
  if (q.topicKey && typeof n5Topics !== "undefined") {
    const [index,k,side] = q.topicKey;
    const pair = n5Topics[index]?.pairs[k];
    const answer = pair && (/讀音|對應哪個漢字詞/.test(q.text) ? n5Answer(pair,side) : pair[1-side]);
    if (answer && q.options.includes(answer)) return {answer,explanation:q.explanation};
  }
  if (q.example) {
    const answer = q.options.find(o => q.text.replace("（　）", o) === q.example);
    if (answer) return { answer, explanation: q.explanation };
  }
  if (lessonSource !== S.lessons) {
    lessonSource = S.lessons;
    lessonPairs = new Map(S.lessons.flatMap((l) => l.pairs));
  }
  // 舊後端只會預載已核對過的教材題。
  const word = battle.batchReview
    ? q.lessonWord
    : /^「(.+)」的(?:羅馬拼音|中文意思)是？$/.exec(q.text)?.[1];
  if (word && lessonPairs.has(word))
    return { answer: lessonPairs.get(word), explanation: q.explanation };
  return checkedAnswers.get(answerKey(q));
}

function previewNextQuestion() {
  const v = S.battle;
  if (!v?.review || !v.batchReview || !v.preview?.[1]) return false;
  const last = pendingAnswers.at(-1);
  if (last?.id === v.q.id) last.reviewed = true;
  else resumeId = v.q.id;
  v.preview.shift();
  v.q = v.preview[0];
  v.review = null;
  feedback = wrongFeedback = "";
  refreshDialogue();
  return true;
}

function pendingLessonIndex() {
  return S.lessonPlan?.[pendingLessons.length] ?? S.nextLesson;
}

function previewLesson(data) {
  if (!S.lessonPlan?.length || data.index !== pendingLessonIndex())
    return false;
  const indices = [...pendingLessons, data.index];
  if (
    indices.length === S.lessonPlan.length ||
    (current?.count || 0) + indices.length >= 5
  ) {
    data.indices = indices;
    return false;
  }
  pendingLessons.push(data.index);
  refreshDialogue();
  return true;
}

// 僅用已知正解的公開題做預覽。前面答過的題目和這次消耗由伺服器一起核對。
const pendingTools = new Set();
function useBattleTool(data) {
  const v = S.battle;
  const x = S.bag.find(x=>x.uid===data.uid);
  if (!v || v.review || !x || pendingTools.has(x.uid) || pendingSales.has(x.uid) ||
      item(x.id)[3]!=="道具" || v.q.options.length!==4) return true;
  const solution = cachedSolution(v);
  if (!solution) {
    document.querySelector(".battle-panel")?.classList.add("tool-cast");
    return false;
  }
  const wrong = v.q.options.filter(o=>o!==solution.answer).slice(0,2);
  const options = v.q.options.filter(o=>!wrong.includes(o));
  const body = {uid:x.uid,questionId:v.q.id,prior:pendingAnswers.splice(0),resumeId,compact:true};
  resumeId = "";
  const original = {...v,q:{...v.q},preview:[{...v.preview[0]},...v.preview.slice(1)]};
  v.q.options = options;
  v.preview[0].options = options;
  pendingTools.add(x.uid);
  enqueueInventory({action:"useItem",body,options,original,opening:openingMonster});
  refreshDialogue();
  return true;
}
async function settleTool(job) {
  const {body,opening,options} = job;
  try {
    if (opening && !(await opening)) return;
    const result = await cloudApi("useItem",body);
    if (result.questionId !== body.questionId || JSON.stringify(result.options)!==JSON.stringify(options))
      throw Error("戰鬥進度已變更");
    S.bag = result.bag;
    try { sessionStorage.removeItem("nihongo.v34.cache"); } catch {}
  } catch (error) {
    clearPreviews();
    try {
      const state = await cloudApi("state");
      S.bag = state.bag;
      if (S.battle) S.battle = state.battle;
    } catch {
      if (S.battle) {
        S.battle = job.original;
        pendingAnswers.push(...body.prior);
        resumeId = body.resumeId;
      }
    }
    pendingTools.delete(body.uid);
    render();
    $("#notice").textContent = error.message;
  } finally {
    pendingTools.delete(body.uid);
  }
}

function previewAnswer(data) {
  const battle = S.battle;
  if (resumeId) data.resumeId = resumeId;
  if (pendingAnswers.length) data.prior = pendingAnswers.slice();
  if (
    !battle ||
    battle.review ||
    data.id !== battle.q.id
  )
    return false;
  if (pendingAnswers.length >= (battle.level ? 39 : 8)) return false;
  const solution = cachedSolution(battle);
  if (!solution) return false;
  if (solution.answer !== data.answer) {
    if (!battle.batchReview || !battle.preview?.[1]) return false;
    pendingAnswers.push({ id: data.id, answer: data.answer });
    battle.streak = 0;
    battle.review =
      "正確答案：" +
      solution.answer +
      (solution.explanation ? "。解析：" + solution.explanation : "");
    refreshDialogue();
    return true;
  }
  const streak = battle.streak + 1;
  const rate = streak >= 5 ? S.rules.five : streak >= 3 ? S.rules.triple : 100;
  const hp = battle.hp - S.rules.damage * (rate / 100);
  // 擊殺必須由後端確認，預覽階段絕不發錢。
  if (hp <= 0) {
    finishingHit();
    return false;
  }
  if (!battle.preview?.[1]) return false;
  battle.preview.shift();
  const next = battle.preview[0];
  pendingAnswers.push({ id: data.id, answer: data.answer });
  Object.assign(battle, { hp, streak, q: next });
  feedback = "答對！";
  refreshDialogue();
  document
    .querySelector(".encounter")
    ?.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(12px)", opacity: 0.4 },
        { transform: "translateX(0)" },
      ],
      260,
    );
  return true;
}

// 只換對話面板與說話氣泡，保留人物、鏡頭及寵物動畫。
function refreshDialogue() {
  const panel = document.querySelector(".dialogue");
  if (!panel || page !== "world" || overlay || window.layoutEditing)
    return render();
  if (S.battle) {
    panel.innerHTML = battleView(true);
  } else {
    panel.innerHTML = learnView();
    for (const [selector, player] of [
      [".walker", true],
      [".encounter", false],
    ]) {
      const actor = document.querySelector(selector);
      actor?.querySelector(".speech")?.remove();
      actor?.insertAdjacentHTML("beforeend", speech(player));
    }
  }
  window.layoutRefresh?.();
}

function clearPreviews() {
  pendingLessons.length = pendingAnswers.length = pendingKana.length = 0;
  resumeId = "";
  checkedAnswers.clear();
}

// 中途使用道具或切換至其他交易時，先保存已操作的部分。
async function flushPreviews(action) {
  if (pendingKana.length && action !== "kanaAnswer" && action !== "kanaStart") {
    S = await api("kanaAnswer", { ...pendingKana.at(-1), prior: pendingKana.slice(0,-1) });
    pendingKana.length = 0;
  }
  if (pendingLessons.length && action !== "learn") {
    const indices = pendingLessons.slice();
    S = await api("learn", { indices });
    pendingLessons.length = 0;
    if (current?.type === "npc") {
      (current.lessons ??= []).push(...indices);
      current.count = (current.count || 0) + indices.length;
      saveRoute();
    }
  }
  if (action === "answer" || action === "flee") return;
  if (pendingAnswers.length) {
    S = await api("answer", {
      ...pendingAnswers.at(-1),
      prior: pendingAnswers.slice(0, -1),
      resumeId,
    });
    pendingAnswers.length = 0;
    resumeId = "";
  } else if (resumeId) {
    S = await api("nextQuestion", { id: resumeId });
    resumeId = "";
  }
}

window.addEventListener("beforeunload", (event) => {
  if (
    pendingKana.length ||
    pendingLessons.length ||
    pendingAnswers.length ||
    resumeId ||
    savingLesson
  ) {
    event.preventDefault();
    event.returnValue = "";
  }
});

// 題組隨登入或教學結果抵達，按下挑戰才啟動後端戰鬥。第一題不等第二趟網路。
function openPreparedMonster(preview, saved) {
  S.practice = null;
  const max = S.rules.normal;
  const projected = { kind:"小怪", hp:max, max, streak:0, q:preview[0], preview, batchReview:true };
  const firstId = projected.q.id;
  S.battle = projected;
  feedback = "";
  // 只等待進場前的交易，後續道具本身也會等待開戰。
  const priorActions = waitForPriorActions();
  const start = () => priorActions.then(() => cloudApi("start", {kind:"小怪"}));
  const request = saved ? saved.then(id => {
    if (!id || id !== firstId) return null;
    return start();
  }) : start();
  openingMonster = request.then(server => {
    if (!server) {
      if (S.battle === projected) {
        S.battle = null;
        pendingAnswers.length = 0;
        render();
        $("#notice").textContent = "課程進度已變更，請重新挑戰。";
      }
      return false;
    }
    if (!S.battle && escapeSave) return false;
    const live = server.battle;
    if (!live || live.q.id !== firstId || live.max !== max ||
        ["damage","triple","five"].some(k => S.rules[k] !== server.rules[k])) {
      clearPreviews();
      S = server;
      render();
      $("#notice").textContent = "戰鬥資料已更新，請依目前題目作答。";
      return false;
    }
    S = server;
    if (pendingAnswers.length || pendingTools.size) S.battle = projected;
    return true;
  }).catch(async err => {
    if (escapeSave && !S.battle) return false;
    clearPreviews();
    S.battle = null;
    try { S = await cloudApi("state"); } catch {}
    render();
    $("#notice").textContent = err.message;
    return false;
  }).finally(() => { openingMonster = null; });
  render();
}

// 只有已知正解的致勝一擊才預演擊倒。SSB、勝場及正式結果等伺服器確認。
function finishingHit() {
  const panel = document.querySelector(".battle-panel");
  const choices = panel?.querySelector(".choices");
  if (!choices) return;
  const label = document.createElement("strong");
  label.className = "finishing-hit";
  label.setAttribute("role","status");
  label.textContent = "勝利";
  choices.replaceWith(label);
  panel.querySelectorAll("button").forEach(button => button.disabled = true);
  panel.querySelector(".hp span")?.style.setProperty("width","0%");
  document.querySelector(".travel .encounter")?.classList.add("knocked-out");
}
