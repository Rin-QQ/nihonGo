# 歷史差異
相對上一列，V31 為分支。移除可能為改名。

## ssb-game-v1.zip
- 新增檔 README.md, admin.html, app.js, bag.html, battle.html, character.html, home.html, index.html, learn.html, pets.html, server.js, settings.html, shop.html, style.css, world.html
- 新增函式或動作 act, adminDeleteItem, adminDeleteQuestion, adminDeleteUser, adminItem, adminQuestion, adopt, answer, api, assert, auth, buy, claim, dress, feed, learn, login, logout, look, place, question, register, render, sell, start, state

## ssb-game-v2.zip
- 異動 README.md, admin.html, app.js, bag.html, battle.html, character.html, home.html, index.html, learn.html, pets.html, server.js, settings.html, shop.html, style.css, world.html
- 新增函式或動作 adminCreateUser, avatar
- app.js 新片段 `const $=s=>document.querySelector(s) / let page=document.body.dataset.page / let S,feedback='', encounter='walk', step=0, monster='小怪'`
- server.js 新片段 `if(a==='adminCreateUser') / assert(/^[\p / $/u.test(n)&&!Object.hasOwn(db.users,n)&&!['__proto__','constructor','prototype'].includes(n)&&`
- style.css 新片段 `background:#f2eaf4 / nav a,nav button / border-radius:40px`

## ssb-game-v3.zip
- 移除檔 settings.html
- 異動 README.md, app.js, server.js, style.css
- 新增函式或動作 adminAsset
- 移除函式或動作 avatar
- app.js 新片段 `const asset=(key,label)=>'<span class="asset"><img src="/asset/$ / encodeURIComponent(key) / " onerror="this.hidden=true`
- server.js 新片段 `const assetDir=path.join(__dirname,'assets') / fs.mkdirSync(assetDir, / recursive:true`
- style.css 新片段 `overflow:hidden / display:flex / flex-direction:column`

## ssb-game-v4.zip
- 異動 README.md, admin.html, app.js, character.html, home.html, index.html, server.js, shop.html, style.css, world.html
- 新增函式或動作 dialogue, nameHouse, namePet, tick, unplace
- app.js 新片段 `let overlay='',editing=false,busy=false,position=0,lastEncounter=0 / if(busy)return / $('#nav').innerHTML=page==='home'?btn('登出','logout'):link('home','返回小屋')`
- server.js 新片段 `name:u.name,houseName:u.houseName||'我的小屋',admin:u.admin,coins:u.coins,gems:u.gems,learned:u.lea / if(a==='nameHouse'||a==='namePet') / let n=String(b.name||'').trim()`
- style.css 新片段 `body[data-page=world] main,body[data-page=home] main / position:relative / overflow:hidden`

## ssb-game-v5.zip
- 異動 README.md, admin.html, app.js, character.html, home.html, index.html, server.js, shop.html, style.css, world.html
- 新增函式或動作 flee, group, paginate, shuffle
- app.js 新片段 `let wrongFeedback='',pages= / if(a==='learn'||a==='flee') / encounter='walk'`
- server.js 新片段 `function shuffle(a) / for(let i=a.length-1 / let j=crypto.randomInt(i+1)`
- style.css 新片段 `/* V5 fixed desktop viewport */ / scrollbar-width:none / overflow-wrap:anywhere`

## ssb-game-v6.zip
- 新增檔 README-V6.md
- 異動 app.js, server.js, style.css
- app.js 新片段 `let facing='right',overlay='',editing=false,busy=false,position=0,lastEncounter=0 / const avatar=()=>asset('hero-'+(S.look.hero||'0')+'-'+(page==='home'||overlay==='character'?'fr / $('#nav').innerHTML=btn('登出','logout')+(page==='home'?'':link('home','返回小屋'))`
- server.js 新片段 `const originsH='安 以 宇 衣 於 加 幾 久 計 己 左 之 寸 世 曽 太 知 川 天 止 奈 仁 奴 祢 乃 波 比 不 部 保 末 美 武 女 毛 也 由 与 良 利 / const lessons=[...kana].map((k,i)=>( / title:'假名 '+k+' '+kata[i],pairs:[[k,rom[i]],[kata[i],rom[i]]],origins:[originsH[i],originsK[i]]`
- style.css 新片段 `body[data-page=home] .room-stage / width:min(100vw,calc((100dvh - 70px)*1.77778)) / aspect-ratio:16/9`

## ssb-game-v7.zip
- 新增檔 AGENTS.md, README-V7.md, layout-store.js, layout.js
- 異動 admin.html, app.js, character.html, home.html, index.html, server.js, shop.html, style.css, world.html
- app.js 新片段 `$('#nav').innerHTML=btn('↪','logout')+(page==='home'?'':link('home','⌂')) / <small>わたしの家</small></div><a class="scene-icon market" href="#" data-overlay="shop" aria-label= / <a class="door" href="world.html" aria-label="出門"></a></div>'`
- server.js 新片段 `assert(/^[\w.-]+$/.test(p)&&/\.(html|js|css|svg)$/.test(p)&&!['server.js','layout-store.js'].in / if(a.startsWith('layout')) / return res.end(JSON.stringify(require('./layout-store.js').handle(a,b,u)))`
- style.css 新片段 `/* V7 scene controls */ / display:none!important / display:none!important`

## ssb-game-v8.zip
- 新增檔 README-V8.md
- 異動 app.js, bag.html, layout.js, server.js, style.css
- 新增函式或動作 loadRoute, saveRoute, sceneIcon
- app.js 新片段 `let roomX=35,roomY=81,roomFacing='front',current=null,route= / events:[],next:330,reviewed:0 / ,camera=0,heroScreen=25`
- server.js 新片段 `let row=[['a','i','u','e','o'],['ka','ki','ku','ke','ko'],['sa','shi','su','se','so'],['ta','ch / let candidates=isKana?[...shuffle(row.filter(x=>x!==a)),...shuffle([...new Set(rom)].filter(x=> / 是？',answer:a,type:'choice',options:shuffle([a,...(isKana?[...shuffle(l.pairs.map(p=>p[1]).filte`
- style.css 新片段 `.room-person .sprite / display:block / background-repeat:no-repeat`
- layout.js 新片段 `let w=document.querySelector('.walker,.room-person') / let i=Number(S.look.hero||0),cols=i?6:4,row=page==='home'?( / front:0,right:1,back:2,left:3`

## ssb-game-v9.zip
- 新增檔 README-V9.md
- 異動 app.js, layout-store.js, layout.js, style.css
- 新增函式或動作 roomHeight
- app.js 新片段 `let replay=-1,roomX=35,roomY=81,roomFacing='front',current=null,route= / (current.lessons??=[]).push(b.index) / let recorded=route.events.find(e=>e.id===current.id)`
- style.css 新片段 `body[data-page=home] .room-stage / width:100%!important / aspect-ratio:auto`
- layout.js 新片段 `window.roomBounds=()=> / let o=(active?draft:live)['home:movement-bounds']|| / x:o.x??18,y:o.y??57,sx:(o.sx??5.2)*10,sy:(o.sy??3.6)*10`

## ssb-game-v10.zip
- 新增檔 README-V10.md
- 異動 app.js, layout-store.js, layout.js, server.js, style.css
- 新增函式或動作 floorPoint, furnitureHeight
- app.js 新片段 `h='<div class="room-stage $ / editing?'placing':'' / " id="room"><img class="room-bg" src="/asset/room" alt="斜視角木屋"><div class="room-title">$`
- server.js 新片段 `if(process.env.ENABLE_DEMO==='1'&&!Object.hasOwn(db.users,'pet_demo')) / let salt=crypto.randomBytes(16).toString('hex') / db.users.pet_demo=`
- style.css 新片段 `/* V10: floor-anchored objects and isolated overlays */ / .room-person / z-index:15!important`
- layout.js 新片段 `x:o.x??3,y:o.y??62,sx:(o.sx??8.1)*10,sy:(o.sy??3.5)*10 / let id=page+':'+(el.closest('.scene-overlay')?overlay||'base':'base')+':'+type+':'+n / if(page==='admin')`

## ssb-game-v11.zip
- 新增檔 README-V11.md
- 異動 app.js, server.js, style.css
- 新增函式或動作 refreshCatalog
- app.js 新片段 `events:[],next:140,reviewed:0 / if(!route.frequencyV11) / route.next=Math.min(route.next,Math.max(position,route.events.at(-1)?.x||0)+140)`
- server.js 新片段 `// One-time V11 migration / preserve purchase history and later admin edits. / if(!db.furniturePriceV11)`
- style.css 新片段 `/* V11: viewport-relative control slots / editor overrides remain available. */ / --control-size:min(7.5vw,12dvh,82px)`

## ssb-game-v12.zip
- 新增檔 README-V12.md
- 異動 app.js, layout.js, server.js, style.css
- 新增函式或動作 depthHeight, petTick
- app.js 新片段 `editing?'<div class="furniture-tray"><button data-edit class="finish-edit">完成編輯</button>$ / S.bag.filter(x=>item(x.id)[3]==='家具'&&!S.room[x.uid]).map(x=>btn(item(x.id)[1],'place', / roomY+Math.max(0,roomY-85)*2.8`
- server.js 新片段 `title:'森林單字',pairs:[['ねこ','貓'],['いぬ','狗'],['みず','水'],['木（き）','樹']] / 'こんにちは':'白天見面時常用的問候語。','ありがとう':'用於表達感謝。','おはよう':'早晨向熟人打招呼。','すみません':'可用於道歉或引起他人注意。','ねこ':'名詞，指貓 / // Append only: existing lesson indices remain stable.`
- style.css 新片段 `.room-person / width:auto!important / aspect-ratio: .62`
- layout.js 新片段 `c.innerHTML='$ / ['home','world'].includes(page)?'<button class="hero-select" data-overlay="hero" title="選擇角色">$ / sceneIcon('companion','選擇角色')`

## ssb-game-v13.zip
- 新增檔 README-V13.md
- 異動 app.js, layout.js, server.js, style.css
- 新增函式或動作 petActive, petWear
- app.js 新片段 `if(a==='look'&&overlay==='hero')overlay='' / p.wear?asset('item-'+p.wear,p.name):petIcon(p.name,p.feeds<3?'young':'adult',p.hat) / </div><div class="travel-pets" style="left:$`
- server.js 新片段 `// V13 additive migration / for(const i of [["petwear-0", "貓・森林旅裝", 300, "寵物用品", "", "成年貓專用服裝", "貓"], ["petwear-1", "貓・星月魔法 / for(const u of Object.values(db.users))if(u.admin)`
- style.css 新片段 `body:not(.layout-active):has(.scene-overlay) .hero-select / visibility:hidden / pointer-events:none`
- layout.js 新片段 `sceneIcon('hero','選擇角色')`

## ssb-game-v14.zip
- 新增檔 README-V14.md
- 異動 app.js, server.js, style.css
- 新增函式或動作 makeQuestion, nextQuestion
- app.js 新片段 `wrongFeedback=S.battle?.review||'' / v.review?'<div class="answer-feedback">$ / answer:o,id:v.q.id`
- server.js 新片段 `text:u.battle.q.text,options:u.battle.q.options,type:u.battle.q.type,id:u.battle.q.id / ,review:u.battle.review||null / let q=makeQuestion(u)`
- style.css 新片段 `.dialogue:has(.lesson-strip) / max-height:45vh / min-height:20vh`

## ssb-game-v14.1.zip
- 異動 app.js, style.css
- app.js 新片段 `h=l?'<div class="lesson-strip"><div class="lesson-content">$ / </div><div class="lesson-actions"><button data-speak="$ / </div></div>':'<p>またね！下次見！</p><button data-leave-npc>➜</button>'`
- style.css 新片段 `/* V14.1: isolate lesson content from controls / never squeeze text into a flex column. */ / body[data-page=world] .dialogue:has(.lesson-strip)`

## ssb-game-v15.zip
- 異動 app.js, style.css
- 新增函式或動作 shopGroups
- app.js 新片段 `function shopGroups(items) / const groups=new Map() / for(const i of items)`
- style.css 新片段 `/* V15: readable bottom panels, independently scrolling content. */ / body[data-page=world] .dialogue:not(:has(.lesson-strip)) / box-sizing:border-box`

## ssb-game-v16.zip
- 異動 app.js, server.js, style.css
- 新增函式或動作 travelPetTick
- app.js 新片段 `const petKeys= / '貓':'cat','狗':'dog','豬':'pig','兔子':'rabbit','雞':'chicken','鴨子':'duck' / const petWords=`
- server.js 新片段 `assert(['貓','狗','豬','鴨子','雞','兔子'].includes(b.pet)&&b.answer===( / '貓':'ねこ','狗':'いぬ','豬':'ぶた','兔子':'うさぎ','雞':'にわとり','鴨子':'あひる' / [b.pet]),'領養題答案錯誤')`
- style.css 新片段 `.rug-furniture / width:48%!important / z-index:1!important`

## ssb-game-v17.zip
- 新增檔 admin.css, admin.js
- 異動 admin.html, server.js
- 新增函式或動作 adminUpdateProduct
- server.js 新片段 `res.setHeader('Cache-Control','no-store') / if(a==='adminAsset')throw Error('圖片上傳功能已停用') / if(a==='adminUpdateProduct')`

## ssb-game-v18.zip
- 異動 admin.js, app.js, server.js, style.css
- 新增函式或動作 adminCreateItem, adminRestoreItem, depthSort, useItem
- app.js 新片段 `const product=i=>asset(i[8]||'item-'+i[0],i[1]) / const isConsumable=i=>i[0]==='food'||i[3]==='道具' / shopGroups(S.items.filter(i=>!i[7])).map(([name,items])=>'<h2 class="shelf-heading">$`
- server.js 新片段 `assert(item&&!item[7]&&u.coins>=item[2],'金幣不足或商品不存在') / if(a==='useItem') / let j=u.bag.findIndex(x=>x.uid===b.uid),x=u.bag[j],i=x&&db.items.find(v=>v[0]===x.id)`
- style.css 新片段 `.room-stage .scene-icon,.room-stage .room-edit,.room-stage .room-name,.room-stage .door,.furnit / z-index:1200!important / .scene-overlay`

## ssb-game-v19.zip
- 異動 app.js, server.js, style.css
- 新增函式或動作 petDirection, petRatio
- app.js 新片段 `!v.review?'<div class="battle-tools">$ / S.bag.filter(x=>item(x.id)[3]==='道具').map(x=>btn(item(x.id)[1],'useItem', / if(page==='bag')h='<h1>背包</h1><div class="grid">$`
- server.js 新片段 `,items:db.items,lessons,users:u.admin?Object.keys(db.users):undefined,extra:u.admin?db.extra:un / let v=u.battle / assert(v&&v.q&&!v.review,'只能在答題時使用道具')`
- style.css 新片段 `.travel-pets / align-items:flex-end / transform:translateX(-105%)`

## ssb-game-v20.zip
- 異動 app.js, server.js, style.css
- 新增函式或動作 bossAsset, bossQuestion, bossStart
- app.js 新片段 `if(a==='bossStart') / current=null / encounter='monster'`
- server.js 新片段 `name:u.name,houseName:u.houseName||'我的小屋',admin:u.admin,coins:u.coins,gems:u.gems,learned:u.lea / ,feed:u.feed,claimed:u.claimed,battle:u.battle&& / hp:u.battle.hp,max:u.battle.max,streak:u.battle.streak,kind:u.battle.kind,level:u.battle.level,`
- style.css 新片段 `position:absolute / background:#573879 / border:2px solid #e6c989`

## ssb-game-v22.zip
- 異動 app.js, server.js, style.css
- 新增函式或動作 kanaAnswer, kanaStart
- app.js 新片段 `</a><div class="challenge-entry"><button data-overlay="kana">五十音挑戰 $ / S.kanaPassed?'✓':'' / </button><button data-overlay="boss">⚔ BOSS 挑戰</button></div><div class="travel-hint">$`
- server.js 新片段 `name:u.name,houseName:u.houseName||'我的小屋',admin:u.admin,coins:u.coins,gems:u.gems,learned:u.lea / index:u.kanaTest.index,total:u.kanaTest.questions.length,score:u.kanaTest.score,q:(( / text,options,id`
- style.css 新片段 `.challenge-entry / position:absolute / top:calc(var(--control-top) + var(--control-size) + var(--control-gap))`

## ssb-game-v23.zip
- 異動 app.js, style.css
- app.js 新片段 `/地毯/.test(item(x.id)[1])?Math.max(p[1],83):p[1] / t?'<h2 class="kana-question"><span class="kana-count">$ / </span><span>$`
- style.css 新片段 `/* V23: floor projection and readable graduation challenge */ / .rug-furniture / width:40%!important`

## ssb-game-v24.zip
- 異動 app.js, style.css
- app.js 新片段 `狗:.47,貓:.35,豬:.53,兔子:.31,雞:.34,鴨子:.31 / return p.wear&&['petwear-7','petwear-9','petwear-11','petwear-12'].includes(p.wear)?-1:1`
- style.css 新片段 `aspect-ratio:1.85!important / .room-pet img,.travel-pets img / object-fit:contain!important`

## ssb-game-v25.zip
- 異動 app.js, bag.html, character.html, home.html, index.html, shop.html, style.css, world.html
- app.js 新片段 `h='<div class="kana-challenge-content"><h1>五十音畢業挑戰</h1><p>$ / /46</p></div>' / [p.name]||.35)*(p.feeds<3?.72:1)*.8`
- style.css 新片段 `/* V25: scoped challenge typography, including dialogue fallback */ / .kana-challenge-content / max-width:1100px`

## ssb-game-v26.zip
- 異動 app.js, server.js
- 新增函式或動作 graduationQuestions
- app.js 新片段 `S.kanaPassed?'已通過，可領養寵物及挑戰 BOSS。':'平假名、片假名各25題，清音、濁音各25題，共50題，答對45題即可畢業。' / el.style.height=((p.name==='狗'?45:36)*petRatio(p))+'vh'`
- server.js 新片段 `function graduationQuestions() / const voiced='がぎぐげござじずぜぞだぢづでどばびぶべぼ', voicedRom='ga gi gu ge go za ji zu ze zo da ji zu de do ba / const voicedK='ガギグゲゴザジズゼゾダヂヅデドバビブベボ'`

## ssb-game-v26 (1).zip

## ssb-game-v27.zip
- 異動 app.js
- app.js 新片段 `[p.name]||.35)*(p.feeds<3?.72:1)*(page==='home'?.8:1) / document.querySelectorAll('.furniture').forEach(el=>el.style.setProperty('z-index',el.classList / document.querySelectorAll('.room-pet').forEach(el=>`

## ssb-game-v28.zip
- 異動 app.js, style.css
- app.js 新片段 `el.style.height=(36*petRatio(p))+'vh'`
- style.css 新片段 `/* V28: preserve natural sprite proportions, align feet */ / .room-pet,.travel-pet-frame / aspect-ratio:2.05!important`

## ssb-game-v29.zip

## ssb-game-v30.zip
- 異動 app.js
- app.js 新片段 `if(img.nextElementSibling)if(img.nextElementSibling)img.nextElementSibling.hidden=true / if(img.nextElementSibling)img.nextElementSibling.hidden=true`

## ssb-game-v31.zip
- 異動 app.js
- 新增函式或動作 catFrame
- app.js 新片段 `const catDirections=new Map() / for(const [key,prefix] of [['貓','petwalk-cat'],['貓-young','petwalk-cat-young'],['petwear-0','we / r++)for(let f=0`

## kotonoha-v31-cloud-deploy.zip
- 新增檔 Code.gs, cloud.js, config.js
- 移除檔 AGENTS.md, README-V10.md, README-V11.md, README-V12.md, README-V13.md, README-V14.md, README-V6.md, README-V7.md, README-V8.md, README-V9.md, layout-store.js, server.js
- 異動 README.md, admin.html, admin.js, app.js, bag.html, character.html, home.html, index.html, layout.js, shop.html, world.html
- 移除函式或動作 adminCreateItem, adminCreateUser, adminDeleteItem, adminDeleteQuestion, adminDeleteUser, adminRestoreItem, adminUpdateProduct, adopt, assert, bossQuestion, buy, claim, dress, feed, graduationQuestions, kanaAnswer, kanaStart, login, makeQuestion, nameHouse, namePet, nextQuestion, petActive, petWear, place, question, register, sell, shuffle, start, state, unplace, useItem
- app.js 新片段 `return '<img src="assets/icon-$ / return cloudApi(a,b) / const asset=(key,label)=>'<span class="asset"><img src="assets/$`
- layout.js 新片段 `im.src='assets/frame-'+key`

## nihongo-v32-release.zip
- 新增檔 AGENTS.md, ALL-IN-ONE.gs.txt, Actions.gs, GameData.gs, GameRules.gs, Layout.gs
- 異動 Code.gs, README.md, admin.html, admin.js, app.js, bag.html, character.html, cloud.js, home.html, index.html, layout.js, shop.html, world.html
- 新增函式或動作 adminAdjust, adminCreateItem, adminCreateUser, adminDeleteItem, adminDeleteQuestion, adminDeleteUser, adminEditQuestion, adminRestoreItem, adminUpdateProduct, adopt, buy, claim, dispatch, dress, feed, kanaAnswer, kanaStart, login, nameHouse, namePet, nextQuestion, petActive, petWear, place, register, sell, start, unplace, useItem
- app.js 新片段 `$('#notice').textContent='正在處理，請稍候' / $('#notice').textContent='處理中…' / if(recorded)recorded.count=current.count`
- layout.js 新片段 `$('#notice').textContent='草稿已儲存' / $('#notice').textContent='已發布' / if($('#notice'))$('#notice').textContent='場景設定載入失敗：'+e.message`

## nihongo-v33-candidate.zip
- 新增檔 README-V33.md, Rows.gs
- 異動 ALL-IN-ONE.gs.txt, Actions.gs, Code.gs, GameRules.gs, admin.html, app.js, bag.html, character.html, cloud.js, home.html, index.html, shop.html, style.css, world.html
- 新增函式或動作 rugPoint
- app.js 新片段 `if(!S||!window.gameVerified) / $('#notice').textContent='正在確認雲端資料，請稍候' / document.body.classList.add('syncing')`
- style.css 新片段 `/* V33 immediate visual feedback, independent of network */ / button:active,a.scene-icon:active / filter:brightness(.83)`
- Actions.gs 新片段 `v.q=takeQuestion(u) / else if(ok)v.q=takeQuestion(u) / u.room[x.uid]=[px,Math.max(/地毯/.test(db.items.find(i=>i[0]===x.id)[1])?83:top,Math.min(97,b.y))`