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
                : S.bag
                    .filter((x) => item(x.id)[3] === "道具")
                    .map((x) => btn(item(x.id)[1], "useItem", { uid: x.uid }))
                    .join("")
            }
          </div>
        </section>`
    }`;
  }
  return h;
}
