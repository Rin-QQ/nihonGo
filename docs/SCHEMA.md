# V33 與 V34 共用欄位
Rows.gs schemas，使用 V33_ 前綴。空列略過，複合欄位以 JSON 保存，欄位順序不可改。

|分頁|依序欄位|
|---|---|
|V33_Players|name, admin, coins, gems, learned, houseName, look, date, kills, feed, claimed, kanaPassed, bossWins, battle, kanaTest, extra|
|V33_PlayerAuth|name, salt, password|
|V33_Inventory|owner, uid, id, price, extra|
|V33_PlayerPets|owner, index, name, nickname, feeds, active, wear, hat, extra|
|V33_PlayerFurniture|owner, uid, x, y, extra|
|V33_Products|id, name, price, category, icon, description, species, disabled, asset, extra|
|V33_Questions|id, lesson, prompt, answer, optionA, optionB, optionC, optionD, explanation, extra|
|V33_Meta|key, value|
|V33_Sessions|token, name, expiry|
|V33_Layouts|key, value|