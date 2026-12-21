/* Travel Studio 首頁（正式版）
   - 登入：Google／Apple／LINE（OAuth PKCE）或 Email 驗證碼（assets/auth.js）；匿名受邀者登入時改為綁定，保留同一個 uid
   - 所有寫入都呼叫資料庫 RPC，前端不直接寫資料表
   - 登入前的動作（建立、按心心、複製）先存在 sessionStorage，登入回來後接續執行 */
(function () {
'use strict';
const TS_ILLUSTRATIONS={"activity\u0000海岸列車／天空膠囊列車":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-cable.svg","place\u0000Busan X the Sky":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","activity\u0000Club D Oasis 汗蒸幕":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-spa.svg","food\u0000海景咖啡：BRONI 或 Dongbaek Dessert Cafe":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-cafe.svg","food\u0000大海鮑魚粥／自然島鹽麵包":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-snack.svg","activity\u0000Skyline Luge 斜坡滑車":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-park.svg","activity\u0000滑索體驗":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-park.svg","food\u0000Working Holiday／All Sunday Bagel":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-bowl.svg","place\u0000廣安里沙灘＆廣安大橋夜景":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","food\u0000晚餐：Seokhwayeon 或 83獬豸烤肉":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-bowl.svg","note\u0000先查釜山來回大邱、慶州的車次與末班車":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-note.svg","place\u0000西門市場（大邱）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-market.svg","place\u0000近代文化胡同（大邱）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","place\u0000金光石路（大邱）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","place\u0000大陵苑（慶州）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","place\u0000皇理團路（慶州）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","place\u0000瞻星臺（慶州）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-monument.svg","place\u0000東宮與月池（晚上）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","activity\u0000松島海上纜車":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-cable.svg","place\u0000白淺灘文化村":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","place\u0000甘川文化村":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","place\u0000BIFF 廣場／南浦商圈":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-market.svg","food\u0000小吃：Burger Yo／元祖糖餅":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-snack.svg","place\u0000新世界百貨 Centum City":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-market.svg","place\u0000Millac The Market／ZM-Millennial":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","food\u0000Solsot 釜飯":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-bowl.svg","food\u0000Busan Bada Sand／Momos Coffee":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-cafe.svg","transport\u0000依航班時間前往機場":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-flight.svg","transport\u0000抵達香港，先到尖沙咀住宿放行李":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-flight.svg","place\u0000星光大道":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-city.svg","place\u0000維多利亞港·尖沙咀海濱長廊":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-sea.svg","activity\u0000幻彩詠香江燈光秀（提早 15 分鐘到海濱長廊）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-sea.svg","food\u0000譚仔雲南米線":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-bowl.svg","food\u0000松記糖水（油麻地）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-bowl.svg","place\u0000旺角逛街":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-city.svg","food\u0000金華冰廳（太子）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-bowl.svg","food\u0000譚仔三哥米線":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-bowl.svg","food\u0000Owl's Choux 泡芙（尖沙咀 K11 附近）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-snack.svg","note\u0000晚上自由安排":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-note.svg","activity\u0000山頂纜車 → 山頂凌霄閣摩天台 428":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-cable.svg","place\u0000香港杜莎夫人蠟像館":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-city.svg","food\u0000Bakehouse 蛋塔（中環）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-snack.svg","food\u0000蘭芳園（中環）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-bowl.svg","place\u0000大館（中環）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-city.svg","place\u0000時代廣場（銅鑼灣）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-city.svg","food\u0000Shake Shack（時代廣場）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-bowl.svg","note\u0000從市區搭港鐵到欣澳轉迪士尼線，行李可先寄放或直接帶到官方飯店":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-note.svg","activity\u0000香港迪士尼樂園一日遊":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-park.svg","lodging\u0000入住迪士尼官方飯店":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-hotel.svg","food\u0000飯店早餐":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-cafe.svg","transport\u0000前往機場":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-flight.svg","transport\u0000抵達首爾":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-flight.svg","place\u0000明洞":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-city.svg","place\u0000惠化":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-city.svg","note\u0000景福宮留意休館日；韓服先確認租借時間、押金與歸還地點":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-note.svg","place\u0000景福宮":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-temple.svg","activity\u0000韓服體驗":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-park.svg","place\u0000北村韓屋村":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-temple.svg","place\u0000仁寺洞":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-city.svg","place\u0000三清洞":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-city.svg","activity\u0000滑雪場一日遊（含雪具租借）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-snow.svg","note\u0000訂之前確認費用是否包含雪板、雪鞋、雪衣褲、安全帽、纜車與教練":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-note.svg","note\u0000確認接駁巴士的集合點與出發時間，以及旅遊保險有沒有涵蓋滑雪":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-note.svg","place\u0000東大門設計廣場 DDP":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-city.svg","place\u0000東大門購物":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-market.svg","place\u0000南山首爾塔":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-city.svg","place\u0000買伴手禮":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-market.svg","transport\u0000前往仁川機場":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-flight.svg","transport\u0000新宿搭高速巴士到富士急樂園（約 2 小時，冬季與假日可能塞車）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-bus.svg","activity\u0000富士急樂園·NARUTO×BORUTO 富士木葉隱村":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-park.svg","note\u0000冬季部分設施可能因低溫或風雪暫停；只想逛木葉隱村、拍照，不一定要買一日通行券":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-note.svg","lodging\u0000Highland Resort Hotel & Spa 火影主題房（只接受網路預約）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-hotel.svg","activity\u0000河口湖租電動輔助腳踏車環湖":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-nature.svg","place\u0000大石公園":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-nature.svg","note\u0000租車不接受預約，帶護照現場租；冬天約 17:00 前還車，結冰或下雪不要騎":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-note.svg","lodging\u0000河口湖站附近飯店":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-hotel.svg","activity\u0000Mt. Fuji Ecokart 富士山電動小賽車（建議上午場）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-park.svg","activity\u0000山中湖 KABA 水陸兩用巴士":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-boat.svg","note\u0000KABA 在山中湖不是河口湖，移動抓 1 小時以上；強風或下雪可能停駛":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-note.svg","transport\u0000從山中湖直接搭巴士或電車回東京或前往機場，不必繞回河口湖":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-flight.svg","transport\u0000抵達東京，先到飯店放行李":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-flight.svg","lodging\u0000東京飯店（上野、東京車站或品川周邊，連住 5 晚）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-hotel.svg","place\u0000小網神社（財運御守）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-temple.svg","place\u0000兜神社（投資祈願）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-temple.svg","note\u0000兜神社沒有常駐人員，以參拜為主；御守在小網神社買。1、2 月週末人多，平日上午去":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-note.svg","activity\u0000壽司巴士 SUSHI BUS":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-park.svg","note\u0000SUSHI BUS 在東京車站旁的鍛冶橋停車場集合，不是一般公車月台":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-note.svg","note\u0000班機下午才到的話，神社與壽司巴士改排到其他天":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-note.svg","activity\u0000SHIBUYA SKY 透明手扶梯拍照（14:30 左右入場）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-park.svg","place\u0000澀谷散策":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-city.svg","activity\u0000寶可夢樂園 PokéPark KANTO 一日遊":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-park.svg","transport\u0000搭 JR 到櫻木町":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-train.svg","activity\u0000YOKOHAMA AIR CABIN 空中纜車（單程到運河公園）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-cable.svg","place\u0000紅磚倉庫":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-city.svg","place\u0000山下公園":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-nature.svg","food\u0000橫濱中華街":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-bowl.svg","place\u0000港口夜景與摩天輪":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-city.svg","transport\u0000搭電車到鎌倉":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-train.svg","activity\u0000Emobi 雙人電動三輪車（建議租 6 小時）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-park.svg","place\u0000鎌倉大佛":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-monument.svg","place\u0000長谷寺":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-temple.svg","place\u0000鎌倉高校前平交道":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-city.svg","place\u0000江之島":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-sea.svg","note\u0000鎌倉高校前拍照不要站在車道或鐵軌上；假日塞車，平日去比較順":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-note.svg","place\u0000東京買伴手禮":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-market.svg","transport\u0000抵達關西機場，前往神戶":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-flight.svg","transport\u0000從神戶搭高速巴士或渡輪到淡路島岩屋":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-boat.svg","place\u0000明石海峽大橋（岩屋港邊看橋）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-city.svg","place\u0000岩屋神社":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-temple.svg","food\u0000Awaji Burger 淡路島漢堡":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-snack.svg","lodging\u0000GRAND CHARIOT 北斗七星135° 火影忍者主題房":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-hotel.svg","note\u0000備選：租腳踏車、溫泉":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-note.svg","activity\u0000NARUTO＆BORUTO 忍里：主題設施與拍照":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-park.svg","food\u0000一樂拉麵（園區內）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-bowl.svg","transport\u0000下午或傍晚搭高速巴士回大阪":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-bus.svg","lodging\u0000Popway Residence Tennoji（大阪天王寺，連住 4 晚）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-hotel.svg","food\u0000晚餐：天王寺周邊，大阪燒或章魚燒":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-snack.svg","transport\u0000新大阪 → 名古屋：新幹線 NOZOMI 74（原規劃 07:30 左右，出發前核對車次）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-train.svg","transport\u0000名古屋轉地鐵與磁浮線 Linimo 到愛·地球博紀念公園":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-train.svg","activity\u0000吉卜力公園·大倉庫（指定入場時段）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-nature.svg","note\u0000大阪到園區轉車耗時，入場時段前留緩衝":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-note.svg","place\u0000園區其他區域或名古屋車站周邊（依票券與時間）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-city.svg","transport\u0000名古屋 → 新大阪：新幹線 NOZOMI 109（原規劃 20:49 左右，出發前核對車次）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-train.svg","transport\u0000從大阪搭電車再轉巴士到勝尾寺":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-train.svg","place\u0000勝尾寺：買達摩、蓋紀念章、拍照":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-temple.svg","place\u0000箕面瀑布（依天氣決定）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-nature.svg","note\u0000雨天步道濕滑，瀑布可以不去":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-note.svg","food\u0000晚餐：回大阪吃壽喜燒或和牛":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-bowl.svg","transport\u0000早上從大阪搭電車到京都":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-train.svg","activity\u0000和服租借":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-park.svg","place\u0000清水寺":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-temple.svg","place\u0000二年坂·三年坂":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-city.svg","place\u0000祇園：拍照、逛特色店家":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-temple.svg","note\u0000在最晚歸還時間前回到和服店，再回大阪":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-note.svg","activity\u0000Akiba Kart Osaka 公道卡丁車（原規劃 12:00–13:30）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-park.svg","note\u0000帶台灣駕照正本、日文譯本與護照；先確認保險與雨天取消規定":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-note.svg","place\u0000大阪購物、採買伴手禮":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-market.svg","food\u0000拉麵或章魚燒":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-snack.svg","transport\u0000晚上前往關西機場":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-flight.svg","transport\u0000抵達曼谷，前往飯店":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-flight.svg","lodging\u0000入住飯店（連住 4 晚，選 BTS 沿線或河畔）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-hotel.svg","place\u0000昭披耶河畔夜景（ICONSIAM 一帶）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-sea.svg","food\u0000ICONSIAM 室內水上市場 SookSiam 吃小吃":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-snack.svg","activity\u0000昭披耶河晚餐遊船（選項）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-boat.svg","note\u0000早點出發避開中午高溫；穿有袖上衣與過膝褲裙":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-note.svg","place\u0000大皇宮與玉佛寺":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-temple.svg","place\u0000臥佛寺 Wat Pho":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-temple.svg","transport\u0000搭渡輪過河到鄭王廟":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-boat.svg","place\u0000鄭王廟 Wat Arun":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-city.svg","food\u0000河畔餐廳看鄭王廟夕陽":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-bowl.svg","place\u0000暹羅商圈：Siam Paragon、Siam Center、centralwOrld":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-market.svg","food\u0000百貨美食街午餐":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-bowl.svg","activity\u0000泰式按摩或 SPA":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-spa.svg","food\u0000晚餐：冬蔭功、泰式炒河粉、芒果糯米":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-bowl.svg","food\u0000早午餐與咖啡廳（阿黎 Ari 或通羅 Thonglor 一帶）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-cafe.svg","note\u0000下午回飯店休息或泳池，傍晚再出門":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-note.svg","place\u0000夜市：喬德夜市 Jodd Fairs（出發前確認地點與營業日）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-market.svg","food\u0000夜市小吃：烤肉串、海鮮、泰式奶茶":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-cafe.svg","place\u0000超市或百貨買伴手禮":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-market.svg","transport\u0000抵達台南，先到住宿放行李":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-flight.svg","lodging\u0000台南市區住宿（中西區一帶，連住 2 晚）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-hotel.svg","food\u0000國華街·永樂市場小吃：碗粿、春捲、割包":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-snack.svg","place\u0000神農街老屋與燈籠":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-city.svg","place\u0000海安路藝術街":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-city.svg","food\u0000晚餐：鱔魚意麵、蝦捲或棺材板":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-bowl.svg","food\u0000早餐：牛肉湯（清晨就開，賣完為止）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-cafe.svg","place\u0000安平古堡":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-monument.svg","place\u0000安平樹屋·德記洋行":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-city.svg","food\u0000安平老街小吃：蝦餅、豆花、蜜餞":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-snack.svg","place\u0000漁光島看夕陽":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-sea.svg","note\u0000漁光島大眾運輸不方便，騎車或搭計程車；日落前到月牙灣":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-note.svg","place\u0000奇美博物館":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-monument.svg","place\u0000台南都會公園散步（博物館戶外園區）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-nature.svg","food\u0000午餐：博物館內餐廳或回市區":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-bowl.svg","transport\u0000返程：台鐵保安站，或高鐵台南站":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-train.svg","transport\u0000台北 → 伊斯坦堡（夜間航班）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-flight.svg","transport\u0000清晨抵達伊斯坦堡":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-flight.svg","transport\u0000搭車前往番紅花城（長程車）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-bus.svg","place\u0000番紅花城老城區（世界遺產）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-city.svg","place\u0000希德利克山丘觀景台（俯瞰老城）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-nature.svg","food\u0000番紅花茶與土耳其軟糖":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-cafe.svg","lodging\u0000番紅花城鄂圖曼老宅飯店":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-hotel.svg","transport\u0000搭車前往安卡拉":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-bus.svg","place\u0000土耳其國父紀念館（安卡拉）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-monument.svg","place\u0000圖茲鹽湖":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-nature.svg","transport\u0000搭車前往卡帕多奇亞":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-bus.svg","lodging\u0000卡帕多奇亞洞穴飯店（連住 2 晚）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-hotel.svg","activity\u0000熱氣球（清晨起飛，依天候決定）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-balloon.svg","place\u0000格雷梅露天博物館（世界遺產）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-monument.svg","place\u0000地下城（凱馬克利或代林庫尤）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-monument.svg","place\u0000帕夏貝精靈煙囪":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-nature.svg","place\u0000鴿子谷":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-nature.svg","place\u0000烏奇沙城堡夕陽":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-monument.svg","activity\u0000土耳其之夜民俗表演（選項）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-park.svg","note\u0000前一天熱氣球取消的話，今天清晨再排一次":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-note.svg","place\u0000蘇丹哈尼商隊驛站（絲路）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-city.svg","place\u0000梅夫拉納博物館（孔亞）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-monument.svg","transport\u0000搭車前往棉堡（長程車）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-bus.svg","lodging\u0000棉堡溫泉飯店":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-hotel.svg","place\u0000棉堡石灰棚（世界遺產）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-city.svg","place\u0000希拉波利斯古城":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-monument.svg","transport\u0000搭車前往艾菲索斯":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-bus.svg","place\u0000艾菲索斯古城：塞爾蘇斯圖書館、大劇場":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-monument.svg","place\u0000聖母瑪利亞之屋":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-city.svg","lodging\u0000庫薩達西或伊茲密爾住宿":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-hotel.svg","transport\u0000伊茲密爾 → 伊斯坦堡（國內線）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-flight.svg","activity\u0000博斯普魯斯海峽遊船":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-boat.svg","place\u0000獨立大街與塔克辛廣場":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-city.svg","place\u0000加拉達塔":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-city.svg","food\u0000撒鹽哥 Nusr-Et 牛排館（要另外訂位）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-bowl.svg","place\u0000藍色清真寺":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-temple.svg","place\u0000聖索菲亞清真寺":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-temple.svg","place\u0000地下水宮殿":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-city.svg","place\u0000托普卡匹皇宮":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-city.svg","place\u0000大巴扎":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-city.svg","place\u0000香料市場":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-market.svg","food\u0000晚餐：米其林指南推薦的土耳其料理":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-bowl.svg","transport\u0000依航班時間前往機場，伊斯坦堡 → 台北":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-flight.svg","transport\u0000台北 → 開羅（中途轉機）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-flight.svg","transport\u0000抵達開羅":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-flight.svg","place\u0000薩拉丁城堡與穆罕默德·阿里清真寺":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-temple.svg","place\u0000舊開羅科普特區":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-city.svg","note\u0000長途飛行後行程排鬆，早點休息":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-note.svg","place\u0000吉薩金字塔群":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","place\u0000人面獅身像":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-city.svg","activity\u0000騎駱駝看金字塔（選項）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","place\u0000大埃及博物館":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","activity\u0000金字塔聲光秀（選項）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","transport\u0000開羅 → 亞歷山大港（搭車）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-bus.svg","place\u0000龐貝柱與塞拉皮斯神殿遺址":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","place\u0000孔索卡法地下墓穴 Kom El Shoqafa":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","place\u0000亞歷山大圖書館":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-city.svg","place\u0000奎特貝城堡 Qaitbay（法羅斯燈塔舊址）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","food\u0000地中海海鮮":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-bowl.svg","transport\u0000回開羅":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-bus.svg","transport\u0000開羅 → 亞斯文（國內線）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-flight.svg","place\u0000亞斯文高壩":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-city.svg","place\u0000未完成的方尖碑":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","activity\u0000三桅帆船遊尼羅河":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-boat.svg","lodging\u0000尼羅河遊輪（連住 3 晚）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-hotel.svg","activity\u0000阿布辛貝神殿（清晨出發，選項）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","note\u0000中午前回到遊輪，啟航往康翁波":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-note.svg","place\u0000康翁波神殿 Kom Ombo（傍晚）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","note\u0000晚上在遊輪上，沿尼羅河北上":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-note.svg","place\u0000艾德芙神殿 Edfu（早上，常搭馬車前往）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","note\u0000遊輪過伊斯納水閘，下午抵達路克索":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-note.svg","place\u0000路克索神殿（傍晚點燈後）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","note\u0000遊輪最後一晚":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-note.svg","activity\u0000路克索熱氣球（清晨，選項）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-balloon.svg","place\u0000帝王谷":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","place\u0000哈姬蘇女王神殿 Hatshepsut":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","place\u0000曼農巨像":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-city.svg","place\u0000卡納克神殿":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg","transport\u0000搭車前往紅海赫加達 Hurghada（長程車）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-bus.svg","lodging\u0000紅海度假村（連住 2 晚）":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-hotel.svg","activity\u0000紅海浮潛或玻璃底船":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-sea.svg","note\u0000度假村自由活動":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-note.svg","transport\u0000赫加達 → 開羅":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-bus.svg","place\u0000哈利利市集":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-market.svg","food\u0000埃及國民美食 Koshari":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-bowl.svg","transport\u0000晚上前往機場":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-flight.svg","transport\u0000轉機返回台北":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-flight.svg"};
const TS_COVER_ILLUSTRATIONS={"釜山·大邱·慶州":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/1-city.svg","香港市區＋迪士尼":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/2-city.svg","首爾＋滑雪":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/3-city.svg","富士山·河口湖·山中湖":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/4-nature.svg","東京·橫濱·鎌倉":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/5-city.svg","大阪·京都·淡路島·吉卜力":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/6-city.svg","曼谷＋夜市":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/7-city.svg","台南·安平·奇美":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/8-temple.svg","土耳其經典環線":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/9-monument.svg","埃及古文明":"https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/10-monument.svg"};
const TS_ILLUSTRATION_PREFIX="https://travelstudio-v36-demo.vercel.app/assets/template-illustrations/";
const templateIllustration=i=>i&&Object.hasOwn(TS_ILLUSTRATIONS,i.kind+'\u0000'+i.title)?TS_ILLUSTRATIONS[i.kind+'\u0000'+i.title]:'';
const templateCoverIllustration=title=>Object.hasOwn(TS_COVER_ILLUSTRATIONS,title||'')?TS_COVER_ILLUSTRATIONS[title]:'';
const isTemplateIllustration=u=>typeof u==='string'&&u.startsWith(TS_ILLUSTRATION_PREFIX)&&/^\d+-[a-z]+\.svg$/.test(u.slice(TS_ILLUSTRATION_PREFIX.length));
const templateImageSrc=u=>isTemplateIllustration(u)?new URL('assets/template-illustrations/'+u.slice(TS_ILLUSTRATION_PREFIX.length),location.href).href:u;
const templateFallbackImage=img=>{const u=img.dataset.templateFallback;if(!isTemplateIllustration(u)||img.dataset.templateFallbackUsed)return false;img.dataset.templateFallbackUsed='1';img.alt='情境插圖 / Illustration';img.src=templateImageSrc(u);const credit=img.parentElement?.querySelector('small a[href^="/photo-credits.html#"]')?.parentElement;if(credit)credit.hidden=true;return true;};


const CFG = window.TS_CONFIG, I18N = window.TS_I18N;
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

/* ---------- 小工具 ---------- */
const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
};
const sess = {
  get(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } },
  set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { sessionStorage.removeItem(k); } catch (e) {} }
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (name, style) => `<svg class="ic" aria-hidden="true"${style ? ` style="${style}"` : ''}><use href="#${name}"/></svg>`;
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = v => { if (!v) return null; const [y, m, d] = v.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
const today = new Date();

let lang = store.get('ts-lang', (navigator.language || 'zh').toLowerCase().startsWith('zh') ? 'zh' : 'en');
let theme = store.get('ts-theme', 'paper');
const t = k => I18N[lang][k];

const THEMES = [["paper", "#F8F4E9", "#B86B45"], ["kraft", "#E8DDC5", "#A5794C"], ["peach", "#FFF0E8", "#DF8B7E"], ["sage", "#EAF0E7", "#8EA98F"], ["ocean", "#E6F1F7", "#7DAFCE"]];
const TACKS = ['#A33A2A', '#C9A86A', '#2E4B61', '#5E7A62'], WASHI = ['#8EA98F', '#DF8B7E', '#E6C56B', '#7DAFCE'];
const PENDING = 'ts-pending';

/* ---------- 狀態 ---------- */
let session = null, consented = false, termsVersion = '', trips = [], members = [], cities = [];
let aiOn = false, aiMode = 'waitlist', aiFree = 1, aiQuota = null, aiReqId = null, exploreOn = false, publicList = [], sortBy = 'likes', loaded = false, destSel = null, templates = [], tplPick = null;
const isFull = () => !!(session && !session.user.is_anonymous);
const isAnon = () => !!(session && session.user.is_anonymous);
const SH = window.TS_SHARE;
const inApp = () => SH.inApp();
const editorUrl = (id, extra) => `${CFG.EDITOR_PATH}?trip=${encodeURIComponent(id)}${extra || ''}`;

/* ---------- 錯誤處理 ---------- */
function errMsg(error) {
  if (!error) return t('errGeneric');
  const m = String(error.message || '');
  const known = t('errors');
  for (const k of Object.keys(known)) if (m.includes(k)) return known[k];
  if (/fetch|network|Failed to/i.test(m)) return t('errNetwork');
  return t('errGeneric');
}
async function rpc(name, args) {
  const { data, error } = await sb.rpc(name, args || {});
  if (error) { const e = new Error(error.message); e.code = error.code; e.raw = error; throw e; }
  return data;
}
let toastTimer;
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3000); }
function logEvent(name, trip, props) { if (!session) return; sb.rpc('log_event', { p_name: name, p_trip: trip || null, p_props: props || {} }).then(() => {}, () => {}); }

/* ---------- 資料載入 ---------- */
async function loadFlags() {
  const { data } = await sb.from('feature_flags').select('key,enabled,value');
  (data || []).forEach(f => {
    if (f.key === 'explore') exploreOn = !!f.enabled;
    if (f.key === 'ai_planner') { aiOn = !!f.enabled; aiMode = (f.value && f.value.mode) || 'waitlist'; aiFree = f.value && Number.isInteger(f.value.free_trials) ? Math.max(0, f.value.free_trials) : 1; }
    if (f.key === 'terms_version') termsVersion = typeof f.value === 'string' ? f.value : String(f.value || '');
  });
}
async function loadCities() {
  const { data } = await sb.from('places').select('id,slug,name_zh,name_en,country_zh,country_en,aliases').eq('level', 'city');
  cities = data || [];
}
async function loadConsent() {
  const rows = await rpc('my_consent');
  consented = (rows || []).some(r => r.purpose === 'service' && r.granted && r.terms_version === r.current_version);
  return rows || [];
}
async function loadTrips() {
  trips = await rpc('my_trips', { p_limit: 20 }) || [];
  members = [];
  if (trips[0]) {
    const { data } = await sb.from('collaborators').select('nickname,role').eq('trip_id', trips[0].id);
    members = data || [];
  }
}
async function loadPublic() {
  if (!exploreOn) return;
  try { publicList = await rpc('public_trips', { p_sort: sortBy, p_limit: 12 }) || []; } catch (e) { publicList = []; }
  renderExplore();
}
/* 起步模板：未登入也能看；沒有模板或讀取失敗時整區不顯示 */
async function loadTemplates() {
  try { templates = await rpc('template_trips_with_cover') || []; } catch (e) {
    try { templates = await rpc('template_trips') || []; } catch (err) { templates = []; }
  }
}

/* ---------- 登入 ---------- */
function redirectTo() { return location.origin + location.pathname; }
async function signIn(pending) {
  $('loginErr').classList.remove('show');
  if (pending) sess.set(PENDING, pending);
  // 匿名受邀者：綁定到同一個帳號（link），保留編輯紀錄；Email 驗證碼不會離開頁面，直接接續剛才的動作
  window.TS_AUTH.open({ sb, cfg: CFG, lang, ic, esc, link: isAnon(), redirectTo: redirectTo(),
    beforeRedirect:()=>sess.set(LOGIN_ACCEPT,{at:Date.now(),previous:session?.user.id||null,wasAnon:isAnon()}),
    onSignedIn: async s => {
      session = s;
      try { await recordLoginConsent(); await loadTrips(); } catch (e) {toast(errMsg(e));}
      render(); await resumePending();
    } });
}
function readOAuthError() {
  const q = new URLSearchParams(location.search), h = new URLSearchParams(location.hash.replace(/^#/, ''));
  const err = q.get('error') || h.get('error');
  if (!err) return false;
  history.replaceState(null, '', location.pathname);
  return true;
}
async function signOut() {
  await sb.auth.signOut();
  session = null; trips = []; members = []; consented = false; $('inlineConsent').hidden=true; consentNext=null; sess.del(LOGIN_ACCEPT);
  render(); toast(t('signedOut'));
}

/* ---------- 同意（FR-43） ---------- */
let consentNext=null;
const LOGIN_ACCEPT='ts-login-terms-accept';
async function recordLoginConsent(){
 if(!isFull())throw new Error('not_signed_in');
 await loadConsent();
 if(!consented){await rpc('record_consent',{p_stats:null,p_marketing:false});consented=true;}
 $('inlineConsent').hidden=true;
}
function askConsent(next){
 consentNext=next||null;
 const el=$('inlineConsent');el.hidden=false;el.scrollIntoView({block:'center'});$('inlineConsentAccept').focus();
}
$('inlineConsentAccept').addEventListener('click',async()=>{
 const btn=$('inlineConsentAccept');btn.disabled=true;
 try{await recordLoginConsent();const n=consentNext;consentNext=null;if(n)await n();}catch(e){toast(errMsg(e));}finally{btn.disabled=false;}
});
/* 需要完整帳號的動作：未登入 → 登入；未同意 → 同意；然後執行 */
function withAccount(pending, fn) {
  if (!isFull()) { toast(t('needLogin')); signIn(pending); return; }
  if (!consented) { askConsent(fn); return; }
  fn();
}

/* ---------- 下拉面板 ---------- */
function closePanels() {
  document.querySelectorAll('.panel.open').forEach(p => p.classList.remove('open'));
  document.querySelectorAll('[aria-expanded=true]:not(#dest)').forEach(b => b.setAttribute('aria-expanded', 'false'));
  document.querySelectorAll('.pc.menu-open').forEach(c => c.classList.remove('menu-open'));
}
function openPanel(btn, panel) {
  const open = !panel.classList.contains('open');
  closePanels(); panel.classList.toggle('open', open); btn.setAttribute('aria-expanded', open);
  const card = btn.closest('.pc'); if (card && open) card.classList.add('menu-open');
  return open;
}
['theme', 'menu', 'acct'].forEach(k => $(k + 'Btn').addEventListener('click', e => { e.stopPropagation(); openPanel($(k + 'Btn'), $(k + 'Panel')); }));
document.addEventListener('keydown', e => { if (e.key === 'Escape') closePanels(); });

function renderThemes() {
  $('themePanel').innerHTML = THEMES.map((th, i) => `<button role="menuitemradio" aria-checked="${th[0] === theme}" data-theme-k="${th[0]}"><span class="swatch" style="background:${th[1]};border-color:${th[2]}"></span>${t('themes')[i]}</button>`).join('');
}
$('themePanel').addEventListener('click', e => {
  const b = e.target.closest('[data-theme-k]'); if (!b) return;
  theme = b.dataset.themeK; store.set('ts-theme', theme); document.body.dataset.theme = theme; renderThemes(); closePanels();
});

/* ---------- 目的地：清單優先，找不到可自由輸入 ---------- */
const destEl = $('dest'), listEl = $('destList');
let acItems = [], acIndex = -1;
const norm = s => String(s || '').trim().toLowerCase();
const cityName = c => lang === 'zh' ? c.name_zh : c.name_en;
const cityCountry = c => lang === 'zh' ? c.country_zh : c.country_en;
const cityLabel = c => `${cityName(c)} · ${cityCountry(c)}`;
const cityKeys = c => [c.name_zh, c.name_en, c.country_zh, c.country_en, ...(c.aliases || [])];
function findCities(q) { q = norm(q); if (!q) return []; return cities.filter(c => cityKeys(c).some(v => norm(v).includes(q))).slice(0, 6); }
function exactCity(q) { q = norm(q); return cities.find(c => [c.name_zh, c.name_en, ...(c.aliases || [])].some(v => norm(v) === q)); }
function currentCity() { return destSel && destSel.id ? cities.find(c => c.id === destSel.id) : null; }
function openList() {
  const q = destEl.value.trim();
  acItems = findCities(q).map(c => ({ city: c })); if (q && !exactCity(q)) acItems.push({ free: q }); acIndex = -1;
  listEl.innerHTML = acItems.map((it, i) => it.city
    ? `<li role="option" id="ac-${i}" data-i="${i}" aria-selected="false"><span>${esc(cityName(it.city))}</span><span class="c">${esc(cityCountry(it.city))}</span></li>`
    : `<li role="option" id="ac-${i}" data-i="${i}" aria-selected="false" class="free">${esc(t('acFree')(it.free))}</li>`).join('');
  const show = acItems.length > 0; listEl.hidden = !show; destEl.setAttribute('aria-expanded', show); destEl.removeAttribute('aria-activedescendant');
}
function closeList() { listEl.hidden = true; destEl.setAttribute('aria-expanded', 'false'); destEl.removeAttribute('aria-activedescendant'); acIndex = -1; }
function setActive(i) {
  acIndex = i; listEl.querySelectorAll('li').forEach((li, k) => li.setAttribute('aria-selected', k === i));
  if (i >= 0) { destEl.setAttribute('aria-activedescendant', 'ac-' + i); const li = $('ac-' + i); if (li) li.scrollIntoView({ block: 'nearest' }); }
}
function choose(i) {
  const it = acItems[i]; if (!it) return;
  if (it.city) { destSel = { id: it.city.id }; destEl.value = cityName(it.city); } else destSel = { free: true };
  closeList(); renderDestState(); updatePreview();
}
function renderDestState() {
  const el = $('destState'), q = destEl.value.trim(), c = currentCity(); el.className = 'dest-state';
  if (c) { el.classList.add('ok'); el.innerHTML = `${ic('ti-circle-check')}<span>${esc(t('destOk')(cityLabel(c)))}</span>`; return; }
  if (!q) { el.innerHTML = ''; return; }
  if ((destSel && destSel.free) || !findCities(q).length) { el.classList.add('free'); el.innerHTML = `${ic('ti-pencil')}<span>${esc(t('destFree')(q))}</span>`; return; }
  el.classList.add('hint'); el.innerHTML = `${ic('ti-list-search')}<span>${esc(t('destHint'))}</span>`;
}
destEl.addEventListener('input', () => { destSel = null; $('errDest').classList.remove('show'); destEl.removeAttribute('aria-invalid'); openList(); renderDestState(); updatePreview(); });
destEl.addEventListener('focus', () => { if (destEl.value.trim() && !currentCity()) openList(); });
destEl.addEventListener('keydown', e => {
  if (listEl.hidden) { if (e.key === 'ArrowDown') { openList(); if (acItems.length) setActive(0); e.preventDefault(); } return; }
  if (e.key === 'ArrowDown') { setActive(Math.min(acIndex + 1, acItems.length - 1)); e.preventDefault(); }
  else if (e.key === 'ArrowUp') { setActive(Math.max(acIndex - 1, 0)); e.preventDefault(); }
  else if (e.key === 'Enter' && acIndex >= 0) { choose(acIndex); e.preventDefault(); }
  else if (e.key === 'Escape') { closeList(); e.stopPropagation(); }
});
destEl.addEventListener('blur', () => setTimeout(closeList, 120));
listEl.addEventListener('mousedown', e => e.preventDefault());
listEl.addEventListener('click', e => { const li = e.target.closest('li'); if (li) choose(+li.dataset.i); });

/* ---------- 建立行程表單 ---------- */
const startEl = $('startDate'), endEl = $('endDate'), nameEl = $('tripName'), partyEl = $('party');
startEl.value = iso(addDays(today, 14)); endEl.value = iso(addDays(today, 18));
startEl.min = iso(today); endEl.min = startEl.value;
function range() { const s = parse(startEl.value), e = parse(endEl.value); if (!s || !e) return null; return { s, e, n: Math.round((e - s) / 864e5) + 1 }; }
function updatePreview() {
  const r = range(), d = destEl.value.trim();
  $('preview').textContent = (r && r.n >= 1 && r.n <= 30) ? t('preview')(r.n, t('fmt')(r.s), `${pad(r.n)} ${t('fmt')(r.e)}`) : t('checkDates');
  nameEl.placeholder = (d && r && r.n >= 1) ? t('autoName')(d, r.n) : t('phName');
}
function renderParty() {
  for (const el of [partyEl, $('aiParty')]) { const v = el.value; el.innerHTML = t('partyOpts').map(([k, l]) => `<option value="${k}">${l}</option>`).join(''); el.value = v || ''; }
}
function clearDateErr() { $('errDate').classList.remove('show'); endEl.removeAttribute('aria-invalid'); }
startEl.addEventListener('input', () => { clearDateErr(); const s = parse(startEl.value), e = parse(endEl.value); if (s && e && e < s) endEl.value = iso(addDays(s, 4)); endEl.min = startEl.value || iso(today); updatePreview(); });
endEl.addEventListener('input', () => { clearDateErr(); updatePreview(); });

function readForm() {
  const q = destEl.value.trim(); let c = currentCity();
  if (!c) { c = exactCity(q); if (c) { destSel = { id: c.id }; destEl.value = cityName(c); } }
  return { dest: destEl.value.trim(), placeId: c ? c.id : null, start: startEl.value, end: endEl.value, party: partyEl.value || null, name: nameEl.value.trim() || nameEl.placeholder };
}
function writeForm(f) {
  destEl.value = f.dest || ''; destSel = f.placeId ? { id: f.placeId } : (f.dest ? { free: true } : null);
  if (f.start) startEl.value = f.start; if (f.end) endEl.value = f.end; partyEl.value = f.party || ''; nameEl.value = f.nameTyped || '';
  renderDestState(); updatePreview();
}
function validate() {
  let bad = false; const r = range(); closeList();
  if (!destEl.value.trim()) { $('errDest').classList.add('show'); destEl.setAttribute('aria-invalid', 'true'); bad = true; }
  const msg = !r ? t('errNone') : r.n < 1 ? t('errOrder') : r.n > 30 ? t('errMax') : '';
  if (msg) { $('errDate').textContent = msg; $('errDate').classList.add('show'); endEl.setAttribute('aria-invalid', 'true'); bad = true; }
  if (bad) (destEl.getAttribute('aria-invalid') ? destEl : endEl).focus();
  return !bad;
}
async function createTrip(f) {
  const btn = $('ctaBtn'); btn.classList.add('busy'); $('ctaTxt').textContent = t('creating');
  try {
    const id = await rpc('create_trip', { p_title: f.name, p_place_id: f.placeId, p_dest_text: f.dest, p_start: f.start, p_end: f.end, p_party: f.party });
    sess.del(PENDING);
    location.href = editorUrl(id);
  } catch (e) {
    if (/consent_required/.test(e.message)) { consented = false; askConsent(() => createTrip(f)); }
    else toast(errMsg(e));
  } finally { btn.classList.remove('busy'); renderCta(); }
}
$('tripForm').addEventListener('submit', e => {
  e.preventDefault();
  if (!validate()) return;
  const f = readForm(); f.nameTyped = nameEl.value.trim(); updatePreview();
  withAccount({ type: 'create', form: f }, () => createTrip(f));
});

/* ---------- 邀請連結 ---------- */
async function inviteLink(tripId) {
  const k = 'ts-inv-edit-' + tripId; let tok = sess.get(k);
  if (!tok) { tok = await rpc('create_invite', { p_trip: tripId, p_kind: 'edit' }); sess.set(k, tok); }
  return SH.inviteUrl(tripId, tok);
}
async function prepareInvite(tripId, title) {
  const box = $('invShare'); box.innerHTML = ''; box.dataset.trip = tripId;
  $('invHint').textContent = t('invPreparing');
  try {
    const link = await inviteLink(tripId);
    box.innerHTML = SH.sheet({ url: link, text: t('invText')(title).trim(), title, lang, ic, esc });
    $('invHint').textContent = t('invHint');
  } catch (e) { $('invHint').textContent = errMsg(e); }
}
function showInApp(focus) {
  const app = inApp(); $('inappBar').hidden = !app; if (!app) return;
  const href = SH.escapeHref(location.href);
  $('inappName').textContent = SH.appLabel(app);
  $('inappText').textContent = SH.L[lang].banner(SH.appLabel(app)) + ' ' + SH.escapeHint(lang);
  $('inappOpen').hidden = !href; if (href) $('inappOpen').href = href;
  if (focus) (href ? $('inappOpen') : $('inappCopy')).focus();
}
function copyText(s) {
  // 剪貼簿 API 在權限被擋時可能一直不回應；800ms 內沒完成就改用備用方式
  if (navigator.clipboard && window.isSecureContext) {
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 800));
    return Promise.race([navigator.clipboard.writeText(s), timeout]).catch(() => fallbackCopy(s));
  }
  fallbackCopy(s); return Promise.resolve();
}
function fallbackCopy(s) { try { const ta = document.createElement('textarea'); ta.value = s; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); } catch (e) {} }

/* ---------- 金額、時間格式 ---------- */
function fmtMoney(minor, cur) {
  if (minor == null || !cur) return '';
  let digits = 2; try { digits = new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits; } catch (e) {}
  return `${cur} ${(minor / Math.pow(10, digits)).toLocaleString('en-US', { maximumFractionDigits: digits })}`;
}
function relTime(ts) {
  const rtf = new Intl.RelativeTimeFormat(lang === 'zh' ? 'zh-Hant' : 'en', { numeric: 'auto' });
  const s = (new Date(ts) - Date.now()) / 1000, a = Math.abs(s);
  if (a < 60) return rtf.format(Math.round(s), 'second');
  if (a < 3600) return rtf.format(Math.round(s / 60), 'minute');
  if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour');
  return rtf.format(Math.round(s / 86400), 'day');
}
const hash = s => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };
function decor(id, i) { const h = hash(id); return { tack: TACKS[h % 4], washi: WASHI[(h >> 3) % 4], wl: (18 + (h % 45)) + '%', r: (i % 2 ? '.9deg' : '-1.2deg') }; }
function destLabel(x) { const c = x.place_slug && cities.find(c => c.slug === x.place_slug); return c ? cityName(c) : x.destination_text; }

/* ---------- 軟木板 ---------- */
const STEP_ICONS = ["ti-login-2", "ti-photo", "ti-user-plus", "ti-refresh"];
function boardFirstVisit() {
  return `<article class="note">
    <div class="note-tab" aria-hidden="true"></div><span class="note-label">${t('gLabel')}</span>
    <span class="chip">${t('gChip')}</span>
    <h2 id="boardTitle">${t('gTitle')}</h2>
    <p class="meta" style="font-size:14px">${t('gLead')}</p>
    <div class="steps">${t('steps').map((s, i) => `<div class="step"><p class="mono">0${i + 1}</p><h3>${ic(STEP_ICONS[i])}${s[0]}</h3><p class="meta">${s[1]}</p>${i === 2 ? `<button type="button" class="step-link" data-act="collab">${t('howJoin')} ${ic('ti-arrow-right')}</button>` : ''}</div>`).join('')}</div>
    ${isFull() ? `<p class="meta empty">${ic('ti-notebook')}${t('noTrips')}</p>` : ''}
  </article>`;
}
function cover(x) {
  return `<div class="cover"><div class="main-part"><p class="dest">${esc(destLabel(x))}</p></div><div class="stub">${ic('ti-ticket', 'font-size:20px')}${t('durStub')(x.days)}</div></div>`;
}
function myCard(x, i) {
  const d = decor(x.id, i), end = parse(x.end_date), start = parse(x.start_date);
  const icon = { private: 'ti-lock', link: 'ti-link', public: 'ti-world' }[x.visibility];
  const owner = x.role === 'owner';
  return `<article class="pc" style="--r:${d.r}">
    <i class="tack" style="background:${d.tack}"></i><i class="washi" style="left:${d.wl};background:${d.washi}"></i>
    ${cover(x)}
    <div class="pc-row"><h3>${esc(x.title)}</h3>
      <div class="right"><span class="vis">${ic(icon)}${t('vis')[x.visibility]}</span>
        <div class="pop"><button class="icob mini" data-act="toggle" data-target="m-${x.id}" aria-haspopup="true" aria-expanded="false" aria-label="${t('more')}">${ic('ti-dots')}</button>
          <div class="panel" id="m-${x.id}" role="menu">
            ${owner ? `<a role="menuitem" href="${editorUrl(x.id, '#share')}">${ic('ti-share')}${t('mShare')}</a>` : ''}
            <button role="menuitem" data-act="copyTrip" data-id="${x.id}">${ic('ti-copy')}${t('mCopy')}</button>
            ${owner ? `<div class="sepline"></div><button role="menuitem" class="danger" data-act="delTrip" data-id="${x.id}">${ic('ti-trash')}${t('mDelete')}</button>` : ''}
          </div></div></div></div>
    <p class="meta">${t('fmtShort')(start)} – ${t('fmtShort')(end)} · ${t('members')(x.members)}</p>
    <div class="pc-foot"><span class="meta">${t('planned')(x.planned_days, x.days)}</span><a href="${editorUrl(x.id)}" class="btn-dark">${t('resume')}</a></div>
  </article>`;
}
function boardReturning() {
  const r = trips[0], start = parse(r.start_date), end = parse(r.end_date), pct = Math.round(r.planned_days / r.days * 100);
  const money = fmtMoney(r.est_per_person_minor, r.currency);
  const av = members.slice(0, 3).map((m, i) => `<span style="background:${['#302A25', '#B86B45', '#5E7A62'][i]}">${esc((m.nickname || '?').slice(0, 1))}</span>`).join('') + (members.length > 3 ? `<span style="background:#8A7A6A">+${members.length - 3}</span>` : '');
  const others = trips.slice(1);
  return `<article class="note">
    <div class="note-tab" aria-hidden="true"></div><span class="note-label">${t('rLabel')}</span>
    <div class="note-head"><div class="left"><span class="chip">${t('rChip')}</span><span class="meta">${t('edited')(relTime(r.updated_at))}</span></div><span class="live"><i></i>${t('members')(r.members)}</span></div>
    <div class="resume">
      <div>
        <h2 id="boardTitle">${esc(r.title)}</h2>
        <p class="meta" style="font-size:14px">${t('fmt')(start)} – ${t('fmt')(end)}${money ? ' · ' + esc(t('budgetLine')(money)) : ''}</p>
        <div class="progress">
          <div class="progress-row meta"><span style="color:var(--ink)">${t('progLabel')}</span><b>${t('prog')(r.planned_days, r.days, pct)}</b></div>
          <div class="track" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${t('progLabel')}"><div class="fill" style="width:${pct}%"></div></div>
        </div>
        <div class="avatars">${av}</div>
      </div>
      <div class="actions">
        <a href="${editorUrl(r.id)}" class="btn-dark">${ic('ti-player-play')}${t('resume')}</a>
        ${r.role === 'owner' ? `<div class="pop"><button class="btn-light" type="button" data-act="toggle" data-target="invPanel" data-trip="${r.id}" aria-haspopup="true" aria-expanded="false">${ic('ti-user-plus')}${t('copyInvite')}</button>
          <div class="panel inv-panel" id="invPanel">
            <p class="hint" id="invHint">${t('invHint')}</p>
            <div id="invShare"></div>
          </div></div>` : ''}
      </div>
    </div>
  </article>
  ${others.length ? `<div class="sec"><b aria-hidden="true"></b><h2>${t('others')}</h2><div class="side"><span class="meta">${t('othersSide')}</span></div></div>
  <div class="cards">${others.map(myCard).join('')}</div>` : ''}`;
}
function publicCard(x, i) {
  const d = decor(x.id, i + 1);
  const n = Number(x.likes) || 0;
  return `<article class="pc" style="--r:${d.r}">
    <i class="tack" style="background:${d.tack}"></i><i class="washi" style="left:${d.wl};background:${d.washi}"></i>
    ${cover(x)}
    <div class="pc-row"><h3>${esc(x.title)}</h3></div>
    <p class="meta">${t('by')(esc(x.author || '—'), x.published_at ? t('fmtShort')(new Date(x.published_at)) : '')}</p>
    <div class="pc-foot"><div class="acts">
      <button class="like" data-act="like" data-id="${x.id}" aria-pressed="${!!x.liked_by_me}" aria-label="${t('likeLabel')(n)}">${ic(x.liked_by_me ? 'ti-heart-filled' : 'ti-heart')}${n}</button>
      <button class="btn-light btn-sm" data-act="exCopy" data-id="${x.id}">${ic('ti-copy')}${t('exCopy')}</button>
      <a class="btn-dark" style="min-height:36px;padding:0 12px;font-size:13px" href="${editorUrl(x.id, '&mode=read')}">${t('exView')}</a></div></div>
  </article>`;
}
/* 起步模板（沿用明信片樣式；有行程的旅人也可重複使用） */
function templateCard(x, i) {
  const d = decor(x.id, i + 1);
  const blurb = (lang === 'en' && x.blurb_en) ? x.blurb_en : (x.blurb_zh || '');
  return `<article class="pc tpl" style="--r:${d.r}">
    <i class="tack" style="background:${d.tack}"></i><i class="washi" style="left:${d.wl};background:${d.washi}"></i>
    <div class="cover"><div class="main-part tpl-main${/^https:\/\/[^\s<>"]+$/i.test(x.cover_url || '') ? ' has-photo' : ''}">${/^https:\/\/[^\s<>"]+$/i.test(x.cover_url || '') ? `<img class="tpl-photo" src="${esc(templateImageSrc(x.cover_url))}" data-template-fallback="${esc(templateCoverIllustration(x.title))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<span class="chip">${t('tplChip')}</span><p class="dest">${esc(destLabel(x))}</p></div><div class="stub">${ic('ti-ticket', 'font-size:20px')}${t('durStub')(x.days)}</div></div>
    <div class="pc-row"><h3>${esc(x.title)}</h3></div>
    ${blurb ? `<p class="meta">${esc(blurb)}</p>` : ''}
    <div class="pc-foot"><span></span><div class="acts">
      <a class="btn-light btn-sm" href="${editorUrl(x.id, '&mode=read')}">${t('exView')}</a>
      <button type="button" class="btn-dark" style="min-height:38px;padding:0 12px;font-size:13px" data-act="useTpl" data-id="${x.id}">${ic('ti-copy')}${t('tplUse')}</button></div></div>
  </article>`;
}
function templatesHtml() {
  if (!templates.length) return '';
  return `<div id="templates"><div class="sec"><b aria-hidden="true"></b><h2>${t('tplTitle')}</h2></div>
    <p class="meta tpl-lead">${t('tplLead')}</p>
    <div class="cards">${templates.map(templateCard).join('')}</div>
    <p class="meta tpl-foot">${t('tplFoot')}</p></div>`;
}
function renderExplore() {
  $('explore').hidden = !exploreOn;
  document.querySelectorAll('.js-explore').forEach(a => a.hidden = !exploreOn);
  if (!exploreOn) return;
  $('sortSeg').setAttribute('aria-label', t('sortLabel'));
  $('sortSeg').innerHTML = t('sorts').map(([k, l]) => `<button aria-pressed="${k === sortBy}" data-act="sort" data-k="${k}">${l}</button>`).join('');
  $('exCards').innerHTML = publicList.length ? publicList.map(publicCard).join('') : `<p class="meta">${t('exEmpty')}</p>`;
}
function renderCollab() {
  $('collabGrid').innerHTML = t('collab').map((c, i) => `<div><p class="mono">0${i + 1}</p><h3>${ic(c[0])}${c[1]}</h3><p class="meta">${c[2]}</p></div>`).join('');
}
function renderBoard() {
  if (!loaded) return;
  $('boardContent').innerHTML = ((isFull() && trips.length) ? boardReturning() : boardFirstVisit()) + templatesHtml();
  document.body.classList.toggle('returning', isFull() && trips.length > 0);
  $('tplJump').hidden = !templates.length;
  document.querySelectorAll('.js-templates').forEach(a => a.hidden = !templates.length);
  $('aiJump').hidden = !aiOn;
}
function renderCta() {
  $('ctaSeal').innerHTML = isFull() ? esc(t('seal')) : ic('ti-login-2');
  $('ctaTxt').textContent = isFull() ? t('cta') : t('ctaGuest');
  $('gateNote').hidden = isFull();
}

/* ---------- 對話框與帳號 ---------- */
let confirmFn = null;
function confirmBox(title, body, okText, fn) { $('cfTitle').textContent = title; $('cfBody').textContent = body; $('cfOk').textContent = okText; confirmFn = fn; $('confirmDlg').showModal(); }
$('cfOk').addEventListener('click', () => { $('confirmDlg').close(); const f = confirmFn; confirmFn = null; if (f) f(); });
async function openSettings() {
  try {
    const rows = await loadConsent();
    const get = p => (rows.find(r => r.purpose === p) || {}).granted;
    $('sStat').checked = !!get('stats');
    $('setVer').textContent = t('setVer')(termsVersion);
    $('setDlg').showModal();
  } catch (e) { toast(errMsg(e)); }
}
async function exportData() {
  try {
    const data = await rpc('export_my_data');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = 'travel-studio-my-data.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000); toast(t('exported'));
  } catch (e) { toast(errMsg(e)); }
}
function scrollToId(id) { const el = $(id); if (el) el.scrollIntoView({ block: 'start' }); }
function setNav(k) { document.querySelectorAll('.tabs a').forEach(a => { if (a.dataset.nav === k) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
function goMine() {
  if (!isFull()) { signIn({ type: 'mine' }); return; }
  setNav('mine'); scrollToId('mine'); if (!trips.length) toast(t('noTrips'));
}
async function refreshTrips() { try { await loadTrips(); } catch (e) { toast(errMsg(e)); } renderBoard(); }

/* ---------- 事件委派 ---------- */
document.addEventListener('click', async e => {
  const nav = e.target.closest('[data-nav]');
  if (nav) {
    e.preventDefault(); closePanels(); const k = nav.dataset.nav;
    if (k === 'mine') return goMine();
    if (k === 'collab') return $('collabDlg').showModal();
    setNav(k);
    if (k === 'plan') { scrollToId('plan'); destEl.focus({ preventScroll: true }); } else scrollToId(k);
    return;
  }
  const a = e.target.closest('[data-act]');
  if (!e.target.closest('.panel') && !(a && a.dataset.act === 'toggle')) closePanels();
  if (!a) return;
  const act = a.dataset.act, id = a.dataset.id;
  switch (act) {
    case 'toggle': {
      e.stopPropagation();
      const open = openPanel(a, $(a.dataset.target));
      if (open && a.dataset.target === 'invPanel') prepareInvite(a.dataset.trip, (trips[0] || {}).title || '');
      break;
    }
    case 'collab': $('collabDlg').showModal(); break;
    case 'copyTrip': {
      closePanels(); const x = trips.find(o => o.id === id);
      withAccount({ type: 'copy', id }, async () => {
        try { await rpc('copy_trip', { p_trip: id }); toast(t('copiedTrip')(x ? x.title : '')); await refreshTrips(); } catch (err) { toast(errMsg(err)); }
      });
      break;
    }
    case 'delTrip': {
      closePanels(); const x = trips.find(o => o.id === id);
      confirmBox(t('delTitle'), t('delBody')(x.title), t('delOk'), async () => {
        try { await rpc('delete_trip', { p_trip: id }); toast(t('deletedTrip')(x.title)); await refreshTrips(); } catch (err) { toast(errMsg(err)); }
      });
      break;
    }
    case 'mine': closePanels(); goMine(); break;
    case 'settings': closePanels(); openSettings(); break;
    case 'saveSettings':
      try { await rpc('set_stats_consent', { p_stats: $('sStat').checked }); $('setDlg').close(); toast(t('saved')); }
      catch (err) { toast(errMsg(err)); }
      break;
    case 'export': exportData(); break;
    case 'delAccount':
      $('setDlg').close();
      confirmBox(t('delAccTitle'), t('delAccBody'), t('delAccOk'), async () => {
        try { await rpc('delete_my_account'); await sb.auth.signOut(); session = null; trips = []; consented = false; render(); toast(t('accDeleted')); }
        catch (err) { toast(errMsg(err)); }
      });
      break;
    case 'logout': closePanels(); signOut(); break;
    case 'closeDlg': a.closest('dialog').close(); break;
    case 'retry': $('tripForm').requestSubmit(); break;
    case 'sort': sortBy = a.dataset.k; loadPublic(); break;
    case 'useTpl': openTemplate(id); break;
    case 'aiOpen': openAi(); break;
    case 'like':
      withAccount({ type: 'like', id }, async () => {
        try {
          const liked = await rpc('toggle_like', { p_trip: id });
          const x = publicList.find(p => p.id === id);
          if (x) { x.likes = Number(x.likes) + (liked ? 1 : -1); x.liked_by_me = liked; }
          renderExplore(); const b = document.querySelector(`[data-act="like"][data-id="${id}"]`); if (b) b.focus();
        } catch (err) { toast(errMsg(err)); }
      });
      break;
    case 'exCopy': {
      const x = publicList.find(p => p.id === id);
      withAccount({ type: 'exCopy', id }, async () => {
        try { await rpc('copy_trip', { p_trip: id }); toast(t('copiedTrip')(x ? x.title : '')); await refreshTrips(); } catch (err) { toast(errMsg(err)); }
      });
      break;
    }
  }
});
/* ---------- AI 幫你排行程（預留）：先記錄需求，產生行程之後再接 ---------- */
// 與資料庫 ai_list_clean 一致：去空白行、去重複（不分大小寫）、每項 60 字
const aiLines = v => { const seen = new Set(); return String(v || '').split(/\r?\n/).map(x => Array.from(x.replace(/\s+/g, ' ').trim()).slice(0, 60).join('')).filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())); };
function aiShow(done) { $('aiBody').hidden = !!done; $('aiDoneBox').hidden = !done; $('aiOk').hidden = !!done; $('aiCancel').textContent = t(done ? 'close' : 'cancel'); $('aiCancel').hidden = false; }
const aiGen = () => aiMode === 'generate';
// 免費試用與付費牆（v31）：AI 排行程是付費功能，每個帳號可以免費試用 aiFree 份「成功產生」的行程；用完顯示付費牆。
// 額度以資料庫為準（ai_plan_quota），真正擋下來的是伺服器認領需求的那一步；這裡只負責事先告知與顯示。
async function loadAiQuota() {
  if (!aiGen() || !isFull()) { aiQuota = null; return null; }
  try { aiQuota = await rpc('ai_plan_quota', {}); } catch (e) { aiQuota = null; }   // 還沒同意條款時讀不到，當成還不知道
  return aiQuota;
}
const aiBlocked = () => !!(aiGen() && isFull() && aiQuota && !aiQuota.entitled && aiQuota.left <= 0);
function renderAiTrial() {
  const el = $('aiTrialNote'); el.hidden = !aiGen(); if (el.hidden) return;
  const q = isFull() ? aiQuota : null;
  el.textContent = q ? (q.entitled ? t('aiTrialEntitled') : t('aiTrialLeft')(q.left)) : t('aiTrialGuest')(aiFree);
}
function showAiPaywall(from) {
  const q = aiQuota || { free: aiFree, notify: false };
  const act = q.notify
    ? `<p class="meta ai-note" id="aiPayDone">${esc(t('aiPayNotified'))} <button type="button" class="link-btn" id="aiPayOff">${esc(t('aiPayOff'))}</button></p>`
    : `<p><button type="button" class="btn-dark" id="aiPayOn">${ic('ti-bell')}${esc(t('aiPayOn'))}</button></p>`;
  $('aiDoneBox').innerHTML = `<div class="ai-done ai-pay"><h3>${esc(t('aiPayTitle'))}</h3><p class="meta">${esc(t('aiPayBody')(q.free))}</p>${act}</div>`;
  aiShow(true);
  const set = async on => {
    try { await rpc('ai_paid_notify', { p_on: on, p_lang: lang }); if (aiQuota) aiQuota.notify = on; showAiPaywall(); }
    catch (e) { toast(errMsg(e)); }
  };
  if ($('aiPayOn')) $('aiPayOn').addEventListener('click', () => set(true));
  if ($('aiPayOff')) $('aiPayOff').addEventListener('click', () => set(false));
  if (from) logEvent('ai_paywall_viewed', null, { from });
}
const aiPaywallShown = () => !$('aiDoneBox').hidden && !!$('aiDoneBox').querySelector('.ai-pay');
// AI 服務告知：generate 模式會把內容送到外部的 AI 服務，送出前在表單上說明送到哪一家（config.js 的 AI_PROVIDERS），並連到「資料處理地區及供應商」頁
const AI_VENDORS = { anthropic: { zh: 'Anthropic 的 Claude', en: 'Anthropic\u2019s Claude' }, openai: { zh: 'OpenAI', en: 'OpenAI' } };
function aiVendorNote() {
  const el = $('aiVendorNote'); el.hidden = !aiGen(); if (el.hidden) return;
  const en = lang === 'en';
  const names = (Array.isArray(CFG.AI_PROVIDERS) ? CFG.AI_PROVIDERS : []).filter(k => AI_VENDORS[k]).map(k => AI_VENDORS[k][en ? 'en' : 'zh']);
  el.innerHTML = `${esc(t('aiVendor')(names))} <a href="${en ? 'data-processing-en.html' : 'data-processing.html'}" target="_blank" rel="noopener">${esc(t('aiVendorMore'))}</a>`;
}
// 參考網址：一行一個，去空白與重複
function openAi(f) {
  const r = range(), c = currentCity();
  f = f || { dest: c ? cityName(c) : destEl.value.trim(), days: r && r.n >= 1 && r.n <= 30 ? r.n : '', start: startEl.value || '', party: partyEl.value || '', visit: [], eat: [], notes: '', urls: [] };
  $('aiDest').value = f.dest || ''; $('aiDays').value = f.days || ''; $('aiStart').value = f.start || ''; $('aiParty').value = f.party || '';
  $('aiVisit').value = (f.visit || []).join('\n'); $('aiEat').value = (f.eat || []).join('\n'); $('aiNotes').value = f.notes || '';
  $('aiUrls').value = (f.urls || []).join('\n'); $('aiUrls').placeholder = t('aiUrlsPh');
  $('aiLead').textContent = t(aiGen() ? 'aiLeadGen' : 'aiLead'); $('aiDlg').querySelector('.chip').textContent = t(aiGen() ? 'aiChipGen' : 'aiChip'); $('aiOk').textContent = t(aiGen() ? 'aiSubmitGen' : 'aiSubmit'); aiReqId = null;
  $('aiVisit').placeholder = t('aiVisitPh'); $('aiEat').placeholder = t('aiEatPh'); $('aiNotes').placeholder = t('aiNotesPh'); $('aiDest').placeholder = t('aiDestPh');
  aiVendorNote(); renderAiTrial();
  $('aiErr').classList.remove('show'); aiShow(false);
  if (!$('aiDlg').open) $('aiDlg').showModal();
  if (aiGen() && isFull()) {
    if (aiBlocked()) showAiPaywall('open');
    loadAiQuota().then(() => {                       // 背景再確認一次（可能在別的分頁用掉了，或剛被開通）
      if (!$('aiDlg').open) return;
      renderAiTrial();
      if (aiBlocked() && $('aiDoneBox').hidden) showAiPaywall('open');
      else if (!aiBlocked() && aiPaywallShown()) aiShow(false);
    });
  }
}
function readAi() {
  const dest = $('aiDest').value.trim(), c = exactCity(dest);
  return { dest, place: c ? c.id : null, days: parseInt($('aiDays').value, 10) || 0, start: $('aiStart').value || '', party: $('aiParty').value || '',
           visit: aiLines($('aiVisit').value), eat: aiLines($('aiEat').value), notes: $('aiNotes').value.trim(),
           urls: [...new Set($('aiUrls').value.split(/\r?\n/).map(x => x.trim()).filter(Boolean))] };
}
async function submitAi(f) {
  const btn = $('aiOk'); btn.classList.add('busy');
  try {
    if (aiGen()) { await loadAiQuota(); if (aiBlocked()) { showAiPaywall(aiPaywallShown() ? null : 'submit'); return; } }
    const id = await rpc('submit_ai_plan', { p_destination: f.dest, p_days: f.days, p_must_visit: f.visit, p_must_eat: f.eat,
      p_notes: f.notes || null, p_start: f.start || null, p_place: f.place || null, p_lang: lang, p_urls: f.urls || [], p_party: f.party || null });
    if (aiGen()) { aiReqId = id; btn.classList.remove('busy'); return generateAi(f); }
    const li = a => a.length ? esc(a.join('、')) : '—';
    $('aiDoneBox').innerHTML = `<div class="ai-done"><h3>${esc(t('aiDoneTitle'))}</h3><p class="meta">${esc(t('aiDone')(f.dest, f.days))}</p>
      <dl><dt>${esc(t('aiDoneVisit'))}</dt><dd>${li(f.visit)}</dd><dt>${esc(t('aiDoneEat'))}</dt><dd>${li(f.eat)}</dd></dl></div>`;
    aiShow(true); $('aiCancel').focus();
  } catch (err) { const el = $('aiErr'); el.textContent = errMsg(err); el.classList.add('show'); }
  finally { btn.classList.remove('busy'); }
}
// 產生行程：呼叫 /api/ai-plan（伺服器用這位使用者的登入憑證寫入資料庫），約 30–60 秒
async function generateAi(f) {
  const box = $('aiDoneBox');
  box.innerHTML = `<div class="ai-gen" role="status" aria-live="polite"><span class="ai-spin" aria-hidden="true"></span><div><h3>${esc(t('aiGenTitle'))}</h3><p class="meta">${esc(t('aiGenBody'))}</p></div></div>`;
  aiShow(true); $('aiCancel').hidden = true;
  let out = null;
  try {
    const { data } = await sb.auth.getSession();
    const res = await fetch('/api/ai-plan', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${data.session ? data.session.access_token : ''}` },
                                              body: JSON.stringify({ id: aiReqId }) });
    out = await res.json().catch(() => null);
  } catch (e) { out = null; }
  $('aiCancel').hidden = false;
  if (out && out.ok) {
    const extra = [out.travel ? t('aiGenTravel')(out.travel) : '', (out.blocked || []).length ? t('aiGenBlocked')(out.blocked.length) : '', (out.unread || []).length ? t('aiGenUnread')(out.unread.length) : '', !f.start ? t('aiGenNoDate') : ''].filter(Boolean);
    box.innerHTML = `<div class="ai-done"><h3>${esc(t('aiGenDoneTitle'))}</h3><p class="meta">${esc(t('aiGenDone')(out.items, out.sourced, out.estimated || 0))}</p>
      ${extra.map(x => `<p class="meta ai-note">${esc(x)}</p>`).join('')}
      <p><a class="btn-dark" id="aiOpenTrip" href="${editorUrl(out.trip_id)}">${ic('ti-player-play')}${esc(t('aiGenOpen'))}</a></p></div>`;
    $('aiOpenTrip').focus();
    refreshTrips();
    loadAiQuota().then(q => {
      renderAiTrial();
      if (!q || q.entitled || !$('aiOpenTrip')) return;
      $('aiOpenTrip').closest('p').insertAdjacentHTML('beforebegin', `<p class="meta ai-note" id="aiTrialAfter">${esc(t('aiTrialAfter')(q.left))}</p>`);
    });
    return;
  }
  const code = out && out.code;
  if (code === 'ai_trial_used') { await loadAiQuota(); renderAiTrial(); showAiPaywall('generate'); return; }
  const retry = !['ai_attempts_exceeded', 'ai_disabled', 'ai_already_generated', 'not_found'].includes(code);
  box.innerHTML = `<div class="ai-done"><h3>${esc(t('aiGenFailTitle'))}</h3><p class="meta">${esc((code && t('errors')[code]) || t('errors').ai_error)}</p>
    ${retry ? `<p class="meta">${esc(t('aiGenFail'))}</p><p><button type="button" class="btn-dark" id="aiRetry">${ic('ti-refresh')}${esc(t('aiRetry'))}</button></p>` : ''}</div>`;
  if (retry) $('aiRetry').addEventListener('click', () => generateAi(f));
}
$('aiForm').addEventListener('input', () => $('aiErr').classList.remove('show'));
$('aiForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = readAi(), el = $('aiErr');
  const bad = !f.dest ? 'aiErrDest' : (f.days < 1 || f.days > 30) ? 'aiErrDays' : null;
  if (bad) { el.textContent = t(bad); el.classList.add('show'); (bad === 'aiErrDest' ? $('aiDest') : $('aiDays')).focus(); return; }
  if (f.visit.length > 20 || f.eat.length > 20) { el.textContent = t('errors').too_many_items; el.classList.add('show'); return; }
  if (f.urls.some(u => !/^https:\/\/[^\s<>"]+$/i.test(u) || u.length > 2000)) { el.textContent = t('aiErrUrl'); el.classList.add('show'); $('aiUrls').focus(); return; }
  if (f.urls.length > 5) { el.textContent = t('aiErrUrlMax'); el.classList.add('show'); $('aiUrls').focus(); return; }
  el.classList.remove('show');
  if (!isFull()) $('aiDlg').close();   // 先關掉，登入視窗才不會疊在後面
  withAccount({ type: 'ai', form: f }, () => submitAi(f));
});

/* ---------- 起步模板：選出發日期 → 複製成自己的行程 ---------- */
function tplRangeText() {
  const s = parse($('tplStart').value); if (!s || !tplPick) return '';
  const e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + tplPick.days - 1);
  return t('tplRange')(t('fmt')(s), t('fmt')(e));
}
function openTemplate(id) {
  const x = templates.find(o => o.id === id); if (!x) return;
  withAccount({ type: 'tpl', id }, () => {
    tplPick = x;
    $('tplDlgLead').textContent = t('tplDlgLead')(x.title, x.days);
    $('tplStart').value = ''; $('tplStart').removeAttribute('aria-invalid');
    $('tplRange').textContent = ''; $('tplErr').classList.remove('show');
    $('tplDlg').showModal();
  });
}
$('tplStart').addEventListener('input', () => {
  $('tplErr').classList.remove('show'); $('tplStart').removeAttribute('aria-invalid');
  $('tplRange').textContent = tplRangeText();
});
$('tplOk').addEventListener('click', async () => {
  const v = $('tplStart').value;
  if (!tplPick || !parse(v)) { $('tplErr').classList.add('show'); $('tplStart').setAttribute('aria-invalid', 'true'); $('tplStart').focus(); return; }
  const btn = $('tplOk'); btn.classList.add('busy');
  try {
    const id = await rpc('use_template', { p_trip: tplPick.id, p_start: v });
    sess.del(PENDING);
    location.href = editorUrl(id);
  } catch (e) {
    if (/consent_required/.test(e.message)) { const again = tplPick.id; consented = false; $('tplDlg').close(); askConsent(() => openTemplate(again)); }
    else toast(errMsg(e));
  } finally { btn.classList.remove('busy'); }
});

$('loginBtn').addEventListener('click', () => signIn(null));

/* 登入回來後，接續登入前的動作 */
async function resumePending() {
  const p = sess.get(PENDING); if (!p) return;
  const run = async () => {
    sess.del(PENDING);
    if (p.type === 'create') { writeForm(p.form); await createTrip(p.form); }
    else if (p.type === 'like') document.querySelector(`[data-act="like"][data-id="${p.id}"]`)?.click();
    else if (p.type === 'exCopy' || p.type === 'copy') { try { await rpc('copy_trip', { p_trip: p.id }); await refreshTrips(); } catch (e) { toast(errMsg(e)); } }
    else if (p.type === 'mine') goMine();
    else if (p.type === 'tpl') openTemplate(p.id);
    else if (p.type === 'ai') { openAi(p.form); await submitAi(p.form); }
  };
  if (p.type === 'create') writeForm(p.form);
  if (!consented) askConsent(run); else await run();
}

/* ---------- 全頁渲染 ---------- */
function render() {
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  document.body.dataset.theme = theme;
   document.querySelectorAll('[data-i]').forEach(el => { const v = t(el.dataset.i); if (typeof v === 'string') el.textContent = v; });
   document.querySelectorAll('[data-i-label]').forEach(el => el.setAttribute('aria-label', t(el.dataset.iLabel)));
   document.querySelectorAll('[data-i-href]').forEach(el => { el.href = t(el.dataset.iHref); });
  $('dispatch').textContent = `${t('dispatch')} ${today.getFullYear()}-001`;
  $('stampBottom').textContent = t('stampBottom')(today.getFullYear());
  destEl.placeholder = t('phDest');
  const c = currentCity(); if (c) destEl.value = cityName(c);
  $('themeBtn').setAttribute('aria-label', t('themeLabel'));
  $('menuBtn').setAttribute('aria-label', t('menuLabel'));
  $('acctBtn').setAttribute('aria-label', t('acctLabel'));
  $('langZh').setAttribute('aria-pressed', lang === 'zh'); $('langEn').setAttribute('aria-pressed', lang === 'en');
  const full = isFull();
  $('loginBtn').hidden = full; $('acctWrap').hidden = !full;
  if (full) {
    const u = session.user, email = u.email || '', nm = (u.user_metadata && (u.user_metadata.full_name || u.user_metadata.name)) || email || (u.phone ? '••• ' + String(u.phone).slice(-4) : '');
    $('acctIni').textContent = (nm || '?').slice(0, 1).toUpperCase(); $('acctEmail').textContent = email || nm; $('acctWho').textContent = t('signedAs')(email || nm);
  }
  $('savedState').classList.toggle('off', !full); $('savedTxt').textContent = full ? t('saveOn') : t('saveOff');
  renderCta();
  showInApp(false);
  $('guideGrid').innerHTML = t('guide').map(g => `<div><h3>${g[0]}</h3><p class="meta">${g[1]}</p></div>`).join('');
  $('contactLink').href = lang === 'en' ? 'contact-en.html' : 'contact.html';   // 聯絡我們頁（條款要求公開的窗口與個資請求方式）
  $('year').textContent = today.getFullYear();
  renderBoard(); renderExplore(); renderCollab(); renderDestState(); renderParty(); renderThemes(); updatePreview();
}
function setLang(l) { lang = l; store.set('ts-lang', l); closeList(); render(); }
$('langZh').addEventListener('click', () => setLang('zh'));
$('langEn').addEventListener('click', () => setLang('en'));
$('inappCopy').addEventListener('click', async () => { await SH.copy(location.href); toast(t('urlCopied')); });
SH.bind(document, (ch) => {
  const tripId = ($('invShare') || {}).dataset ? $('invShare').dataset.trip : null;
  if (ch === 'copy') toast(t('invCopied'));
  if (tripId) logEvent('invite_copied', tripId, { channel: ch });
});

/* ---------- 啟動 ---------- */
async function init() {
  render();
  const oauthErr = readOAuthError();
  const acceptance=sess.get(LOGIN_ACCEPT);sess.del(LOGIN_ACCEPT);
  try {
    const { data } = await sb.auth.getSession(); session = data.session;
    await Promise.all([loadFlags().catch(() => {}), loadCities().catch(() => {}), loadTemplates()]);
    if (isFull()) {
      await loadConsent();
      if(!oauthErr&&acceptance&&Date.now()-acceptance.at<10*60*1000&&(!acceptance.previous||acceptance.previous!==session.user.id||acceptance.wasAnon))await recordLoginConsent();
      await Promise.all([loadTrips(),loadAiQuota()]);
    }
  } catch (e) { toast(errMsg(e)); }
  loaded = true; render();
  if (oauthErr) {
    const p = sess.get(PENDING);
    if (p && p.type === 'create') { writeForm(p.form); $('loginErr').classList.add('show'); }
    sess.del(PENDING);
  } else if (isFull()) await resumePending();
  // 從模板的閱讀頁按「用這份開始」回到首頁：index.html?tpl=<行程ID>
  const tplParam = new URLSearchParams(location.search).get('tpl');
  if (tplParam) {
    history.replaceState(null, '', location.pathname);
    if (templates.some(o => o.id === tplParam)) { scrollToId('templates'); openTemplate(tplParam); }
  }
  if (exploreOn) loadPublic();
  sb.auth.onAuthStateChange((ev, s) => {
    const was = isFull(); session = s;
    if (was !== isFull()) { (isFull() ? Promise.all([loadConsent(), loadTrips(), loadAiQuota()]) : Promise.resolve(aiQuota = null)).catch(() => {}).then(render); }
  });
}
init();
document.addEventListener('error',e=>{const img=e.target;if(img instanceof HTMLImageElement&&img.classList.contains('tpl-photo'))templateFallbackImage(img);},true);
})();
