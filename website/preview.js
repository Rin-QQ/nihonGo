// 暫存本次對話與連續答題。只預覽已下載的教材，不發放任何獎勵。
const pendingLessons = [];
const pendingAnswers = [];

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

function previewAnswer(data) {
  const battle = S.battle;
  if (pendingAnswers.length) data.prior = pendingAnswers.slice();
  if (!battle?.preview?.length || battle.review || data.id !== battle.q.id)
    return false;
  const next = battle.preview[pendingAnswers.length + 1];
  const key = /^「(.+)」的(?:羅馬拼音|中文意思)是？$/.exec(battle.q.text)?.[1];
  const answer = S.lessons
    .flatMap((l) => l.pairs)
    .find(([word]) => word === key)?.[1];
  const streak = battle.streak + 1;
  const rate = streak >= 5 ? S.rules.five : streak >= 3 ? S.rules.triple : 100;
  const hp = battle.hp - S.rules.damage * (rate / 100);
  // 答錯、題組用完或可能獲勝時，先讓伺服器核對整組再顯示結果。
  if (!next || answer !== data.answer || hp <= 0) return false;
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
  pendingLessons.length = pendingAnswers.length = 0;
}

// 中途使用道具或切換至其他交易時，先保存已操作的部分。
async function flushPreviews(action) {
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
  if (pendingAnswers.length && action !== "answer" && action !== "flee") {
    S = await api("answer", {
      ...pendingAnswers.at(-1),
      prior: pendingAnswers.slice(0, -1),
    });
    pendingAnswers.length = 0;
  }
}

window.addEventListener("beforeunload", (event) => {
  if (pendingLessons.length || pendingAnswers.length) {
    event.preventDefault();
    event.returnValue = "";
  }
});
