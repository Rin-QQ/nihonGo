function battleView(inDialogue = false) {
  let h = "";
  if (page === "battle" || inDialogue) {
    let v = S.battle;
    h = `<h1>答題戰鬥</h1>${
      !v
        ? `<section><div class="big">☾</div><p>答對造成傷害，答錯不受懲罰。打跑小怪或菁英怪可獲得 SSB，出戰寵物另有加成。</p>${btn("挑戰" + monster + "（＋" + S.rules.reward + "）", "start", { kind: monster }, !S.admin && !S.learned && !savingLesson)} ${S.admin || S.learned >= 46 ? btn("挑戰菁英怪（＋" + (S.rules.eliteReward ?? S.rules.reward) + "）", "start", { kind: "中型首領" }) : ""} ${btn("逃跑", "flee")}</section>`
        : `<section class="battle-panel">
          <div class="big">${asset(v.level ? bossAsset(v.level) : "monster", v.kind)}</div>
          <h2>${E(v.kind === "中型首領" ? "菁英怪" : v.kind)} · ${v.hp}/${v.max} HP</h2>
          <div class="hp"><span style="width:${(v.hp / v.max) * 100}%"></span></div>
          <p>連擊 ${v.streak} · ×${v.streak >= 5 ? S.rules.five / 100 : v.streak >= 3 ? S.rules.triple / 100 : 1}</p>
          <h2>${E(v.q.text)}</h2>
          ${
            v.review
              ? `<div class="answer-feedback">${E(v.review)}</div>`
              : `<div class="choices">${v.q.options.map((o) => btn(o, "answer", { answer: o, id: v.q.id })).join("")}</div>`
          }
          <div class="battle-tools">
            ${btn("逃跑", "flee")}
            ${
              v.review
                ? "<button data-next-question>下一題</button>"
                : v.q.options.length <= 2 ? "" : bagStacks(S.bag.filter(x => item(x.id)[3] === "道具" && !pendingSales.has(x.uid) && !pendingTools.has(x.uid)))
                    .map(({x,count}) => btn(item(x.id)[1] + (count > 1 ? " ×" + count : ""), "useItem", { uid: x.uid }))
                    .join("")
            }
          </div>
        </section>`
    }`;
  }
  return h;
}

function bossMenu() {
  const locked = S.battle || (!S.admin && !S.kanaPassed);
  const label = S.battle ? "戰鬥中" : locked ? "五十音畢業後開放" : "挑戰";
  return `<div class="summit">
    <div class="summit-title"><small>JLPT　／　五大首領</small><h1>首領挑戰</h1>
      <p>從 N5 登上 N1，或直接選擇對手</p></div>
    <svg class="summit-scenery" aria-hidden="true" viewBox="0 0 1200 660" preserveAspectRatio="none">
      <defs>
        <linearGradient id="night" x2="0" y2="1"><stop stop-color="#201e40"/><stop offset=".47" stop-color="#745885"/><stop offset=".72" stop-color="#e29687"/><stop offset="1" stop-color="#534475"/></linearGradient>
        <linearGradient id="stone" x2="0" y2="1"><stop stop-color="#584363"/><stop offset="1" stop-color="#281e3c"/></linearGradient>
        <pattern id="stars" width="257" height="179" patternUnits="userSpaceOnUse">
          <g fill="#fff3cc"><circle cx="12" cy="53" r="1"/><circle cx="167" cy="120" r="1.4"/><circle cx="209" cy="18" r=".8"/><circle cx="63" cy="132" r="1"/><path d="M109 34l1.5 5 5 1-5 1-1.5 5-1.5-5-5-1 5-1z"/></g>
        </pattern>
        <path id="ascent" d="M132 521 C151 477 359 521 358 411 S555 447 600 344 S859 375 818 245 S1018 278 1056 179"/>
      </defs>
      <path fill="url(#night)" d="M0 0h1200v660H0z"/>
      <path fill="url(#stars)" d="M0 0h1200v410H0z"/>
      <circle fill="#ffebc3" opacity=".11" cx="602" cy="109" r="86"/>
      <circle fill="#ffebc3" cx="602" cy="109" r="62"/>
      <path fill="#c9aec9" opacity=".48" d="M385 120q86-16 135-4l114 7-117 3zm170 28 140-11 97 9-131 5z"/>
      <path fill="#70608d" d="M0 300l105-72 72 47 128-104 121 130 130-83 88 68 183-111 93 34 131-110 149 125v436H0z"/>
      <path fill="#504368" d="M0 284l182 89 93-64 121 78 104-66 110 73 192-87 97 45 217-119 84 33v394H0z"/>
      <path fill="#372d51" d="M0 412l156 44 112-46 191 95 179-67 115 24 230-130 95 58 122-91v361H0z"/>
      <path fill="url(#stone)" d="M0 524l120-4 100-21 59-78 104-9 60-36 86 1 56-41 100-11 82-71 100-4 49-42 116-19 102-29 66-53v553H0z"/>
      <use href="#ascent" stroke="#34223d" stroke-width="16" fill="none"/>
      <use href="#ascent" stroke="#edbb78" stroke-width="5" stroke-dasharray="3 11" stroke-linecap="round" fill="none"/>
    </svg>
    <div class="summit-map">
      ${bosses.map(([level,name,id])=>`<button class="summit-card" data-action="bossStart" data-args="${E(JSON.stringify({level}))}" ${locked?"disabled":""}>
        <img src="assets/source-${id}" alt="">
        <span><b>${level}</b> ${name}<small>${S.rules.boss} HP · 通關 ${S.bossWins?.[level] || 0} 次</small><em>${label}</em></span>
      </button>`).join("")}
    </div>
    <div class="summit-reward">${sceneIcon("coin","小閃幣")} 每次勝利　<b>+${S.rules.bossReward ?? S.rules.reward} SSB</b></div>
  </div>`;
}
