/* Travel Studio 行程編輯器（正式版）
   讀取：get_trip（非成員看到遮蔽後的公開版本）
   寫入：只呼叫 RPC；修改帶欄位版本，伺服器偵測同欄位衝突（FR-15）
   同步：Supabase Realtime 有變動就重新讀取；連不上時改為每 20 秒輪詢；離線時修改排隊（FR-04）
   在線狀態：Realtime presence 顯示誰在線、正在編輯哪張卡 */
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

const TS_TEMPLATE_PHOTO_CREDITS={"https://commons.wikimedia.org/wiki/Special:FilePath/Centum_City%2C_Busan.jpg?width=960":{"id":"photo-1","author":"Chris Yunker","license":"CC BY-SA 2.0","caption":"釜山 Centum City 百貨外觀"},"https://commons.wikimedia.org/wiki/Special:FilePath/Tai_Kwun_from_Hongkong_-_Aug_2023.jpg?width=960":{"id":"photo-2","author":"HGShg","license":"CC BY-SA 4.0","caption":"香港大館建築群"},"https://commons.wikimedia.org/wiki/Special:FilePath/Myeongdong_street.jpg?width=960":{"id":"photo-3","author":"Izzatfikry99","license":"CC BY 4.0","caption":"明洞街景"},"https://commons.wikimedia.org/wiki/Special:FilePath/Ski_slopes_of_YongPyong_Resort%2C_2013-03-10.jpg?width=960":{"id":"photo-4","author":"Kalatpadai","license":"CC0 1.0","caption":"韓國龍平滑雪場（滑雪活動示意，非指定場地）"},"https://commons.wikimedia.org/wiki/Special:FilePath/Mount_Fuji_from_Oishi_Park.jpg?width=960":{"id":"photo-5","author":"Alpsdake","license":"CC BY-SA 4.0","caption":"大石公園望河口湖及富士山"},"https://commons.wikimedia.org/wiki/Special:FilePath/Koami_Shrine%2C_Nihonbashi-Koamich%C5%8D%2C_Tokyo_-_Feb_10%2C_2026.jpg?width=960":{"id":"photo-6","author":"Ken Marshall","license":"CC BY 4.0","caption":"東京小網神社"},"https://commons.wikimedia.org/wiki/Special:FilePath/Exterior_-_Tokyo_Station_Marunouchi_Building_-_DSC09896.JPG?width=960":{"id":"photo-7","author":"Daderot","license":"CC0 1.0","caption":"東京車站丸之內外觀（採買區域示意）"},"https://commons.wikimedia.org/wiki/Special:FilePath/Dotonbori_Street_at_Night.jpg?width=960":{"id":"photo-8","author":"Ethan Doyle White","license":"CC BY-SA 4.0","caption":"大阪道頓堀／心齋橋商圈街景（購物區域示意）"},"https://commons.wikimedia.org/wiki/Special:FilePath/Siam_Paragon_New.jpg?width=960":{"id":"photo-9","author":"TunTunWin","license":"CC BY 2.0","caption":"曼谷 Siam Paragon 外觀"},"https://commons.wikimedia.org/wiki/Special:FilePath/2010-02-18_Angping_Tree_House.jpg?width=960":{"id":"photo-10","author":"eazytraveler","license":"CC BY 2.0","caption":"安平樹屋"},"https://commons.wikimedia.org/wiki/Special:FilePath/Ankara_An%C4%B1tkabir.jpg?width=960":{"id":"photo-11","author":"Gulceacet","license":"CC BY-SA 4.0","caption":"安卡拉國父紀念館"},"https://commons.wikimedia.org/wiki/Special:FilePath/MevlanaMuseum.jpg?width=960":{"id":"photo-12","author":"Niels Elgaard Larsen","license":"CC BY-SA 3.0","caption":"孔亞梅夫拉納博物館"},"https://commons.wikimedia.org/wiki/Special:FilePath/Muhamed_Ali_Mosque.jpg?width=960":{"id":"photo-13","author":"Hesham Ebaid","license":"CC0 1.0","caption":"開羅穆罕默德·阿里清真寺"},"https://commons.wikimedia.org/wiki/Special:FilePath/Unfinished_Obelisk_at_Aswan.JPG?width=960":{"id":"photo-14","author":"Glenn Ashton","license":"CC BY-SA 3.0","caption":"亞斯文未完成的方尖碑"},"https://commons.wikimedia.org/wiki/Special:FilePath/Luxor_Temple_at_night.jpg?width=960":{"id":"photo-15","author":"Sandy Gamal","license":"CC BY-SA 4.0","caption":"路克索神殿夜間石柱"},"https://commons.wikimedia.org/wiki/Special:FilePath/Khan_El-Khalili.jpg?width=960":{"id":"photo-16","author":"Peter Astbury","license":"CC BY 3.0","caption":"開羅哈利利市集"},"https://commons.wikimedia.org/wiki/Special:FilePath/Gwanghwamun_(%EA%B4%91%ED%99%94%EB%AC%B8).jpg?width=960":{"id":"photo-17","author":"Noh Mun Duek","license":"CC BY-SA 4.0","caption":"景福宮光化門"},"https://commons.wikimedia.org/wiki/Special:FilePath/Yokohama_Red_Brick_Warehouse-1.jpg?width=960":{"id":"photo-18","author":"KENPEI","license":"CC BY-SA 4.0","caption":"橫濱紅磚倉庫"},"https://commons.wikimedia.org/wiki/Special:FilePath/The_Great_Buddha_of_Kamakura_(Daibutsu).jpg?width=960":{"id":"photo-19","author":"Ray in Manila","license":"CC BY 2.0","caption":"鎌倉大佛"},"https://commons.wikimedia.org/wiki/Special:FilePath/Reclining_Buddha_Temple_Bangkok.jpg?width=960":{"id":"photo-20","author":"Philip Nalangan","license":"CC BY 4.0","caption":"曼谷臥佛寺"},"https://commons.wikimedia.org/wiki/Special:FilePath/Hagia_Sophia_Istanbul_July_2022-2.jpg?width=960":{"id":"photo-21","author":"Alvesgaspar","license":"CC BY-SA 4.0","caption":"聖索菲亞清真寺外觀"},"https://commons.wikimedia.org/wiki/Special:FilePath/The_Great_Sphinx%2C_Giza%2C_GG%2C_EGY_(47902649251).jpg?width=960":{"id":"photo-22","author":"Warren LeMay","license":"CC0 1.0","caption":"吉薩人面獅身像"},"https://commons.wikimedia.org/wiki/Special:FilePath/Luxor_Temple_of_Hatshepsut_A.jpg?width=960":{"id":"photo-23","author":"Wouter Hagens","license":"CC BY-SA 3.0","caption":"哈姬蘇女王神殿"}};
function templatePhotoCredit(url){const c=Object.hasOwn(TS_TEMPLATE_PHOTO_CREDITS,url||'')?TS_TEMPLATE_PHOTO_CREDITS[url]:null;return c?'<small style="display:block;font-size:10px;line-height:1.4;margin:4px 0;overflow-wrap:anywhere"><a href="/photo-credits.html#'+c.id+'" target="_blank" rel="noopener noreferrer">'+esc(c.author+' · '+c.license+' · '+c.caption)+'</a></small>':'';}

const CFG = window.TS_CONFIG, I18N = window.TS_I18N_EDITOR, SH = window.TS_SHARE, AUTH = window.TS_AUTH;
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
});

/* ---------- 小工具 ---------- */
const $ = id => document.getElementById(id);
const store = { get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ic = (n, st) => `<svg class="ic" aria-hidden="true"${st ? ` style="${st}"` : ''}><use href="#${n}"/></svg>`;
const parse = v => { const [y, m, d] = String(v).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const toMin = s => { if (!s) return null; const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
const hhmm = s => s ? String(s).slice(0, 5) : '';
const fromMin = n => { n = ((n % 1440) + 1440) % 1440; return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; };
const durTxt = n => n >= 60 ? `${Math.floor(n / 60)}h${n % 60 ? ` ${n % 60}m` : ''}` : `${n}m`;
const safeUrl = u => /^https:\/\/[^\s<>"]+$/i.test(u || '');
let lang = store.get('ts-lang', (navigator.language || 'zh').toLowerCase().startsWith('zh') ? 'zh' : 'en');
let theme = store.get('ts-theme', 'paper');
const t = k => I18N[lang][k];
const THEMES = ['paper', 'kraft', 'peach', 'sage', 'ocean'];
const KIND_ICON = { place: 'ti-map-pin', food: 'ti-tools-kitchen-2', activity: 'ti-flag', lodging: 'ti-bed', transport: 'ti-car', note: 'ti-note' };
const MODE_ICON = { walk: 'ti-walk', train: 'ti-train', bus: 'ti-bus', taxi: 'ti-car', flight: 'ti-plane', boat: 'ti-ship' };
const TAPES = ['#8EA98F', '#DF8B7E', '#C9733B', '#7DAFCE', '#E6C56B'];
// 車程（v35）：寫在「站」自己的卡片上（extra.leg_min 分鐘、leg_mode 方式、leg_est＝AI 預估），意思是「從上一站過來」
const LEG_KINDS = ['place', 'food', 'activity', 'lodging'];
// 這張卡片要顯示的車程分鐘數：有填，而且當天前面真的有一站（排在當天第一站時不顯示）；沒有就回 0
function legOf(i, list) {
  const m = +(i.extra && i.extra.leg_min) || 0;
  if (!m || !LEG_KINDS.includes(i.kind)) return 0;
  return list.slice(0, list.indexOf(i)).some(x => LEG_KINDS.includes(x.kind)) ? m : 0;
}
const legText = ex => t('legFrom')(ex.leg_mode && t('modes')[ex.leg_mode] ? t('modes')[ex.leg_mode] : '', ex.leg_min);
const CURRENCIES = ['TWD', 'JPY', 'KRW', 'THB', 'HKD', 'MOP', 'SGD', 'MYR', 'IDR', 'VND', 'CNY', 'USD', 'EUR', 'GBP', 'AUD'];

/* ---------- 狀態 ---------- */
const params = new URLSearchParams(location.search);
const tripId = params.get('trip');
const wantRead = params.get('mode') === 'read';
let data = null, session = null, dayIdx = 0, reading = false, budgetUnit = 'pp';
let channel = null, pollTimer = null, reloadTimer = null, online = {}, myEditing = null;
const queue = [];   // 離線或連線失敗時排隊的寫入
let syncState = 'saved';

const role = () => data && data.role;
const canEdit = () => role() === 'owner' || role() === 'editor';
const isOwner = () => role() === 'owner';
const days = () => (data ? data.days : []);
const day = () => days()[dayIdx];
const items = () => (data ? data.items : []);
const itemsOf = dayId => items().filter(i => i.day_id === dayId).sort((a, b) => a.sort - b.sort);
const memberName = uid => { const m = (data.members || []).find(m => m.user_id === uid); return m ? m.nickname : ''; };
const tripStarted = () => data && (new Date() >= new Date(parse(data.trip.start_date).getTime() - 864e5));

/* ---------- 錯誤與提示 ---------- */
function errMsg(e) {
  const m = String((e && e.message) || ''), k = t('errors');
  for (const key of Object.keys(k)) if (m.includes(key)) return k[key];
  if (/fetch|network|Failed to/i.test(m)) return t('errNetwork');
  return t('errGeneric');
}
const isNetErr = e => /fetch|network|Failed to|Load failed/i.test(String((e && e.message) || '')) || !navigator.onLine;
let toastTimer;
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 3200); }
async function rpc(name, args) {
  const { data: d, error } = await sb.rpc(name, args || {});
  if (error) { const e = new Error(error.message); e.raw = error; throw e; }
  return d;
}
function setSync(s) {
  syncState = s;
  const el = $('sync'); if (!el) return;
  el.className = 'sync ' + s;
  el.tabIndex = queue.length ? 0 : -1;
  if (queue.length) el.title = lang === 'zh' ? '開啟待同步資料復原' : 'Open pending edit recovery'; else el.removeAttribute('title');
  el.innerHTML = `<i></i>${t('sync')[s]}${queue.length && s === 'offline' ? ` · ${queue.length}` : ''}`;
}

/* ---------- 寫入（排隊、重試） ---------- */
const retryable = new Set(['add_memo','duplicate_item','toggle_stamp','add_day','add_item','update_item','delete_item','move_item','set_visit','set_experience','set_review','delete_memo','update_trip','remove_day','set_day_subtitle','create_stamp_type','delete_stamp_type','set_share_page','set_visibility','remove_collaborator','revoke_invites','expense_save','expense_delete','split_enable','fx_rate_set','settlement_mark','settlement_undo','participant_remove']);
let queueScope = null, flushing = false, pendingWrites = 0, fallbackLock = Promise.resolve();
function queueDb() {
  return new Promise((resolve,reject) => {
    const r = indexedDB.open('ts-editor-outbox',1);
    r.onupgradeneeded = () => r.result.createObjectStore('queues');
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function queueStorage(scope, value) {
  const db = await queueDb();
  try {
    return await new Promise((resolve,reject) => {
      const tx = db.transaction('queues',value === undefined ? 'readonly' : 'readwrite');
      const store = tx.objectStore('queues');
      const r = value === undefined ? store.get(scope) : store.put(value,scope);
      tx.oncomplete = () => resolve(r.result);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('outbox_failed'));
    });
  } finally { db.close(); }
}
// Atomic read-modify-write avoids lost updates even without Web Locks.
async function mutateQueue(scope, change) {
  const db = await queueDb();
  try {
    return await new Promise((resolve,reject) => {
      const tx = db.transaction('queues','readwrite');
      const store = tx.objectStore('queues');
      let next;
      const r = store.get(scope);
      r.onsuccess = () => {
        try { next = change(Array.isArray(r.result) ? r.result : []); store.put(next,scope); }
        catch(e) { tx.abort(); reject(e); }
      };
      tx.oncomplete = () => resolve(next);
      tx.onerror = tx.onabort = () => reject(tx.error || new Error('outbox_failed'));
    });
  } finally { db.close(); }
}
async function updateQueue(scope, change) {
  const next = await mutateQueue(scope,change);
  if (queueScope === scope && session?.user.id + ':' + tripId === scope) queue.splice(0,queue.length,...next);
  return next;
}
async function restoreQueue(force = false) {
  const scope = session && session.user.id + ':' + tripId;
  if (!scope || (!force && scope === queueScope)) return;
  const saved = await queueStorage(scope);
  queue.splice(0,queue.length,...(Array.isArray(saved) ? saved : []));
  queueScope = scope;
  if (queue.length) setSync('offline');
}
async function sendOperation(op) {
  if (retryable.has(op.name)) return rpc('editor_write_once',{p_operation:op.id,p_action:op.name,p_args:op.args});
  return rpc(op.name,op.args);
}
function withQueueLock(scope, work) {
  if (!scope) return Promise.reject(new Error('not_signed_in'));
  const run = async () => {
    if (scope !== session?.user.id + ':' + tripId) throw new Error('not_signed_in');
    await restoreQueue(true);
    return work();
  };
  if (navigator.locks) return navigator.locks.request('ts-outbox:' + scope, {mode:'exclusive'}, run);
  // Older browsers serialize locally; atomic IndexedDB edits and server receipts protect cross-tab retries.
  const next = fallbackLock.then(run,run);
  fallbackLock = next.catch(() => {});
  return next;
}
async function write(name,args,opts) {
  if (!retryable.has(name)) return writeLocked(name,args,opts);
  const scope = session && session.user.id + ':' + tripId;
  return withQueueLock(scope, () => writeLocked(name,args,opts)).catch(e => { toast(errMsg(e)); throw e; });
}
async function writeLocked(name,args,opts) {
  opts = opts || {};
  if (!retryable.has(name)) {
    if (!navigator.onLine) { const e = new Error('network'); toast(errMsg(e)); throw e; }
    setSync('saving');
    try { const r = await rpc(name,args); setSync('saved'); if (!opts.noReload) scheduleReload(0); return r; }
    catch(e) { setSync('saved'); toast(errMsg(e)); throw e; }
  }
  if (pendingWrites || flushing) { const e = new Error('write_in_progress'); toast(errMsg(e)); throw e; }
  pendingWrites++;
  try {
    await restoreQueue();
    if (!queueScope || queueScope !== session?.user.id + ':' + tripId) throw new Error('not_signed_in');
    const scope = queueScope;
    const op = {id:crypto.randomUUID(),name,args};
    await updateQueue(scope, list => [...list,op]);
    if (!navigator.onLine || queue.length > 1) { setSync('offline'); if (navigator.onLine) setTimeout(flushQueue,0); return null; }
    setSync('saving');
    let result;
    try { result = await sendOperation(op); }
    catch(e) {
      if (isNetErr(e)) { setSync('offline'); toast(t('queued')); return null; }
      await updateQueue(scope,list => list.filter(x => x.id !== op.id)); setSync('saved'); throw e;
    }
    await updateQueue(scope,list => list.filter(x => x.id !== op.id));
    setSync('saved'); if (!opts.noReload) scheduleReload(0); return result;
  } catch(e) { toast(errMsg(e)); throw e; }
  finally { pendingWrites--; }
}
async function flushQueue() {
  if (!navigator.onLine || !session) return;
  const scope = session.user.id + ':' + tripId;
  try { await withQueueLock(scope, flushQueueLocked); } catch(e) { toast(errMsg(e)); }
}
async function flushQueueLocked() {
  if (flushing || pendingWrites || !navigator.onLine || !session || !queueScope || queueScope !== session.user.id + ':' + tripId) return;
  flushing = true;
  const scope = queueScope;
  try {
    while (queue.length && session && scope === session.user.id + ':' + tripId) {
      const op = queue[0];
      if (op.conflict?.length) { setSync('conflict'); return; }
      setSync('saving');
      try {
        const result = await sendOperation(op);
        if (result?.conflicts?.length) {
          await updateQueue(scope,list => list.map(x => x.id === op.id ? {...x, conflict:result.conflicts} : x));
          setSync('conflict'); toast(lang === 'zh' ? '離線修改有衝突，請先匯出待同步資料。' : 'Offline edit conflict. Export pending edits before resolving.');
          return;
        }
      }
      catch(e) { setSync('offline'); toast(errMsg(e)); return; }
      await updateQueue(scope,list => list.filter(x => x.id !== op.id));
    }
    setSync(queue.length ? 'offline' : 'saved'); scheduleReload(0);
  } catch(e) { setSync('offline'); toast(errMsg(e)); }
  finally { flushing = false; }
}
// Retry retained operations when returning to the page. Never silently discard a failed replay.
window.addEventListener('focus', () => { if (navigator.onLine && session) flushQueue(); });
window.addEventListener('online', flushQueue);
window.TS_OUTBOX = {
  async exportPending() {
    const scope = session && session.user.id + ':' + tripId;
    return withQueueLock(scope, async () => JSON.stringify({version:1,scope,operations:queue},null,2));
  },
  retry: flushQueue,
  async discard(id) {
    const scope = session && session.user.id + ':' + tripId;
    return withQueueLock(scope, async () => {
      if (!queue.some(op => op.id === id)) return false;
      await updateQueue(scope,list => list.filter(op => op.id !== id));
      setSync(queue.length ? 'offline' : 'saved');
      return true;
    });
  }
};
// Recovery is accessible from the existing sync indicator; normal layout stays unchanged.
async function openOutboxRecovery() {
  if (!session || !canEdit()) return;
  const snapshot = JSON.parse(await window.TS_OUTBOX.exportPending());
  if (!snapshot.operations.length) return;
  let dlg = document.getElementById('outboxRecovery');
  if (!dlg) {
    dlg = document.createElement('dialog'); dlg.id = 'outboxRecovery'; dlg.className = 'dlg';
    dlg.setAttribute('aria-labelledby','outboxRecoveryTitle'); document.body.appendChild(dlg);
  }
  const zh = lang === 'zh';
  dlg.innerHTML = '<div class="dlg-h"><h2 id="outboxRecoveryTitle">'+(zh?'待同步資料':'Pending edits')+'</h2></div><div class="dlg-b"><p class="hint">'+(zh?'先匯出備份，再處理衝突。捨棄不會撤銷已送達伺服器的修改。':'Export a backup before resolving conflicts. Discard does not undo changes already received by the server.')+'</p><div id="outboxRows"></div></div><div class="dlg-f"><button type="button" data-recovery="close" class="bl">'+(zh?'關閉':'Close')+'</button><button type="button" data-recovery="export" class="bl">'+(zh?'匯出備份':'Export backup')+'</button><button type="button" data-recovery="retry" class="pri">'+(zh?'重試':'Retry')+'</button></div>';
  for (const op of snapshot.operations) {
    const row = document.createElement('div'); row.className='row2';
    const label=document.createElement('span'); label.textContent=op.name+(op.conflict?.length?' — '+(zh?'欄位衝突':'Conflict'):'');
    const button=document.createElement('button'); button.type='button'; button.className='bl'; button.textContent=zh?'捨棄':'Discard';
    button.onclick=async()=>{ if(!window.confirm(zh?'確定捨棄這筆待同步操作？':'Discard this pending operation?'))return; await window.TS_OUTBOX.discard(op.id); dlg.close(); await openOutboxRecovery(); };
    row.append(label,button); dlg.querySelector('#outboxRows').append(row);
  }
  dlg.querySelector('[data-recovery=close]').onclick=()=>dlg.close();
  dlg.querySelector('[data-recovery=retry]').onclick=()=>{dlg.close();flushQueue();};
  dlg.querySelector('[data-recovery=export]').onclick=async()=>{
    const json=await window.TS_OUTBOX.exportPending();
    const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='travelstudio-pending-edits.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  dlg.showModal();
}
document.addEventListener('click',e=>{if(e.target.closest('#sync')&&queue.length)openOutboxRecovery().catch(e=>toast(errMsg(e)));});
document.addEventListener('keydown',e=>{if(e.target.id==='sync'&&['Enter',' '].includes(e.key)&&queue.length){e.preventDefault();openOutboxRecovery().catch(e=>toast(errMsg(e)));}});
window.addEventListener('offline', () => setSync('offline'));
window.addEventListener('beforeunload', e => { if (queue.length) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- 讀取與即時同步 ---------- */
const photoDisplay = v => window.TS_PHOTOS.display(v,session?.user.id);
async function load() {
  data = await rpc('get_trip', { p_trip: tripId });
  await window.TS_PHOTOS.prepare(sb,data,session?.user.id);
  if (dayIdx >= data.days.length) dayIdx = data.days.length - 1;
  render();
  if (window.TS_LEDGER) window.TS_LEDGER.refresh();   // 帳本另外讀（只有成員拿得到），讀完會再畫一次
}
function scheduleReload(ms) { clearTimeout(reloadTimer); reloadTimer = setTimeout(() => load().catch(e => toast(errMsg(e))), ms == null ? 400 : ms); }
function startRealtime() {
  if (!data || !data.role) { pollTimer = setInterval(() => scheduleReload(0), 60000); return; }   // 公開閱讀：低頻更新
  try {
    channel = sb.channel('trip:' + tripId, { config: { presence: { key: session ? session.user.id : 'anon' } } });
    const f = 'trip_id=eq.' + tripId;
    ['trip_items', 'trip_days', 'collaborators', 'stamp_types'].forEach(tb => channel.on('postgres_changes', { event: '*', schema: 'public', table: tb, filter: f }, () => scheduleReload()));
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'trips', filter: 'id=eq.' + tripId }, () => scheduleReload());
    ['item_memos', 'item_stamps'].forEach(tb => channel.on('postgres_changes', { event: '*', schema: 'public', table: tb }, () => scheduleReload()));
    channel.on('presence', { event: 'sync' }, () => { online = channel.presenceState(); renderPresence(); });
    channel.subscribe(status => {
      if (status === 'SUBSCRIBED') { clearInterval(pollTimer); pollTimer = null; trackPresence(); }
      if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && !pollTimer) pollTimer = setInterval(() => scheduleReload(0), 20000);
    });
  } catch (e) { pollTimer = setInterval(() => scheduleReload(0), 20000); }
}
function trackPresence() {
  if (!channel || !data || !data.role) return;
  const me = (data.members || []).find(m => m.is_me);
  channel.track({ nickname: me ? me.nickname : '', editing: myEditing }).catch(() => {});
}
function onlineList() {
  const out = [];
  Object.values(online || {}).forEach(arr => (arr || []).forEach(p => out.push(p)));
  return out;
}

/* ---------- 計算：衝突、營業時間、預算 ---------- */
function partySize() {
  const p = data.trip.party_size;
  if (p && /^\d+$/.test(p)) return +p;
  if (p === '7-9') return 8; if (p === '10+') return 10;
  return Math.max(1, (data.members || []).length);
}
function digits(cur) { try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits; } catch (e) { return 2; } }
const toMajor = (minor, cur) => minor == null ? '' : minor / Math.pow(10, digits(cur));
const toMinor = (major, cur) => (major === '' || major == null || isNaN(+major)) ? null : Math.round(+major * Math.pow(10, digits(cur)));
function money(minor, cur) { if (minor == null || !cur) return ''; return `${cur} ${(minor / Math.pow(10, digits(cur))).toLocaleString('en-US', { maximumFractionDigits: digits(cur) })}`; }
function estOf(i) { return i.est_max_minor != null ? i.est_max_minor : i.est_min_minor; }
function perPerson(i) { const v = estOf(i); if (v == null) return null; return i.cost_basis === 'group' ? Math.round(v / partySize()) : v; }

function conflictsOf(list) {
  // 依卡片順序檢查相鄰兩個有時間的行程；所需時間：中間有交通卡就用交通卡的分鐘數，沒有就用這一站自己的車程（v35，extra.leg_min）
  const out = {}; let prev = null, transport = 0, legs = 0;
  list.forEach(i => {
    if (i.kind === 'transport') { transport += +(i.extra && i.extra.duration) || 0; return; }
    if (i.kind === 'lodging' || i.kind === 'note') return;
    legs += +(i.extra && i.extra.leg_min) || 0;          // 途中沒填時間的站，車程也要算進去
    if (!i.start_time) return;
    if (prev && prev.end_time) {
      const gap = toMin(i.start_time) - toMin(prev.end_time), need = transport || legs;
      const key = `${hhmm(prev.end_time)}-${hhmm(i.start_time)}-${need}`;
      if ((gap < need || (gap === 0 && need === 0)) && !(i.extra && i.extra.ignore_conflict === key)) {
        out[i.id] = { prev, gap, need, key, overlap: gap < 0, suggest: fromMin(toMin(prev.end_time) + (need || 30)) };
      }
    }
    prev = i; transport = 0; legs = 0;
  });
  return out;
}
function hoursWarn(i, dateStr) {
  const h = i.extra && i.extra.hours; if (!h) return null;
  const wd = parse(dateStr).getDay();
  if (Array.isArray(h.closed) && h.closed.includes(wd)) return t('closedDay')(t('wd')[wd]);
  if (h.open && h.close && i.start_time) {
    const s = toMin(i.start_time), e = toMin(i.end_time || i.start_time), o = toMin(h.open), c = toMin(h.close);
    if (s < o || (c > o && e > c)) return t('outsideHours')(h.open, h.close);
  }
  return null;
}
function budget(list) {
  const base = data.trip.base_currency || (list.find(i => i.currency) || {}).currency || null;
  let est = 0, paid = 0, actual = 0; const other = {};
  list.forEach(i => {
    const pp = perPerson(i);
    if (pp != null) { if (!base || i.currency === base) est += pp; else other[i.currency] = (other[i.currency] || 0) + pp; }
    if (i.paid_minor && (!base || i.currency === base)) paid += Math.round(i.paid_minor / partySize());
    if (i.actual_minor && (!base || i.currency === base)) actual += i.actual_minor;
  });
  return { base, est, paid, actual, other };
}

/* ---------- 版面 ---------- */
function render() {
  if (!data) return;
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  document.body.dataset.theme = theme;
  document.title = `${data.trip.title} · Travel Studio`;
  reading = reading || !canEdit();
  document.body.classList.toggle('readonly', !canEdit());
  document.body.classList.toggle('reading', reading);
  renderRail(); renderTop(); renderBanner(); renderDays(); renderMain(); renderAside(); renderNav();
  if (window.TS_LEDGER) window.TS_LEDGER.render();   // 帳本（v32）
  document.querySelectorAll('[data-i]').forEach(el => { const v = t(el.dataset.i); if (typeof v === 'string') el.textContent = v; });
  document.querySelectorAll('[data-i-label]').forEach(el => el.setAttribute('aria-label', t(el.dataset.iLabel)));
  setSync(queue.some(op => op.conflict?.length) ? 'conflict' : queue.length ? 'offline' : syncState);
}
function renderRail() {
  const u = session && session.user, email = u && !u.is_anonymous ? (u.email || (u.phone ? '••• ' + String(u.phone).slice(-4) : '')) : '';
  const me = (data.members || []).find(m => m.is_me), ini = (email || (me && me.nickname) || '?').slice(0, 1).toUpperCase();
  $('rail').innerHTML = `<a class="lg lg-img" href="index.html" aria-label="Travel Studio"><img src="/assets/logo-96.png" alt="" width="34" height="34"></a>
    <button aria-current="page" aria-label="${t('editorNav')}" title="${t('editorNav')}">${ic('ti-notebook')}</button>
    <a href="index.html#mine" aria-label="${t('myTrips')}" title="${t('myTrips')}">${ic('ti-folder')}</a>
    ${isOwner() ? `<button data-act="share" aria-label="${t('shareSettings')}" title="${t('shareSettings')}">${ic('ti-users')}</button>` : ''}
    ${isOwner() ? `<button data-act="settings" aria-label="${t('tripSettings')}" title="${t('tripSettings')}">${ic('ti-settings')}</button>` : ''}
    <span class="spacer"></span>
    <button data-act="lang" aria-label="Language" title="Language" style="font:500 12px var(--sans)">${lang === 'zh' ? 'EN' : '中'}</button>
    <button data-act="theme" aria-label="${t('theme')}" title="${t('theme')}">${ic('ti-palette')}</button>
    ${u ? `<a class="me" href="index.html" aria-label="${esc(email ? t('acctG')(email) : t('acctAnon'))}" title="${esc(email || (me ? me.nickname : ''))}">${esc(ini)}</a>` : `<a class="me" href="index.html" aria-label="${t('login')}">${ic('ti-user')}</a>`}`;
}
function renderTop() {
  const tr = data.trip, a = parse(tr.start_date), b = parse(tr.end_date);
  const vis = { private: 'ti-lock', link: 'ti-link', public: 'ti-world' }[tr.visibility];
  $('top').innerHTML = `
    <h1>${esc(tr.title)}</h1>
    ${window.TS_LEDGER ? window.TS_LEDGER.tabsHtml() : ''}
    <span class="mono">${a.getFullYear()}/${t('md')(a)} – ${t('md')(b)}</span>
    ${data.role ? `<span class="sync" id="sync" role="status"><i></i></span>` : ''}
    <div class="av" id="avatars" aria-label="${t('members')}"></div>
    <span class="grow"></span>
    ${data.role ? `<button class="chip vis-chip hide-m" data-act="share">${ic(vis)}${t('vis')[tr.visibility]}</button>` : ''}
    ${isOwner() ? `<button class="chip" data-act="invite">${ic('ti-user-plus')}${t('copyInvite')}</button>` : ''}
    ${!data.role ? `<button class="chip" data-act="shareRead">${ic('ti-share-2')}${t('share')}</button><button class="chip hide-m" data-act="report">${ic('ti-flag-3')}${t('report')}</button>` : ''}
    ${isOwner() ? `<button class="chip hide-m" data-act="share">${ic('ti-share')}${t('shareSettings')}</button>` : ''}
    <button class="chip hide-m" data-act="print">${ic('ti-printer')}${t('pdf')}</button>
    ${canEdit() ? `<button class="chip" data-act="read" aria-pressed="${reading}">${ic('ti-eye')}${t('readMode')}</button>` : ''}`;
  renderPresence();
}
function renderPresence() {
  const el = $('avatars'); if (!el || !data) return;
  const on = new Set(onlineList().map(p => p.nickname));
  const ms = (data.members || []).slice(0, 4);
  el.innerHTML = ms.map((m, i) => `<span class="${on.has(m.nickname) ? 'on' : ''}" title="${esc(m.nickname)}" style="background:${['#302A25', '#B86B45', '#5E7A62', '#8A7A6A'][i]}">${esc((m.nickname || '?').slice(0, 1))}</span>`).join('')
    + ((data.members || []).length > 4 ? `<span style="background:#8A7A6A">+${data.members.length - 4}</span>` : '');
  const box = $('presenceBox'); if (box) box.innerHTML = presenceHtml();
  document.querySelectorAll('[data-editing-for]').forEach(b => {
    const who = onlineList().filter(p => p.editing === b.dataset.editingFor && !(data.members || []).some(m => m.is_me && m.nickname === p.nickname)).map(p => p.nickname);
    b.hidden = !who.length; b.textContent = who.length ? t('isEditing')(who.join('、')) : '';
  });
}
function renderBanner() {
  const el = $('banner');
  if (!data.role) {
    el.hidden = false;
    const pub = data.trip.visibility === 'public';
    el.innerHTML = `${ic(pub ? 'ti-world' : 'ti-link')}<span>${(pub ? t('publicBanner') : t('linkBanner'))(esc((data.members[0] || {}).nickname || '—'))}</span>${pub ? `<button class="bd" data-act="copyPublic">${ic('ti-copy')}${t(data.trip.origin === 'platform' ? 'useTemplate' : 'copyToMine')}</button>` : ''}<button class="bl" data-act="report">${ic('ti-flag-3')}${t('report')}</button>`;
  } else if (data.trip.held_at) {
    el.hidden = false; el.innerHTML = `${ic('ti-alert-octagon')}<span>${t('heldBanner')}</span>`;
  } else if (role() === 'viewer') {
    el.hidden = false; el.innerHTML = `${ic('ti-eye')}<span>${t('viewerBanner')}</span>`;
  } else if (data.is_anonymous) {
    el.hidden = false;
    el.innerHTML = `${ic('ti-user-check')}<span>${t('anonBanner')}</span><button class="bd" data-act="linkAccount">${t('linkGoogle')}</button><button class="bl" data-act="anonData">${t('anonData')}</button>`;
  } else el.hidden = true;
}
function renderDays() {
  $('days').innerHTML = days().map((d, i) => {
    const n = itemsOf(d.id).filter(x => x.kind !== 'transport').length, dt = parse(d.date);
    return `<button class="day" role="tab" aria-selected="${i === dayIdx}" data-act="day" data-dix="${i}"><b>DAY ${String(d.day_index).padStart(2, '0')}</b><span>${t('mdw')(dt)} · ${n ? t('stops')(n) : t('unplanned')}</span></button>`;
  }).join('') + (canEdit() && days().length < 30 ? `<button class="day add edit-only" data-act="addDay">${ic('ti-plus')} ${t('addDay')}</button>` : '');
}
function lodgingFor(d) {
  // 住宿卡：從入住那天到退房前一晚，每天的標題下方都顯示（FR-06、AT-37）
  return items().filter(i => i.kind === 'lodging').filter(i => {
    const s = days().find(x => x.id === i.day_id), e = days().find(x => x.id === (i.end_day_id || i.day_id));
    return s && e && d.day_index >= s.day_index && d.day_index <= e.day_index;
  });
}
function renderMain() {
  const d = day(); if (!d) return;
  const list = itemsOf(d.id), conf = conflictsOf(list), dt = parse(d.date);
  const timed = list.filter(i => i.start_time && i.kind !== 'transport');
  const span = timed.length ? `${hhmm(timed[0].start_time)} – ${hhmm(timed.reduce((m, i) => (toMin(i.end_time || i.start_time) > toMin(m) ? (i.end_time || i.start_time) : m), timed[0].end_time || timed[0].start_time))}` : '';
  const b = budget(list);
  const sub = d.subtitle
    ? `<button class="sub-edit" data-act="subtitle" ${canEdit() ? '' : 'disabled'}>${esc(d.subtitle)}</button>`
    : (canEdit() ? `<button class="sub-edit edit-only" data-act="subtitle" style="font-size:16px;color:var(--soft)">${t('addSubtitle')}</button>` : '');
  const lodges = lodgingFor(d);
  let html = `<div class="dh"><div><span class="k">DAY ${String(d.day_index).padStart(2, '0')}</span><h2>${t('mdw')(dt)} <span id="subWrap">${sub}</span></h2>
      <p class="meta">${[t('stops')(list.filter(i => i.kind !== 'transport').length), span, b.est ? t('estPP')(money(b.est, b.base)) : ''].filter(Boolean).join(' · ')}</p></div>
      <div class="acts edit-only"><button class="bd" data-act="add">${ic('ti-plus')}${t('addStop')}</button></div></div>`;
  html += lodges.map(l => `<div class="lodge">${ic('ti-bed')}<span>${t('tonight')}<b>${esc(l.title)}</b></span>${l.booking_status === 'booked' ? `<span class="st ok">${ic('ti-check')}${t('booked')}</span>` : ''}</div>`).join('');
  if (!list.length) html += `<div class="empty-day">${canEdit() ? t('emptyDayEdit') : t('emptyDay')}</div>`;
  list.forEach((i, k) => { html += i.kind === 'transport' ? ticket(i, list, k, conf) : card(i, list, k, conf, d); });
  if (canEdit()) html += `<button class="addcard edit-only" data-act="add">${ic('ti-plus')} ${t('addCardBig')}<br><span class="meta">${t('addCardHint')}</span></button>`;
  $('main').innerHTML = html;
  renderPresence();
}
function stampHtml(i) {
  const out = [];
  if (i.booking_status === 'booked') out.push(`<span class="rs" style="color:#2E7A45"><span>${t('stampBooked')}</span></span>`);
  if (i.booking_status === 'none_needed') out.push(`<span class="rs" style="color:#5E7A62"><span>${t('stampNoNeed')}</span></span>`);
  if (i.paid_minor) out.push(`<span class="rs" style="color:#A33A2A"><span>${t('stampPaid')}</span></span>`);
  (data.item_stamps || []).filter(x => x.item_id === i.id).forEach(x => {
    const s = (data.stamp_types || []).find(s => s.id === x.stamp_type_id);
    if (s) out.push(`<button class="rs custom" data-ink="${esc(s.ink)}" data-act="toggleStamp" data-id="${i.id}" data-stamp="${s.id}" ${canEdit() ? '' : 'disabled'} aria-label="${esc(t('removeStamp')(s.label))}"><span>${esc(s.label)}</span></button>`);
  });
  const shown = out.slice(0, 3).join('') + (out.length > 3 ? `<span class="meta">+${out.length - 3}</span>` : '');
  return `<div class="stamps">${shown}${canEdit() ? `<button class="addstamp edit-only" data-act="stampPick" data-id="${i.id}" aria-label="${t('addStamp')}">${ic('ti-plus')}</button>` : ''}</div>`;
}
function bookingBadge(i) {
  return i.booking_status === 'booked' ? `<span class="st ok">${ic('ti-check')}${t('booked')}</span>`
    : i.booking_status === 'todo' ? `<span class="st todo">${ic('ti-ticket')}${t('todo')}</span>`
    : i.booking_status === 'none_needed' ? `<span class="st ok">${ic('ti-check')}${t('noNeed')}</span>` : '';
}
function cardLinks(i) {
  const ex=i.extra || {};
  return [
    safeUrl(ex.map_url) ? `<a class="lk" data-out="map" href="${esc(ex.map_url)}" target="_blank" rel="noopener noreferrer">${ic('ti-map-pin')}${t('map')}</a>` : '',
    safeUrl(ex.site_url) ? `<a class="lk" data-out="site" href="${esc(ex.site_url)}" target="_blank" rel="noopener noreferrer">${ic('ti-world')}${t('site')}</a>` : '',
    safeUrl(i.booking_url) ? `<a class="lk dk" data-out="booking" href="${esc(i.booking_url)}" target="_blank" rel="noopener noreferrer">${ic('ti-ticket')}${t('bookingLink')}${i.booking_code ? ' · ' + esc(i.booking_code) : ''}</a>` : '',
    !safeUrl(i.booking_url) && i.booking_code ? `<span class="lk">${ic('ti-ticket')}${t('codeLabel')}${esc(i.booking_code)}</span>` : '',
    i.remind_on && i.booking_status !== 'booked' ? `<span class="lk">${ic('ti-bell')}${t('remind')(t('md')(parse(i.remind_on)))}</span>` : ''
  ].join('');
}
const ownReview=i=>(i.reviews||[]).find(r=>r.mine)||{rating:i.rating??null,recommended:i.recommended??null,visibility:'private'};
const reviewText=(zh,en)=>lang==='zh'?zh:en;
const reviewScope=v=>({private:reviewText('僅自己','Only me'),members:reviewText('旅伴可見','Trip members'),public:reviewText('公開行程可見','Public trip')})[v]||'';
function visibleReview(r){
 const score=[r.rating!=null?'★'.repeat(r.rating)+'☆'.repeat(5-r.rating)+' '+r.rating+'/5':'',r.recommended===true?t('reviewYes'):r.recommended===false?t('reviewNo'):''].filter(Boolean).join(' · ');
 const src=window.TS_PHOTOS.reviewDisplay(r);
 return `<div class="review-entry"><b>${esc(r.mine?reviewText('我的評價','My review'):reviewText('旅伴評價','Traveller review'))}</b><small>${esc(reviewScope(r.visibility))}</small>${score?`<span>${esc(score)}</span>`:''}${r.body?`<p>${esc(r.body)}</p>`:''}${src?`<img class="review-photo" src="${esc(src)}" alt="${esc(reviewText('實際造訪照片','Visit photo'))}" loading="lazy" referrerpolicy="no-referrer">`:''}</div>`;
}
function reviewHtml(i) {
 if(i.kind==='note')return '';
 const active=canEdit()&&i.visit_status==='went'&&!reading, r=ownReview(i), disabled=active?'':'disabled';
 const others=(i.reviews||[]).filter(x=>!x.mine).map(visibleReview).join('');
 if(!role())return others?`<div class="review public-review">${others}</div>`:'';
 const stars=[1,2,3,4,5].map(n=>`<button type="button" class="review-star${Number(r.rating)>=n?' filled':''}" data-act="review-rating" data-id="${i.id}" data-v="${n}" aria-label="${esc(t('reviewStars')(n))}" aria-pressed="${r.rating===n}" ${disabled}>${Number(r.rating)>=n?'★':'☆'}</button>`).join('');
 return `<div class="review"><span class="review-title">${t('reviewTitle')}</span><div class="review-options" role="group" aria-label="${t('reviewRecommend')}"><span>${t('reviewRecommend')}</span>${[true,false].map(v=>`<button type="button" data-act="review-recommend" data-id="${i.id}" data-v="${v}" aria-pressed="${r.recommended===v}" ${disabled}>${v?'✓':'×'} ${t(v?'reviewYes':'reviewNo')}</button>`).join('')}</div><div class="review-options review-stars" role="group" aria-label="${t('reviewRating')}"><span>${t('reviewRating')}</span>${stars}<span class="review-score">${r.rating!=null?t('reviewStars')(r.rating):t('reviewUnrated')}</span></div>
 ${active?`<button type="button" data-act="review-details" data-id="${i.id}">${reviewText('評語・照片・公開範圍','Review, photo & visibility')}</button>`:''}
 ${active&&(r.rating!=null||r.recommended!=null||r.body||r.photo_path||r.photo_data)?`<button type="button" class="review-clear" data-act="review-clear" data-id="${i.id}">${t('reviewClear')}</button>`:''}
 ${i.visit_status!=='went'?`<span class="vu">${t('reviewHint')}</span>`:''}
 ${(r.body||r.photo_path||r.photo_data)?visibleReview({...r,mine:true}):''}${others}</div>`;
}
let reviewDialog=null;
function openReviewDetails(i){
 if(!canEdit()||i.visit_status!=='went'||reading)return;
 const r=ownReview(i);
 if(!reviewDialog){reviewDialog=document.createElement('dialog');reviewDialog.className='dlg review-dialog';reviewDialog.id='reviewDlg';document.body.append(reviewDialog);}
 const dlg=reviewDialog;
 dlg.innerHTML=`<form id="reviewForm"><div class="dlg-h"><h2>${reviewText('旅後評價','Visit review')}</h2><p>${esc(i.title)}</p></div><div class="dlg-b review-form">
 <label for="reviewBody">${reviewText('實際體驗心得（選填）','Review (optional)')}</label><textarea id="reviewBody" rows="4" maxlength="1000" placeholder="${reviewText('值得去嗎？有什麼想提醒下次的自己？','What would you tell your future self?')}">${esc(r.body||'')}</textarea>
 <label for="reviewFile">${reviewText('實際造訪照片（選填，1 張，最多 5 MB）','Visit photo (optional, one, max 5 MB)')}</label><input type="file" id="reviewFile" accept="image/jpeg,image/png,image/webp">
 ${window.TS_PHOTOS.reviewDisplay(r)?`<img class="review-photo" src="${esc(window.TS_PHOTOS.reviewDisplay(r))}" alt="">`:''}${r.photo_path||r.photo_data?`<label><input type="checkbox" id="reviewRemove"> ${reviewText('移除原本照片','Remove current photo')}</label>`:''}
 <label for="reviewScope">${reviewText('評價公開範圍','Review visibility')}</label><select id="reviewScope">${['private','members','public'].map(v=>`<option value="${v}" ${r.visibility===v?'selected':''}>${reviewScope(v)}</option>`).join('')}</select>
 <p class="meta">${reviewText('預設僅自己。公開評價只會顯示在已公開的行程；請只上傳有權使用的照片。','Private by default. Public reviews appear only on public trips; upload photos you may share.')}</p>
 <label id="reviewPublicNotice" hidden><input type="checkbox" id="reviewPublicAgree"> ${reviewText('我同意在公開行程顯示此評價與照片','I agree to display this review and photo on a public trip')}</label>
 <p id="reviewError" role="alert" class="meta"></p></div><div class="dlg-f"><button type="button" class="btn-light" id="reviewCancel">${reviewText('取消','Cancel')}</button><button type="submit" class="btn-dark" id="reviewSave">${reviewText('儲存評價','Save review')}</button></div></form>`;
 const scope=dlg.querySelector('#reviewScope'),notice=dlg.querySelector('#reviewPublicNotice'),agree=dlg.querySelector('#reviewPublicAgree');
 const sync=()=>{notice.hidden=scope.value!=='public';agree.required=scope.value==='public';if(scope.value!=='public')agree.checked=false;};sync();
 scope.addEventListener('change',sync);dlg.querySelector('#reviewCancel').onclick=()=>dlg.close();
 dlg.querySelector('form').onsubmit=async ev=>{
 ev.preventDefault();const btn=dlg.querySelector('#reviewSave'),err=dlg.querySelector('#reviewError'),file=dlg.querySelector('#reviewFile').files[0];
 btn.disabled=true;err.textContent='';let newUpload=null;
 try{
 let path=dlg.querySelector('#reviewRemove')?.checked?null:r.photo_path||null,photoData=dlg.querySelector('#reviewRemove')?.checked?null:r.photo_data||null;
 if(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5242880)throw Error(reviewText('請選 JPEG、PNG 或 WebP，最多 5 MB。','Choose JPEG, PNG or WebP up to 5 MB.'));
  if(window.TS_DEMO){photoData=await new Promise((res,rej)=>{const reader=new FileReader();reader.onload=()=>res(reader.result);reader.onerror=rej;reader.readAsDataURL(file);});}
  else {if(!navigator.onLine)throw Error(reviewText('上傳照片需要網路連線。','Photo upload needs a connection.'));
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];path=i.id+'/'+crypto.randomUUID()+'.'+ext;
  const up=await sb.storage.from('review-photos').upload(path,file,{contentType:file.type,upsert:false});if(up.error)throw up.error;newUpload=path;}
 }
 const value={body:dlg.querySelector('#reviewBody').value,visibility:scope.value,photo_path:path};
 if(window.TS_DEMO)value.photo_data=photoData;
 const result=await write('set_review',{p_item:i.id,p_field:'details',p_value:value});
 if(result&&!window.TS_DEMO&&r.photo_path&&r.photo_path!==path)await sb.storage.from('review-photos').remove([r.photo_path]).catch(()=>{});
 dlg.close();
 }catch(e){if(newUpload)await sb.storage.from('review-photos').remove([newUpload]).catch(()=>{});err.textContent=e.message||reviewText('儲存失敗','Save failed');}finally{btn.disabled=false;}
 };
 dlg.showModal();
}
function visitHtml(i){
  return (tripStarted() || (i.reviews||[]).length) && i.kind !== 'note' ? `<div class="visit">${ic('ti-checkbox')}<span>${t('visitQ')}</span>
      <button data-act="visit" data-id="${i.id}" data-v="went" aria-pressed="${i.visit_status === 'went'}" ${canEdit() ? '' : 'disabled'}>${ic('ti-check')}${t('went')}</button>
      <button data-act="visit" data-id="${i.id}" data-v="skipped" aria-pressed="${i.visit_status === 'skipped'}" ${canEdit() ? '' : 'disabled'}>${ic('ti-x')}${t('skipped')}</button>
      ${i.visit_status === 'unknown' ? `<span class="vu">${t('visitUnknown')}</span>` : ''}
      ${i.actual_minor != null ? `<span>${t('actual')(money(i.actual_minor, i.currency || data.trip.base_currency))}</span>` : ''}
      ${i.visit_status === 'went' && i.stay_min != null ? `<span class="xp">${ic('ti-clock')}${t('stayQ')} ${t('minShort')(i.stay_min)}</span>` : ''}
      ${i.visit_status === 'went' && i.queue_min != null ? `<span class="xp">${ic('ti-users')}${t('queueQ')} ${t('minShort')(i.queue_min)}</span>` : ''}
      ${canEdit() && i.visit_status === 'went' ? `<button class="act" data-act="exp" data-id="${i.id}">${ic('ti-clock')}${t('recordExp')}</button>` : ''}
      ${canEdit() && !(window.TS_LEDGER && window.TS_LEDGER.on()) ? `<button class="act" data-act="actual" data-id="${i.id}">${ic('ti-coin')}${t('recordActual')}</button>` : ''}${reviewHtml(i)}</div>` : '';
}
function card(i, list, k, conf, d) {
  const c = conf[i.id], ex = i.extra || {}, hw = hoursWarn(i, d.date);
  const dur = i.start_time && i.end_time ? toMin(i.end_time) - toMin(i.start_time) : null;
  const bk = bookingBadge(i);
  const pp = perPerson(i), est = estOf(i);
  const memos = (data.memos || []).filter(m => m.item_id === i.id);
  const links = cardLinks(i);
  const hours = ex.hours && (ex.hours.open || (ex.hours.closed || []).length) ? `<span class="meta">${ex.hours.open ? t('hoursShort')(ex.hours.open, ex.hours.close) : ''}${(ex.hours.closed || []).length ? ` · ${t('closedOn')((ex.hours.closed).map(w => t('wd')[w]).join('、'))}` : ''}</span>` : '';
  const visit=visitHtml(i);
  const who = memberName(i.created_by);
  const leg = legOf(i, list) ? `<div class="leg">${ic(MODE_ICON[ex.leg_mode] || 'ti-clock')}<span>${legText(ex)}</span>${ex.leg_est ? `<span class="ai-est">${t('aiEst')}</span>` : ''}</div>` : '';
  return `<article class="pc${c ? ' conf' : ''}" id="item-${i.id}"><i class="tape" style="background:${c ? '#C9733B' : TAPES[k % TAPES.length]}" aria-hidden="true"></i><i class="pin" aria-hidden="true"></i>
    <div class="head"><span class="lbl">${ic(KIND_ICON[i.kind])} ${t('kinds')[i.kind]}</span>${c ? `<span class="st warn">${ic('ti-alert-triangle')}${t('conflict')}</span>` : ''}${bk}
      <span class="editing-badge" data-editing-for="${i.id}" hidden></span>
      ${i.start_time ? `<span class="time">${ic('ti-clock')}<b>${hhmm(i.start_time)}${i.end_time ? ' – ' + hhmm(i.end_time) : ''}</b>${i.is_fixed ? `<span class="lock">${ic('ti-lock')} ${t('fixed')}</span>` : ''}${dur > 0 ? `<span class="meta">${t('stay')(durTxt(dur))}</span>` : ''}</span>` : ''}</div>
    ${leg}
    ${c ? `<div class="conf-box" role="alert"><b>${c.overlap ? t('confOverlap')(esc(c.prev.title), hhmm(c.prev.end_time)) : t('confTight')(esc(c.prev.title), hhmm(c.prev.end_time), c.need)}</b>
      <div class="acts edit-only">${i.is_fixed ? '' : `<button data-act="confShift" data-id="${i.id}" data-to="${c.suggest}">${t('shiftTo')(c.suggest)}</button>`}<button data-act="confTransport" data-id="${c.prev.id}">${t('addTransport')}</button><button data-act="confIgnore" data-id="${i.id}" data-key="${esc(c.key)}">${t('ignore')}</button></div></div>` : ''}
    ${hw ? `<div class="hours-warn">${ic('ti-clock-exclamation')} ${hw}</div>` : ''}
    <div class="body">
      <div class="pola">${(safeUrl(photoDisplay(ex.photo_url)) && !badImgs.has(ex.photo_url)) || templateIllustration(i) ? `<img src="${esc(templateImageSrc(safeUrl(photoDisplay(ex.photo_url)) && !badImgs.has(ex.photo_url)?photoDisplay(ex.photo_url):templateIllustration(i)))}" data-template-fallback="${esc(templateIllustration(i))}" alt="${esc(ex.photo_note || i.title)}" loading="lazy" referrerpolicy="no-referrer">` : `<div class="ph">${ic(KIND_ICON[i.kind])}</div>`}
        <span class="hand">${esc(ex.photo_note || i.title)}</span>${templatePhotoCredit(ex.photo_url)}</div>
      <div class="info"><h3>${esc(i.title)}${hours}</h3>
        ${ex.desc ? `<p class="desc">${esc(ex.desc)}</p>` : ''}
        ${est != null ? `<div class="cost"><div class="r"><span>${ic('ti-coins')} ${t('costEst')}${ex.ai_est ? ` <span class="ai-est">${t('aiEst')}</span>` : ''}</span><b>${t('approxPP')(money(pp, i.currency))}</b></div><div class="r"><span>${t('groupTotal')(partySize())}</span><span class="acc">${money(i.cost_basis === 'group' ? est : est * partySize(), i.currency)}${i.paid_minor ? ` (${t('paidShort')})` : ''}</span></div></div>` : ''}
        ${links ? `<div class="btns">${links}</div>` : ''}
        ${stampHtml(i)}
      </div>
    </div>
    ${window.TS_LEDGER ? window.TS_LEDGER.cardHtml(i) : ''}
    ${visit}
    ${(memos.length || canEdit()) ? `<div class="memo"><b>${ic('ti-pin')} ${t('memoTitle')}</b>
      ${memos.map(m => `<div class="row"><span>${esc(m.body)}</span><span class="who">— ${esc(m.author || '')}</span>${(m.mine || isOwner()) && canEdit() ? `<button class="x edit-only" data-act="delMemo" data-id="${m.id}" aria-label="${t('delete')}">${ic('ti-x')}</button>` : ''}</div>`).join('')}
      ${canEdit() ? `<form class="memo-add edit-only" data-memo="${i.id}"><input maxlength="1000" placeholder="${t('memoPh')}" aria-label="${t('memoPh')}"><button>${t('post')}</button></form>` : ''}</div>` : ''}
    <div class="foot"><span class="who"><i></i>${who ? t('pastedBy')(esc(who)) : ''}</span>
      <div class="ops edit-only"><button data-act="edit" data-id="${i.id}">${ic('ti-pencil')}${t('edit')}</button>
        <button data-act="up" data-id="${i.id}" aria-label="${t('up')}" ${k === 0 ? 'disabled' : ''}>${ic('ti-arrow-up')}</button>
        <button data-act="down" data-id="${i.id}" aria-label="${t('down')}" ${k === list.length - 1 ? 'disabled' : ''}>${ic('ti-arrow-down')}</button>
        <button data-act="moveDay" data-id="${i.id}">${ic('ti-calendar-event')}${t('moveDay')}</button>
        <button data-act="dup" data-id="${i.id}">${ic('ti-copy')}${t('copy')}</button>
        <button class="del" data-act="del" data-id="${i.id}">${ic('ti-trash')}${t('remove')}</button></div></div>
  </article>`;
}
function ticket(i, list, k) {
  const ex = i.extra || {}, mode = ex.mode || '', est = estOf(i);
  const prev = list.slice(0, k).reverse().find(x => x.kind !== 'transport'), next = list.slice(k + 1).find(x => x.kind !== 'transport');
  const note = [mode && t('modes')[mode] ? t('modes')[mode] : '', ex.duration ? t('aboutMin')(ex.duration) : '', est != null ? money(est, i.currency) + (i.cost_basis === 'group' ? t('perGroup') : t('perP')) + (ex.ai_est ? t('aiEstParen') : '') : '', i.start_time ? t('departAt')(hhmm(i.start_time)) + (i.end_time ? ' – ' + hhmm(i.end_time) : '') : ''].filter(Boolean).join(' · ');
  const links=cardLinks(i), bk=bookingBadge(i);
  return `<div class="tk" id="item-${i.id}">${ic(MODE_ICON[mode] || 'ti-ticket', 'font-size:22px')}<div class="tx"><b>${esc(i.title)}</b><br><span class="hand">${esc(note || (prev && next ? `${prev.title} → ${next.title}` : ''))}</span>${bk || i.is_fixed ? `<div class="tk-meta">${bk}${i.is_fixed ? `<span class="lock">${ic('ti-lock')} ${t('fixed')}</span>` : ''}</div>` : ''}${ex.desc ? `<p class="desc">${esc(ex.desc)}</p>` : ''}${links ? `<div class="btns">${links}</div>` : ''}</div>
    ${ex.duration ? `<span class="dur">${t('minutes')(ex.duration)}</span>${ex.dur_est ? `<span class="ai-est">${t('aiEst')}</span>` : ''}` : ''}
    <span class="ops edit-only" style="display:inline-flex;gap:6px">
      <button class="edit" data-act="up" data-id="${i.id}" aria-label="${t('up')}" ${k === 0 ? 'disabled' : ''}>${ic('ti-arrow-up')}</button>
      <button class="edit" data-act="down" data-id="${i.id}" aria-label="${t('down')}" ${k === list.length - 1 ? 'disabled' : ''}>${ic('ti-arrow-down')}</button>
      <button class="edit" data-act="edit" data-id="${i.id}" aria-label="${t('edit')}">${ic('ti-pencil')}</button>
      <button class="edit" data-act="del" data-id="${i.id}" aria-label="${t('remove')}">${ic('ti-trash')}</button></span>${visitHtml(i)}</div>`;
}
function renderAside() {
  const d = day(); if (!d) return;
  const list = itemsOf(d.id), conf = conflictsOf(list);
  const tl = list.filter(i => i.kind !== 'note').map(i => {
    if (i.kind === 'transport') return `<div class="tr"><div class="r"><b>${ic(MODE_ICON[(i.extra || {}).mode] || 'ti-ticket')} ${esc(i.title)}</b><span class="m">${(i.extra || {}).duration ? t('minutes')(i.extra.duration) : ''}</span></div></div>`;
    const c = conf[i.id], lx = i.extra || {};
    const lg = legOf(i, list) ? `<div class="tr tleg"><div class="r"><b>${ic(MODE_ICON[lx.leg_mode] || 'ti-clock')} ${lx.leg_mode && t('modes')[lx.leg_mode] ? t('modes')[lx.leg_mode] : t('legShort')}</b><span class="m">${lx.leg_est ? `<span class="ai-est">${t('aiEst')}</span> ` : ''}${t('minutes')(lx.leg_min)}</span></div></div>` : '';
    return `${lg}<div class="tli${i.is_fixed ? ' fixed' : ''}${c ? ' cf' : ''}">${c ? '<div class="box">' : ''}<div class="r"><span class="t">${i.start_time ? hhmm(i.start_time) + (i.end_time ? ' – ' + hhmm(i.end_time) : '') : t('noTime')}${i.is_fixed ? ` <span class="lock">${ic('ti-lock')} ${t('fixed')}</span>` : ''}</span><span class="d">${i.booking_status === 'todo' ? t('todo') : ''}</span></div><p class="n"><a href="#item-${i.id}" style="text-decoration:none">${esc(i.title)}</a></p><p class="s">${t('kinds')[i.kind]}</p>${c ? `<p class="tip">${ic('ti-bolt')} ${t('conflict')}</p></div>` : ''}</div>`;
  }).join('');
  const all = items(), b = budget(all), bd = budget(list), k = budgetUnit === 'grp' ? partySize() : 1;
  const cap = data.trip.budget_cap_minor, pct = cap ? Math.min(100, Math.round(b.est / cap * 100)) : null;
  const other = Object.entries(b.other).map(([c, v]) => money(v * k, c)).join('、');
  const notes = [];
  (data.trip.share_notes || []).forEach(n => notes.push(`<div class="rm sn"><i class="dot" style="background:#2E4B61"></i><span class="sn-t">${esc(n)}</span> <span class="tag b">${t('shareNoteTag')}</span></div>`));
  all.filter(i => i.booking_status === 'todo').sort((a, c) => String(a.remind_on || '9').localeCompare(String(c.remind_on || '9'))).forEach(i => notes.push(`<div class="rm"><i class="dot" style="background:#C9733B"></i>${esc(i.title)} <span class="tag o">${i.remind_on ? t('remindTag')(t('md')(parse(i.remind_on))) : t('todo')}</span></div>`));
  days().forEach(dd => { const cf = conflictsOf(itemsOf(dd.id)); Object.keys(cf).forEach(id => { const it = all.find(x => x.id === id); notes.push(`<div class="rm"><i class="dot" style="background:var(--danger)"></i>DAY ${dd.day_index} · ${esc(it.title)} <span class="tag o">${t('conflict')}</span></div>`); }); });
  $('aside').innerHTML = `
    <section class="note"><div class="nh"><h3>${ic('ti-map-2')}${t('tlTitle')(d.day_index)}</h3><span class="cnt">${t('stops')(list.filter(i => i.kind !== 'transport').length)}</span></div>
      <div class="nb">${tl ? `<div class="tl">${tl}</div>` : `<p class="empty">${t('emptyDay')}</p>`}</div></section>
    <section class="note"><div class="nh"><h3>${ic('ti-pig-money')}${t('budgetTitle')}</h3>${b.base ? `<span class="cnt ok">${b.base}</span>` : ''}</div>
      <div class="nb">${b.base ? `<p class="meta" style="margin-bottom:10px">${t('partyNote')(partySize())}</p>
        <div class="seg" role="group" aria-label="${t('unit')}"><button aria-pressed="${budgetUnit === 'pp'}" data-act="unit" data-u="pp">${t('perPersonL')}</button><button aria-pressed="${budgetUnit === 'grp'}" data-act="unit" data-u="grp">${t('groupL')(partySize())}</button></div>
        <div class="big"><div class="r"><span>${t('tripEst')}</span><span class="v">${money(b.est * k, b.base)}</span></div><div class="r"><span class="meta">${t('dayEst')(d.day_index)}</span><span class="acc">${money(bd.est * k, b.base)}</span></div></div>
        <div class="two"><div><i style="background:#2E4B61"></i>${t('paid')}<b>${money(b.paid * k, b.base)}</b></div><div><i style="background:#B86B45"></i>${t('unpaid')}<b>${money(Math.max(0, b.est - b.paid) * k, b.base)}</b></div></div>
        ${cap ? `<div class="bar-r"><span>${t('vsCap')}</span><span>${money(b.est * k, b.base)} / ${money(cap * k, b.base)}</span></div><div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${t('vsCap')}"><div style="width:${pct}%"></div></div><div class="bar-f"><span class="g">${t('capPct')(pct)}</span><span>${b.est <= cap ? t('capLeft')(money((cap - b.est) * k, b.base)) : t('capOver')(money((b.est - cap) * k, b.base))}</span></div>` : (isOwner() ? `<p class="meta" style="margin-top:10px"><button class="lk edit-only" data-act="settings">${ic('ti-target')}${t('setCap')}</button></p>` : '')}
        ${b.actual ? `<p class="meta" style="margin-top:8px">${t('actualTotal')(money(b.actual, b.base))}</p>` : ''}
        ${other ? `<p class="meta" style="margin-top:6px">${t('otherCur')(other)}</p>` : ''}
        <p class="meta bud-note">${ic('ti-info-circle')}${t('budgetNote')}</p>${window.TS_LEDGER ? window.TS_LEDGER.asideHtml() : ''}`
        : `<p class="empty">${t('noBudget')}</p>${isOwner() ? `<p style="margin-top:8px"><button class="lk edit-only" data-act="settings">${ic('ti-settings')}${t('setCurrency')}</button></p>` : ''}`}</div></section>
    ${data.role ? `<section class="note"><div class="nh"><h3>${ic('ti-pin')}${t('notesTitle')}</h3><span class="cnt">${t('nItems')(notes.length)}</span></div><div class="nb">${notes.join('') || `<p class="empty">${t('noNotes')}</p>`}${isOwner() ? `<p class="sn-edit"><button class="lk edit-only" data-act="share">${ic('ti-pencil')}${t((data.trip.share_notes || []).length ? 'shareNoteEdit' : 'shareNoteAdd')}</button></p>` : ''}</div></section>` : ''}
    ${data.role ? `<div class="line"><span class="lg">SHARE</span><div class="tx" id="presenceBox">${presenceHtml()}</div>${isOwner() ? `<button class="btn" data-act="invite">${ic('ti-user-plus')} ${t('copyInviteShort')}</button>` : ''}</div>` : ''}`;
}
function presenceHtml() {
  const on = onlineList(), names = [...new Set(on.map(p => p.nickname).filter(Boolean))];
  const ed = on.filter(p => p.editing).map(p => { const it = items().find(i => i.id === p.editing); return it ? t('isEditingItem')(esc(p.nickname), esc(it.title)) : ''; }).filter(Boolean);
  return `<b>${t('coEdit')} <span class="on">${t('onlineN')(Math.max(1, names.length))}</span></b><p class="s">${ed[0] || t('membersN')((data.members || []).length)}</p>`;
}
function renderNav() {
  $('mnav').innerHTML = `<a href="index.html#mine" style="text-decoration:none" class="mbtn">${ic('ti-folder')}<span>${t('myTrips')}</span></a>
    ${canEdit() ? `<button class="add edit-only" data-act="add">${ic('ti-plus')}<span>${t('addStop')}</span></button>` : '<span></span>'}
    ${isOwner() ? `<button data-act="share">${ic('ti-share')}<span>${t('share')}</span></button>` : `<button data-act="print">${ic('ti-printer')}<span>${t('pdf')}</span></button>`}
    ${canEdit() ? `<button data-act="read" aria-pressed="${reading}">${ic('ti-eye')}<span>${t('readMode')}</span></button>` : '<span></span>'}
    <button data-act="theme">${ic('ti-palette')}<span>${t('theme')}</span></button>`;
}

/* 卡片照片讀不到（對方刪圖或擋外連）時改顯示圖示色塊，不留破圖。AI 帶入的照片連的是別人網站上的圖，比較容易遇到（v30） */
const badImgs = new Set();   // 讀不到的照片網址：之後重畫卡片時直接用圖示色塊，不再閃一次破圖（v32）
document.addEventListener('error', e => {
  const img = e.target; if (!(img instanceof HTMLImageElement) || !img.closest('.pola')) return;
  badImgs.add(img.getAttribute('src'));
  if(templateFallbackImage(img))return;
  const card = img.closest('.pc'), it = card && items().find(x => 'item-' + x.id === card.id);
  img.outerHTML = `<div class="ph">${ic(KIND_ICON[(it && it.kind) || 'place'])}</div>`;
}, true);

/* ---------- 編輯面板（FR-05～FR-12） ---------- */
let editing = null;
function openEditor(id) {
  const i = items().find(x => x.id === id); if (!i) return;
  editing = { id, base: Object.assign({}, i.field_versions || {}), orig: JSON.parse(JSON.stringify(i)) };
  myEditing = id; trackPresence();
  const ex = i.extra || {}, h = ex.hours || {}, cur = i.currency || data.trip.base_currency || '';
  const dayOpts = days().filter(d => d.day_index >= (days().find(x => x.id === i.day_id) || {}).day_index).map(d => `<option value="${d.id}" ${d.id === (i.end_day_id || i.day_id) ? 'selected' : ''}>DAY ${d.day_index} · ${t('mdw')(parse(d.date))}</option>`).join('');
  $('itemBody').innerHTML = `
    <div class="kinds" role="group" aria-label="${t('kind')}">${Object.keys(KIND_ICON).map(k => `<button type="button" data-kind="${k}" aria-pressed="${k === i.kind}">${ic(KIND_ICON[k])}${t('kinds')[k]}</button>`).join('')}</div>
    <label class="fl" for="f_title">${t('fTitle')} *</label><input class="inp" id="f_title" maxlength="120" value="${esc(i.title)}" required>
    <div class="row3c"><div><label class="fl" for="f_start">${t('fStart')}</label><input class="inp" type="time" id="f_start" value="${hhmm(i.start_time)}"></div>
      <div><label class="fl" for="f_end">${t('fEnd')}</label><input class="inp" type="time" id="f_end" value="${hhmm(i.end_time)}"></div>
      <div><label class="chk" style="margin-top:34px"><input type="checkbox" id="f_fixed" ${i.is_fixed ? 'checked' : ''}>${ic('ti-lock')}${t('fixed')}</label></div></div>
    <p class="hint">${t('fixedHint')}</p>
    <div data-show="transport"><div class="row2"><div><label class="fl" for="f_mode">${t('fMode')}</label><select class="sel" id="f_mode"><option value="">—</option>${Object.keys(MODE_ICON).map(m => `<option value="${m}" ${m === ex.mode ? 'selected' : ''}>${t('modes')[m]}</option>`).join('')}</select></div>
      <div><label class="fl" for="f_dur">${t('fDuration')}</label><input class="inp" type="number" min="0" max="1440" id="f_dur" value="${ex.duration || ''}"></div></div>
      ${ex.dur_est ? `<label class="chk ai-est-chk"><input type="checkbox" id="f_durest" checked><span><span class="ai-est">${t('aiEst')}</span> ${t('durEstKeep')}</span></label><p class="meta">${t('durEstHint')}</p>` : ''}</div>
    <div data-show="lodging"><label class="fl" for="f_endday">${t('fLastNight')}</label><select class="sel" id="f_endday">${dayOpts}</select></div>
    <div class="fsec" data-hide="transport note"><h3>${ic('ti-clock')}${t('fLeg')}</h3>
      <div class="row2"><div><label class="fl" for="f_legmode">${t('fLegMode')}</label><select class="sel" id="f_legmode"><option value="">—</option>${Object.keys(MODE_ICON).map(m => `<option value="${m}" ${m === ex.leg_mode ? 'selected' : ''}>${t('modes')[m]}</option>`).join('')}</select></div>
        <div><label class="fl" for="f_legmin">${t('fLegMin')}</label><input class="inp" type="number" min="1" max="1440" step="1" id="f_legmin" value="${ex.leg_min || ''}"></div></div>
      <p class="hint">${t('legHint')}</p>
      ${ex.leg_est ? `<label class="chk ai-est-chk"><input type="checkbox" id="f_legest" checked><span><span class="ai-est">${t('aiEst')}</span> ${t('durEstKeep')}</span></label><p class="meta">${t('durEstHint')}</p>` : ''}</div>
    <div>
      <label class="fl" for="f_desc">${t('fDesc')}</label><textarea class="ta" id="f_desc" maxlength="1000">${esc(ex.desc || '')}</textarea></div>
    <div data-hide="transport note">
      <div class="fsec"><h3>${ic('ti-photo')}${t('fPhoto')}</h3>
        <div class="row2"><div><label class="fl" for="f_photo">${t('fPhotoUrl')}</label><input class="inp" id="f_photo" inputmode="url" placeholder="https://" value="${esc(ex.photo_url || '')}"></div>
        <div><label class="fl" for="f_upload">${t('fUpload')}</label><input class="inp" type="file" id="f_upload" accept="image/jpeg,image/png,image/webp" style="padding:8px"></div></div>
        <p class="hint">${t('photoHint')}</p>
        <div class="photo-prev" id="photoPrev">${safeUrl(photoDisplay(ex.photo_url)) ? `<img src="${esc(photoDisplay(ex.photo_url))}" alt="">` : ''}</div>
        <label class="fl" for="f_note">${t('fPhotoNote')}</label><input class="inp" id="f_note" maxlength="40" value="${esc(ex.photo_note || '')}" placeholder="${esc(i.title)}"></div>
      <div class="fsec"><h3>${ic('ti-clock')}${t('fHours')}</h3>
        <div class="row2"><div><label class="fl" for="f_open">${t('fOpen')}</label><input class="inp" type="time" id="f_open" value="${esc(h.open || '')}"></div><div><label class="fl" for="f_close">${t('fClose')}</label><input class="inp" type="time" id="f_close" value="${esc(h.close || '')}"></div></div>
        <p class="fl">${t('fClosedDays')}</p><div class="days7">${[0, 1, 2, 3, 4, 5, 6].map(w => `<label><input type="checkbox" name="f_closed" value="${w}" ${(h.closed || []).includes(w) ? 'checked' : ''}>${t('wd')[w]}</label>`).join('')}</div></div>
    </div>
    <div class="fsec" data-hide="note"><h3>${ic('ti-coins')}${t('fCost')}</h3>
      <div class="row3c"><div><label class="fl" for="f_cur">${t('fCurrency')}</label><select class="sel" id="f_cur"><option value="">—</option>${[...new Set([cur, ...CURRENCIES].filter(Boolean))].map(c => `<option ${c === cur ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
        <div><label class="fl" for="f_min">${t('fMin')}</label><input class="inp" type="number" min="0" step="any" id="f_min" value="${toMajor(i.est_min_minor, cur)}"></div>
        <div><label class="fl" for="f_max">${t('fMax')}</label><input class="inp" type="number" min="0" step="any" id="f_max" value="${toMajor(i.est_max_minor, cur)}"></div></div>
      <div class="row2"><div><label class="fl" for="f_basis">${t('fBasis')}</label><select class="sel" id="f_basis"><option value="per_person" ${i.cost_basis !== 'group' ? 'selected' : ''}>${t('perPersonL')}</option><option value="group" ${i.cost_basis === 'group' ? 'selected' : ''}>${t('wholeGroup')}</option></select></div>
        <div><label class="fl" for="f_paid">${t('fPaid')}</label><input class="inp" type="number" min="0" step="any" id="f_paid" value="${toMajor(i.paid_minor, cur)}"></div></div>
      ${ex.ai_est ? `<label class="chk ai-est-chk"><input type="checkbox" id="f_aiest" checked><span><span class="ai-est">${t('aiEst')}</span> ${t('aiEstKeep')}</span></label><p class="meta">${t('aiEstHint')}</p>` : ''}</div>
    <div class="fsec" data-hide="note"><h3>${ic('ti-ticket')}${t('fBooking')}</h3>
      <div class="row2"><div><label class="fl" for="f_bstat">${t('fBookStatus')}</label><select class="sel" id="f_bstat"><option value="">—</option>${['todo', 'booked', 'none_needed'].map(s => `<option value="${s}" ${s === i.booking_status ? 'selected' : ''}>${t('bstat')[s]}</option>`).join('')}</select></div>
        <div><label class="fl" for="f_remind">${t('fRemind')}</label><input class="inp" type="date" id="f_remind" value="${esc(i.remind_on || '')}"></div></div>
      <div class="row2"><div><label class="fl" for="f_burl">${t('fBookUrl')}</label><input class="inp" id="f_burl" inputmode="url" placeholder="https://" value="${esc(i.booking_url || '')}"></div>
        <div><label class="fl" for="f_code">${t('fCode')}</label><input class="inp" id="f_code" maxlength="60" value="${esc(i.booking_code || '')}"></div></div>
      <p class="hint">${t('codeHint')}</p><p class="hint" id="burlHint">${t('burlHint')}</p></div>
    <div class="fsec" data-hide="note"><h3>${ic('ti-link')}${t('fLinks')}</h3>
      <div class="row2"><div><label class="fl" for="f_map">${t('fMap')}</label><input class="inp" id="f_map" inputmode="url" placeholder="https://" value="${esc(ex.map_url || '')}"></div>
        <div><label class="fl" for="f_site">${t('fSite')}</label><input class="inp" id="f_site" inputmode="url" placeholder="https://" value="${esc(ex.site_url || '')}"></div></div>
      <p class="hint">${t('urlHint')}</p></div>
    <p class="err" id="itemErr" role="alert" hidden></p><div id="conflictNote"></div>`;
  applyKindVisibility(i.kind);
  if (window.TS_LEDGER && window.TS_LEDGER.itemLocked(i)) {   // 有帳的卡片：已付金額由帳本計算，不能手改
    const f = $('f_paid'); f.readOnly = true; f.closest('div').insertAdjacentHTML('beforeend', `<p class="hint">${esc(window.TS_LEDGER.lockedHint())}</p>`);
  }
  $('itemDlg').showModal();
  $('f_title').focus();
}
function applyKindVisibility(kind) {
  $('itemBody').querySelectorAll('[data-show]').forEach(el => { el.hidden = !el.dataset.show.split(' ').includes(kind); });
  $('itemBody').querySelectorAll('[data-hide]').forEach(el => { el.hidden = el.dataset.hide.split(' ').includes(kind); });
}
function readEditor() {
  const kind = ($('itemBody').querySelector('[data-kind][aria-pressed=true]') || {}).dataset.kind;
  const cur = $('f_cur').value || null;
  const closed = [...$('itemBody').querySelectorAll('input[name=f_closed]:checked')].map(x => +x.value);
  const o = editing.orig, ex = Object.assign({}, o.extra || {});
  const set = (k, v) => { if (v === '' || v == null || (Array.isArray(v) && !v.length)) delete ex[k]; else ex[k] = v; };
  set('desc', $('f_desc').value.trim()); set('photo_url', $('f_photo').value.trim()); set('photo_note', $('f_note').value.trim());
  set('map_url', $('f_map').value.trim()); set('site_url', $('f_site').value.trim());
  const hours = {}; if ($('f_open').value) hours.open = $('f_open').value; if ($('f_close').value) hours.close = $('f_close').value; if (closed.length) hours.closed = closed;
  set('hours', Object.keys(hours).length ? hours : null);
  if (kind === 'transport') { set('mode', $('f_mode').value); set('duration', $('f_dur').value ? Math.max(0, Math.min(1440, +$('f_dur').value)) : null); }
  // AI 預估的車程（v34）：改了分鐘數、清掉、取消勾選，或卡片不再是交通，標示就拿掉
  if (ex.dur_est && (kind !== 'transport' || ex.duration !== (o.extra || {}).duration || !($('f_durest') && $('f_durest').checked))) delete ex.dur_est;
  // 車程（v35）：只有站（景點、餐飲、活動、住宿）有。沒填分鐘數就整組清掉；改成交通或筆記也清掉
  const legMin = LEG_KINDS.includes(kind) && +$('f_legmin').value > 0 ? Math.min(1440, Math.round(+$('f_legmin').value)) : null;
  set('leg_min', legMin); set('leg_mode', legMin ? $('f_legmode').value : null);
  // AI 預估的車程：改了分鐘數、清掉，或取消勾選，標示就拿掉（只換方式不算確認）
  if (ex.leg_est && (legMin == null || legMin !== (o.extra || {}).leg_min || !($('f_legest') && $('f_legest').checked))) delete ex.leg_est;
  // AI 預估的費用（v30）：使用者改過金額或幣別、把金額清掉，或取消勾選「AI 預估」，標示就拿掉
  if (ex.ai_est) {
    const num = v => (v == null ? null : Number(v));
    const now = [cur, num(toMinor($('f_min').value, cur)), num(toMinor($('f_max').value, cur))], was = [o.currency || null, num(o.est_min_minor), num(o.est_max_minor)];
    if (kind === 'note' || !($('f_aiest') && $('f_aiest').checked) || JSON.stringify(now) !== JSON.stringify(was)) delete ex.ai_est;
  }
  const next = {
    title: $('f_title').value.trim(), kind,
    start_time: $('f_start').value || null, end_time: $('f_end').value || null, is_fixed: $('f_fixed').checked,
    currency: cur, cost_basis: $('f_basis').value,
    est_min_minor: toMinor($('f_min').value, cur), est_max_minor: toMinor($('f_max').value, cur), paid_minor: toMinor($('f_paid').value, cur),
    booking_status: $('f_bstat').value || null, remind_on: $('f_remind').value || null,
    booking_url: $('f_burl').value.trim() || null, booking_code: $('f_code').value.trim() || null,
    end_day_id: kind === 'lodging' ? ($('f_endday').value || null) : o.end_day_id, extra: ex
  };
  const patch = {}, base = {};
  Object.keys(next).forEach(k => {
    const a = JSON.stringify(next[k] == null ? null : next[k]), b = JSON.stringify(o[k] == null ? null : (k.endsWith('_time') ? hhmm(o[k]) || null : o[k]));
    if (a === b) return;
    if (k === 'end_day_id' && next[k] === o.day_id && !o.end_day_id) return;          // 只住一晚：不必寫入
    if (k === 'currency' && o.currency == null && next.est_min_minor == null && next.est_max_minor == null && next.paid_minor == null) return;
    patch[k] = next[k]; base[k] = editing.base[k] || 0;
  });
  return { patch, base };
}
function validateEditor(patch) {
  const e = [];
  if (!$('f_title').value.trim()) e.push(t('vTitle'));
  ['f_photo', 'f_map', 'f_site', 'f_burl'].forEach(id => { const v = $(id).value.trim(); $(id).setAttribute('aria-invalid', v && !safeUrl(v) ? 'true' : 'false'); if (v && !safeUrl(v)) e.push(t('vUrl')); });
  const mn = +$('f_min').value, mx = +$('f_max').value; if ($('f_min').value && $('f_max').value && mn > mx) e.push(t('vRange'));
  if ($('f_start').value && $('f_end').value && $('f_end').value < $('f_start').value) e.push(t('vTime'));
  const el = $('itemErr'); el.hidden = !e.length; el.textContent = [...new Set(e)].join(' ');
  return !e.length;
}
async function saveEditor(force) {
  const { patch, base } = readEditor();
  if (!validateEditor(patch)) return;
  if (!Object.keys(patch).length) return closeEditor();
  if (force) Object.keys(force).forEach(k => { base[k] = force[k]; });
  $('itemSave').classList.add('busy');
  try {
    const r = await write('update_item', { p_item: editing.id, p_patch: patch, p_base: base }, { noReload: true });
    if (r && r.conflicts && r.conflicts.length) {
      // 別人剛改過同一欄位：不覆蓋，讓使用者決定
      setSync('conflict');
      const fresh = r.item;
      $('conflictNote').innerHTML = `<div class="conflict-note">${t('conflictSaved')(r.conflicts.map(k => t('fieldNames')[k] || k).join('、'))}
        <div class="linkrow"><button type="button" class="bl" data-act="useTheirs">${t('useTheirs')}</button><button type="button" class="btn-danger" data-act="useMine">${t('useMine')}</button></div></div>`;
      editing.pendingForce = {}; r.conflicts.forEach(k => { editing.pendingForce[k] = (fresh.field_versions || {})[k]; });
      editing.orig = fresh; editing.base = Object.assign({}, fresh.field_versions || {});
      scheduleReload(0);
      return;
    }
    closeEditor(); scheduleReload(0);
  } catch (e) { /* write() 已提示 */ } finally { $('itemSave').classList.remove('busy'); }
}
function closeEditor() { if ($('itemDlg').open) $('itemDlg').close(); editing = null; myEditing = null; trackPresence(); if (syncState === 'conflict') setSync('saved'); }
$('itemDlg').addEventListener('close', () => { editing = null; myEditing = null; trackPresence(); });
$('itemSave').addEventListener('click', () => saveEditor());
$('itemBody').addEventListener('click', e => {
  const k = e.target.closest('[data-kind]');
  if (k) { $('itemBody').querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', b === k)); applyKindVisibility(k.dataset.kind); }
});
$('itemBody').addEventListener('change', async e => {
  if (e.target.id !== 'f_upload' || !e.target.files[0]) return;
  const f = e.target.files[0];
  if (!/^image\/(jpeg|png|webp)$/.test(f.type)) { toast(t('photoType')); e.target.value = ''; return; }
  if (f.size > 5 * 1024 * 1024) { toast(t('photoSize')); e.target.value = ''; return; }
  const path = `${tripId}/${(crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2))}.${f.type.split('/')[1].replace('jpeg', 'jpg')}`;
  toast(t('uploading'));
  const privateUpload = CFG.PRIVATE_PHOTOS === true && data?.trip?.visibility === 'private';
  const bucket = privateUpload ? 'trip-photos-private' : 'trip-photos';
  const { error } = await sb.storage.from(bucket).upload(path, f, { contentType: f.type, upsert: false });
  if (error) { toast(errMsg(error)); return; }
  const url = privateUpload ? window.TS_PHOTOS.reference(path) : sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  const displayUrl = privateUpload ? await window.TS_PHOTOS.resolve(sb,url,session?.user.id) : url;
  $('f_photo').value = url; $('photoPrev').innerHTML = displayUrl ? `<img src="${esc(displayUrl)}" alt="">` : ''; toast(t('uploaded'));
});

/* ---------- 新增卡片 ---------- */
let addAfter = null;
function openAdd(kind, after) {
  addAfter = after || null;
  $('addKinds').innerHTML = Object.keys(KIND_ICON).map(k => `<button type="button" data-kind="${k}" aria-pressed="${k === (kind || 'place')}">${ic(KIND_ICON[k])}${t('kinds')[k]}</button>`).join('');
  $('addTitle').value = ''; $('addErr').hidden = true;
  $('addDlg').showModal(); $('addTitle').focus();
}
$('addKinds').addEventListener('click', e => { const k = e.target.closest('[data-kind]'); if (k) $('addKinds').querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', b === k)); });
$('addForm').addEventListener('submit', async e => {
  e.preventDefault();
  const title = $('addTitle').value.trim();
  if (!title) { $('addErr').hidden = false; $('addTitle').focus(); return; }
  const kind = $('addKinds').querySelector('[aria-pressed=true]').dataset.kind;
  $('addOk').classList.add('busy');
  try {
    const it = await write('add_item', { p_trip: tripId, p_day: day().id, p_kind: kind, p_title: title, p_after: addAfter }, { noReload: true });
    $('addDlg').close();
    await load();
    if (it && it.id) openEditor(it.id);
  } catch (err) { /* 已提示 */ } finally { $('addOk').classList.remove('busy'); }
});

/* ---------- 分享設定（FR-13、FR-16、FR-18） ---------- */
async function inviteLink(kind) {
  const k = `ts-inv-${kind}-${tripId}`; let tok = null; try { tok = sessionStorage.getItem(k); } catch (e) {}
  if (!tok) { tok = await rpc('create_invite', { p_trip: tripId, p_kind: kind }); try { sessionStorage.setItem(k, tok); } catch (e) {} }
  return SH.inviteUrl(tripId, tok);
}
const copyText = s => SH.copy(s);
const sheetKind = {};   // 連結 → edit／view／read，記錄是從哪個分享方式送出
function sheetHtml(url, kind, text) { sheetKind[url] = kind; return SH.sheet({ url, text, title: data.trip.title, lang, ic, esc, pub: kind === 'read' }); }
async function fillInvite(box, kind) {
  box.innerHTML = `<p class="hint">${t('preparing')}</p>`;
  try { const link = await inviteLink(kind); box.innerHTML = sheetHtml(link, kind, (kind === 'edit' ? t('lineText') : t('viewText'))(data.trip.title)); }
  catch (e) { box.innerHTML = `<p class="err">${esc(errMsg(e))}</p>`; }
}
function openSheetDlg(title, hint, html) {
  $('sheetTitle').textContent = title; $('sheetHint').textContent = hint; $('sheetBody').innerHTML = html;
  $('sheetDlg').showModal();
}
function openInvite() {
  if (!isOwner()) { toast(t('ownerOnly')); return; }
  openSheetDlg(t('inviteTitle'), t('editLinkHint'), '');
  fillInvite($('sheetBody'), 'edit');
}
function openReadShare() {
  openSheetDlg(t('shareTitle'), t('shareReadHint'), sheetHtml(SH.readUrl(tripId), 'read', t('readText')(data.trip.title)));
}
$('anonStat').addEventListener('change', async e => {
  const want = e.target.checked;
  try { await rpc('set_stats_consent', { p_stats: want }); toast(t('anonStatSaved')); }
  catch (err) { e.target.checked = !want; toast(errMsg(err)); }
});
SH.bind(document, (ch, url) => {
  if (ch === 'instagram') toast(SH.L[lang].igHint);
  if (ch === 'copy') toast(sheetKind[url] === 'edit' ? t('inviteCopied') : sheetKind[url] === 'view' ? t('viewCopied') : t('readUrlCopied'));
  if (session) sb.rpc('log_event', { p_name: 'share_opened', p_trip: tripId, p_props: { channel: ch, kind: sheetKind[url] || 'read' } }).then(() => {}, () => {});
});
function openShare() {
  if (!isOwner()) { toast(t('ownerOnly')); return; }
  const v = data.trip.visibility;
  $('shareBody').innerHTML = `
    <p class="fl">${t('visibility')}</p>
    ${['private', 'link', 'public'].map(k => `<label class="opt"><input type="radio" name="vis" value="${k}" ${k === v ? 'checked' : ''}><span><b>${ic({ private: 'ti-lock', link: 'ti-link', public: 'ti-world' }[k])} ${t('vis')[k]}</b><span class="hint">${t('visDesc')[k]}</span></span></label>`).join('')}
    <div id="pubBox" ${v === 'public' ? '' : 'hidden'}><div class="warnbox">${t('pubPreview')}</div>
      <label class="chk"><input type="checkbox" id="pubAgree" ${v === 'public' ? 'checked' : ''}>${t('pubAgree')}</label></div>
    <div class="fsec"><h3>${ic('ti-user-plus')}${t('editLink')}</h3><p class="hint">${t('editLinkHint')}</p>
      <div id="shEdit"></div></div>
    <div class="fsec"><h3>${ic('ti-eye')}${t('viewLink')}</h3><p class="hint">${t('viewLinkHint')}</p>
      <div id="shView"><button class="bl" data-act="showView">${ic('ti-link')}${t('makeViewLink')}</button></div></div>
    <div class="fsec" id="readBox" ${v === 'private' ? 'hidden' : ''}><h3>${ic('ti-world')}${t('readUrl')}</h3><p class="hint">${t('readUrlHint')}</p>
      ${sheetHtml(SH.readUrl(tripId), 'read', t('readText')(data.trip.title))}</div>
    <div class="fsec" id="spBox"><h3>${ic('ti-notebook')}${t('spTitle')}</h3><p class="hint">${t('spHint')}</p>
      <label class="fl" for="spSub">${t('spSub')}</label><input class="inp" id="spSub" maxlength="40" placeholder="${esc(SH.subtitle(lang, days().length, data.trip.party_size))}" value="${esc(data.trip.share_subtitle || '')}">
      <p class="hint">${t('spSubHint')}</p>
      <label class="fl" for="spNotes">${t('spNotes')}</label><textarea class="ta" id="spNotes" rows="5" placeholder="${esc(t('spNotesPh'))}">${esc((data.trip.share_notes || []).join('\n'))}</textarea>
      <p class="hint">${t('spNotesHint')}</p>
      <span class="fl" id="spThemeL">${t('spTheme')}</span><div class="sp-themes" role="radiogroup" aria-labelledby="spThemeL">${SP_THEMES.map(([k, bg, ac], i) => `<label class="sp-th"><input type="radio" name="spTheme" value="${k}" ${k === (data.trip.share_theme || 'paper') ? 'checked' : ''}><span class="sw" style="background:${bg};border-color:${ac}"><i style="background:${ac}"></i></span>${esc(t('themeNames')[i])}</label>`).join('')}</div>
      <p class="hint">${t('spThemeHint')}</p>
      <div class="warnbox">${t('spWarn')}</div>
      <div class="linkrow"><button class="bd" data-act="saveSharePage">${ic('ti-check')}${t('spSave')}</button><a class="bl" id="spOpen" href="trip.html?trip=${encodeURIComponent(tripId)}" target="_blank" rel="noopener">${ic('ti-external-link')}${t('spOpen')}</a></div></div>
    <div class="fsec"><h3>${ic('ti-users')}${t('membersTitle')}</h3>
      ${(data.members || []).map(m => `<div class="mem"><span class="dot${onlineList().some(p => p.nickname === m.nickname) ? ' on' : ''}"></span>${esc(m.nickname || '—')}${m.is_me ? ` (${t('you')})` : ''}<span class="role">${t('roles')[m.role]}</span>${m.role !== 'owner' ? `<button class="bl" style="height:28px" data-act="removeMember" data-id="${m.user_id}">${t('removeMember')}</button>` : ''}</div>`).join('')}
      <div class="linkrow"><button class="btn-danger" data-act="revokeAll">${ic('ti-link-off')}${t('revokeAll')}</button></div><p class="hint">${t('revokeHint')}</p></div>`;
  $('shareDlg').showModal();
  fillInvite($('shEdit'), 'edit');
}
// 分享頁配色：與首頁、編輯器同樣 5 套（底色、主色）；分享頁的實際色票在 trip.css
const SP_THEMES = [['paper', '#FBF4EA', '#B5483B'], ['kraft', '#E8DDC5', '#8E6538'], ['peach', '#FFF0E8', '#C0675A'], ['sage', '#EAF0E7', '#557358'], ['ocean', '#E6F1F7', '#3F6E8E']];
const sharePageForm = () => ({ sub: $('spSub').value.trim(), notes: $('spNotes').value.split('\n').map(s => s.trim()).filter(Boolean), theme: ($('shareBody').querySelector('input[name=spTheme]:checked') || {}).value || 'paper' });
function sharePageDirty() {
  const f = sharePageForm();
  return f.sub !== (data.trip.share_subtitle || '') || f.notes.join('\n') !== (data.trip.share_notes || []).join('\n') || f.theme !== (data.trip.share_theme || 'paper');
}
// 回傳 true = 已送出（或離線排隊中）；false = 內容不合規定或寫入失敗，對話框留著讓使用者修改
async function saveSharePage() {
  const { sub, notes, theme } = sharePageForm();
  const len = s => Array.from(s).length;   // 與資料庫 char_length 一致（表情符號算一個字）
  if (len(sub) > 40) { toast(t('errors').invalid_subtitle); return false; }
  if (notes.length > 12) { toast(t('errors').too_many_notes); return false; }
  if (notes.some(n => len(n) > 60)) { toast(t('errors').note_too_long); return false; }
  try {
    const r = await write('set_share_page', { p_trip: tripId, p_subtitle: sub || null, p_notes: notes, p_theme: theme });
    if (r) { data.trip.share_subtitle = r.share_subtitle; data.trip.share_notes = r.share_notes; data.trip.share_theme = r.share_theme; toast(t('spSaved')); }
    return true;
  } catch (e) { return false; }
}
$('shareBody').addEventListener('change', e => { if (e.target.name === 'vis') { $('pubBox').hidden = e.target.value !== 'public'; $('readBox').hidden = e.target.value === 'private'; } });
$('shareSave').addEventListener('click', async () => {
  const v = ($('shareBody').querySelector('input[name=vis]:checked') || {}).value;
  if (v !== data.trip.visibility && v === 'public' && !$('pubAgree').checked) { toast(t('pubNeedAgree')); return; }
  if (sharePageDirty() && !(await saveSharePage())) return;   // 分享頁有改就一起存，不用另外按一次
  if (v === data.trip.visibility) return $('shareDlg').close();
  try { await write('set_visibility', { p_trip: tripId, p_visibility: v, p_agree_public_license: v === 'public' }); $('shareDlg').close(); toast(t('visSaved')); } catch (e) {}
});

/* ---------- 行程設定（FR-02） ---------- */
function openSettings() {
  if (!isOwner()) { toast(t('ownerOnly')); return; }
  const tr = data.trip, cur = tr.base_currency || '';
  $('setBody').innerHTML = `
    <label class="fl" for="s_title">${t('fTripTitle')}</label><input class="inp" id="s_title" maxlength="80" value="${esc(tr.title)}">
    <div class="row2"><div><label class="fl" for="s_start">${t('fStartDate')}</label><input class="inp" type="date" id="s_start" value="${esc(tr.start_date)}"></div>
      <div><label class="fl" for="s_party">${t('fParty')}</label><select class="sel" id="s_party">${t('partyOpts').map(([k, l]) => `<option value="${k}" ${k === (tr.party_size || '') ? 'selected' : ''}>${l}</option>`).join('')}</select></div></div>
    <p class="hint">${t('startHint')(days().length)}</p>
    <div class="row2"><div><label class="fl" for="s_cur">${t('fBaseCur')}</label><select class="sel" id="s_cur"><option value="">—</option>${CURRENCIES.map(c => `<option ${c === cur ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
      <div><label class="fl" for="s_cap">${t('fCap')}</label><input class="inp" type="number" min="0" step="any" id="s_cap" value="${cur ? toMajor(tr.budget_cap_minor, cur) : ''}"></div></div>
    <div class="fsec"><h3>${ic('ti-calendar-minus')}${t('removeDay')}</h3><p class="hint">${t('removeDayHint')}</p>
      <div class="linkrow"><select class="sel" id="s_day" style="max-width:260px">${days().map(d => `<option value="${d.id}">DAY ${d.day_index} · ${t('mdw')(parse(d.date))} · ${t('stops')(itemsOf(d.id).length)}</option>`).join('')}</select><button class="btn-danger" data-act="removeDay" ${days().length <= 1 ? 'disabled' : ''}>${t('remove')}</button></div></div>
    <div class="fsec"><h3>${ic('ti-download')}${t('exportTitle')}</h3><div class="linkrow"><button class="bl" data-act="exportJson">${ic('ti-file-code')}JSON</button><button class="bl" data-act="print">${ic('ti-printer')}${t('pdf')}</button></div></div>`;
  $('setDlg').showModal();
}
$('setSave').addEventListener('click', async () => {
  const tr = data.trip, patch = {}, cur = $('s_cur').value || null;
  if ($('s_title').value.trim() && $('s_title').value.trim() !== tr.title) patch.title = $('s_title').value.trim();
  if ($('s_start').value && $('s_start').value !== tr.start_date) patch.start_date = $('s_start').value;
  if (($('s_party').value || null) !== (tr.party_size || null)) patch.party_size = $('s_party').value || null;
  if (cur !== (tr.base_currency || null)) patch.base_currency = cur;
  const cap = cur ? toMinor($('s_cap').value, cur) : null;
  if (cap !== (tr.budget_cap_minor == null ? null : tr.budget_cap_minor)) patch.budget_cap_minor = cap;
  if (!Object.keys(patch).length) return $('setDlg').close();
  try { await write('update_trip', { p_trip: tripId, p_patch: patch }); $('setDlg').close(); toast(t('saved')); } catch (e) {}
});

/* ---------- 郵戳選擇（FR-40） ---------- */
let stampItem = null;
function openStamps(itemId) {
  stampItem = itemId;
  const on = new Set((data.item_stamps || []).filter(x => x.item_id === itemId).map(x => x.stamp_type_id));
  $('stampBody').innerHTML = `<p class="hint">${t('stampLinkedHint')}</p>
    <div class="picklist">${(data.stamp_types || []).map(s => `<button type="button" data-act="toggleStamp" data-id="${itemId}" data-stamp="${s.id}" aria-current="${on.has(s.id)}"><span class="rs" data-ink="${esc(s.ink)}" style="width:40px;height:40px"><span>${esc(s.label)}</span></span>${esc(s.label)}${on.has(s.id) ? ` · ${t('stamped')}` : ''}<span style="margin-left:auto" data-act="delStampType" data-stamp="${s.id}" role="button" aria-label="${t('deleteStampType')}">${ic('ti-trash')}</span></button>`).join('') || `<p class="hint">${t('noStamps')}</p>`}</div>
    <form id="newStamp" class="fsec"><h3>${ic('ti-plus')}${t('newStamp')}</h3><div class="row2"><div><label class="fl" for="ns_label">${t('stampLabel')}</label><input class="inp" id="ns_label" maxlength="12"></div>
      <div><label class="fl" for="ns_ink">${t('stampInk')}</label><select class="sel" id="ns_ink">${['red', 'brown', 'green', 'blue', 'purple'].map(k => `<option value="${k}">${t('inks')[k]}</option>`).join('')}</select></div></div>
      <div class="linkrow"><button class="bd">${t('create')}</button></div></form>`;
  $('stampDlg').showModal();
}
$('stampBody').addEventListener('submit', async e => {
  e.preventDefault(); const label = $('ns_label').value.trim(); if (!label) return;
  try { await write('create_stamp_type', { p_trip: tripId, p_label: label, p_ink: $('ns_ink').value }, { noReload: true }); await load(); openStamps(stampItem); } catch (err) {}
});

/* ---------- 移到其他天 ---------- */
let moveItemId = null;
function openMove(id) {
  moveItemId = id; const it = items().find(i => i.id === id);
  $('moveBody').innerHTML = `<div class="picklist">${days().map(d => `<button type="button" data-act="moveTo" data-day="${d.id}" aria-current="${d.id === it.day_id}">DAY ${d.day_index} · ${t('mdw')(parse(d.date))}${d.subtitle ? ' · ' + esc(d.subtitle) : ''}</button>`).join('')}</div>`;
  $('moveDlg').showModal();
}

/* ---------- 實際花費（FR-41） ---------- */
let actualItem = null;
$('actualForm').addEventListener('submit', async e => {
  e.preventDefault();
  const it = actualItem, cur = it.currency || data.trip.base_currency, v = $('acInput').value.trim(), m = toMinor(v, cur);
  if (!v || m == null || m < 0) { $('acErr').hidden = false; return; }
  $('actualDlg').close();
  await write('set_visit', { p_item: it.id, p_status: it.visit_status === 'unknown' ? 'went' : it.visit_status, p_actual_minor: m }).catch(() => {});
});

/* ---------- 實際體驗：停留與排隊（v36） ---------- */
let expItem = null;
$('expForm').addEventListener('submit', async e => {
  e.preventDefault();
  const sv = $('exStay').value.trim(), qv = $('exQueue').value.trim();
  const st = sv === '' ? null : Number(sv), qu = qv === '' ? null : Number(qv);
  const bad = (st != null && !(Number.isInteger(st) && st >= 1 && st <= 1440)) || (qu != null && !(Number.isInteger(qu) && qu >= 0 && qu <= 600));
  if (bad || $('exStay').validity.badInput || $('exQueue').validity.badInput) { $('exErr').hidden = false; return; }
  $('expDlg').close();
  await write('set_experience', { p_item: expItem.id, p_stay_min: st, p_queue_min: qu }).catch(() => {});
});

/* ---------- 確認框 ---------- */
let confirmFn = null;
function confirmBox(title, body, ok, fn) { $('cfTitle').textContent = title; $('cfBody').textContent = body; $('cfOk').textContent = ok; confirmFn = fn; $('confirmDlg').showModal(); }
$('cfOk').addEventListener('click', () => { $('confirmDlg').close(); const f = confirmFn; confirmFn = null; if (f) f(); });

/* ---------- 列印（全部天數） ---------- */
function buildPrint() {
  const tr = data.trip;
  $('printArea').innerHTML = `<h1>${esc(tr.title)}</h1><p class="pm">${esc(tr.start_date)} – ${esc(tr.end_date)}</p>` + days().map(d => {
    const l = itemsOf(d.id);
    return `<h2>DAY ${d.day_index} · ${t('mdw')(parse(d.date))}${d.subtitle ? ' · ' + esc(d.subtitle) : ''}</h2>` + (l.map(i => `<div class="pi"><span>${i.start_time ? hhmm(i.start_time) + (i.end_time ? '–' + hhmm(i.end_time) : '') : ''}</span><span><b>${esc(i.title)}</b> <span class="pm">${t('kinds')[i.kind]}${estOf(i) != null ? ' · ' + t('approxPP')(money(perPerson(i), i.currency)) : ''}${i.booking_status ? ' · ' + t('bstat')[i.booking_status] : ''}${legOf(i, l) ? ' · ' + legText(i.extra) + (i.extra.leg_est ? t('aiEstParen') : '') : ''}</span>${(i.extra || {}).desc ? `<br><span class="pm">${esc(i.extra.desc)}</span>` : ''}</span></div>`).join('') || `<p class="pm">${t('unplanned')}</p>`);
  }).join('') + `<p class="pm" style="margin-top:18px">Travel Studio</p>`;
}
window.addEventListener('beforeprint', () => { if (data) buildPrint(); });

/* ---------- 事件委派 ---------- */
document.addEventListener('submit', async e => {
  const f = e.target.closest('.memo-add'); if (!f) return;
  e.preventDefault(); const inp = f.querySelector('input'), body = inp.value.trim(); if (!body) return;
  inp.disabled = true;
  try { await write('add_memo', { p_item: f.dataset.memo, p_body: body }); inp.value = ''; } catch (err) {} finally { inp.disabled = false; }
});
document.addEventListener('click', async e => {
  const out = e.target.closest('a[data-out]');
  if (out && session) sb.rpc('log_event', { p_name: 'outbound_clicked', p_trip: tripId, p_props: { kind: out.dataset.out } }).then(() => {}, () => {});
  const a = e.target.closest('[data-act]'); if (!a || a.disabled) return;
  const act = a.dataset.act, id = a.dataset.id;
  const it = id ? items().find(i => i.id === id) : null;
  if (act.slice(0, 2) === 'lg' && window.TS_LEDGER) return window.TS_LEDGER.act(act, a, e);   // 帳本的動作都以 lg 開頭
  switch (act) {
    case 'day': dayIdx = +a.dataset.dix; history.replaceState(null, '', `#day=${dayIdx + 1}`); renderDays(); renderMain(); renderAside(); window.scrollTo({ top: 0 }); break;
    case 'addDay': try { await write('add_day', { p_trip: tripId }, { noReload: true }); await load(); dayIdx = days().length - 1; render(); } catch (err) {} break;
    case 'add': openAdd(); break;
    case 'edit': openEditor(id); break;
    case 'up': case 'down': {
      const list = itemsOf(it.day_id), k = list.findIndex(x => x.id === id);
      await write('move_item', { p_item: id, p_day: it.day_id, p_index: k + (act === 'up' ? -1 : 1) }).catch(() => {});
      break;
    }
    case 'moveDay': openMove(id); break;
    case 'moveTo': $('moveDlg').close(); await write('move_item', { p_item: moveItemId, p_day: a.dataset.day, p_index: 9999 }).catch(() => {}); toast(t('moved')); break;
    case 'dup': await write('duplicate_item', { p_item: id }).catch(() => {}); break;
    case 'del': confirmBox(t('delItemTitle'), t('delItemBody')(it.title), t('remove'), () => write('delete_item', { p_item: id }).catch(() => {})); break;
    case 'visit': {
      const status=it.visit_status===a.dataset.v?'unknown':a.dataset.v;
      const save=()=>write('set_visit',{p_item:id,p_status:status}).catch(()=>{});
      if(!window.TS_DEMO&&it.visit_status==='went'&&status!=='went')confirmBox(reviewText('取消實際造訪？','Undo visit?'),reviewText('此站的所有旅伴評價將一併清除。','All traveller reviews for this stop will be cleared.'),reviewText('確認','Confirm'),save);else await save(); break;
    }
    case 'review-rating': {
      if(!canEdit() || it?.visit_status!=='went') break;
      const n=Number(a.dataset.v);
      await write('set_review',{p_item:id,p_field:'rating',p_value:ownReview(it).rating===n?null:n}).catch(()=>{}); break;
    }
    case 'review-recommend': {
      if(!canEdit() || it?.visit_status!=='went') break;
      const v=a.dataset.v==='true';
      await write('set_review',{p_item:id,p_field:'recommended',p_value:ownReview(it).recommended===v?null:v}).catch(()=>{}); break;
    }
    case 'review-details': openReviewDetails(it); break;
    case 'review-clear': {
      if(!canEdit() || it?.visit_status!=='went') break;
      confirmBox(reviewText('清除我的評價？','Clear my review?'),reviewText('星等、推薦、評語及照片都會移除。','Remove rating, recommendation, text and photo.'),t('reviewClear'),async()=>{try{const old=ownReview(it).photo_path;const result=await write('set_review',{p_item:id,p_field:'clear',p_value:null});if(result&&old&&!window.TS_DEMO)await sb.storage.from('review-photos').remove([old]);}catch(_){}}); break;
    }
    case 'actual': {
      const cur = it.currency || data.trip.base_currency;
      if (!cur) { toast(t('needCurrency')); break; }
      actualItem = it;
      $('acLabel').textContent = t('actualPrompt')(cur);
      $('acInput').value = it.actual_minor != null ? toMajor(it.actual_minor, cur) : '';
      $('acErr').hidden = true; $('actualDlg').showModal(); $('acInput').focus();
      break;
    }
    case 'exp': {
      expItem = it;
      $('exStay').value = it.stay_min != null ? it.stay_min : '';
      $('exQueue').value = it.queue_min != null ? it.queue_min : '';
      $('exErr').hidden = true; $('expDlg').showModal(); $('exStay').focus();
      break;
    }
    case 'confShift': {
      const dur = it.start_time && it.end_time ? toMin(it.end_time) - toMin(it.start_time) : 60;
      await write('update_item', { p_item: id, p_patch: { start_time: a.dataset.to, end_time: fromMin(toMin(a.dataset.to) + dur) }, p_base: {} }).catch(() => {});
      break;
    }
    case 'confTransport': openAdd('transport', id); break;
    case 'confIgnore': await write('update_item', { p_item: id, p_patch: { extra: Object.assign({}, it.extra || {}, { ignore_conflict: a.dataset.key }) }, p_base: {} }).catch(() => {}); break;
    case 'subtitle': {
      if (!canEdit()) break;
      const d = day();
      $('subWrap').innerHTML = `<input class="sub-input" id="subInput" maxlength="60" value="${esc(d.subtitle || '')}" aria-label="${t('subtitleLabel')}">`;
      const inp = $('subInput'); inp.focus();
      const done = async save => { inp.onblur = null; if (save && inp.value.trim() !== (d.subtitle || '')) await write('set_day_subtitle', { p_day: d.id, p_text: inp.value }).catch(() => {}); else renderMain(); };
      inp.onblur = () => done(true);
      inp.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); inp.blur(); } if (ev.key === 'Escape') { inp.onblur = null; renderMain(); } };
      break;
    }
    case 'stampPick': openStamps(id); break;
    case 'toggleStamp': if (e.target.closest('[data-act=delStampType]')) break;
      await write('toggle_stamp', { p_item: id, p_stamp: a.dataset.stamp }, { noReload: $('stampDlg').open }).catch(() => {});
      if ($('stampDlg').open) { await load(); openStamps(stampItem); }
      break;
    case 'delStampType': {
      e.stopPropagation(); const s = (data.stamp_types || []).find(x => x.id === a.dataset.stamp);
      const n = (data.item_stamps || []).filter(x => x.stamp_type_id === s.id).length;
      $('stampDlg').close();
      confirmBox(t('delStampTitle'), t('delStampBody')(s.label, n), t('remove'), async () => { await write('delete_stamp_type', { p_stamp: s.id }).catch(() => {}); });
      break;
    }
    case 'delMemo': await write('delete_memo', { p_memo: id }).catch(() => {}); break;
    case 'unit': budgetUnit = a.dataset.u; renderAside(); break;
    case 'read': reading = !reading; render(); break;
    case 'print': buildPrint(); window.print(); sb.rpc('log_event', { p_name: 'export_pdf', p_trip: tripId, p_props: {} }).then(() => {}, () => {}); break;
    case 'lang': lang = lang === 'zh' ? 'en' : 'zh'; store.set('ts-lang', lang); render(); break;
    case 'theme': { const i = (THEMES.indexOf(theme) + 1) % THEMES.length; theme = THEMES[i]; store.set('ts-theme', theme); document.body.dataset.theme = theme; break; }
    case 'share': openShare(); break;
    case 'invite': openInvite(); break;
    case 'showView': fillInvite($('shView'), 'view'); break;
    case 'shareRead': openReadShare(); break;
    case 'report': openReport(); break;
    case 'saveSharePage': saveSharePage(); break;
    case 'removeMember': {
      const m = data.members.find(x => x.user_id === id);
      confirmBox(t('removeMemberTitle'), t('removeMemberBody')(m.nickname), t('removeMember'), async () => { await write('remove_collaborator', { p_trip: tripId, p_user: id }).catch(() => {}); if ($('shareDlg').open) $('shareDlg').close(); });
      break;
    }
    case 'revokeAll': $('shareDlg').close(); confirmBox(t('revokeTitle'), t('revokeBody'), t('revokeAll'), async () => {
      try { const n = await write('revoke_invites', { p_trip: tripId, p_remove_members: true }); ['edit', 'view'].forEach(k => { try { sessionStorage.removeItem(`ts-inv-${k}-${tripId}`); } catch (er) {} }); toast(t('revoked')(n || 0)); } catch (er) {}
    }); break;
    case 'settings': openSettings(); break;
    case 'removeDay': {
      const dId = $('s_day').value, d = days().find(x => x.id === dId), n = itemsOf(dId).length;
      $('setDlg').close();
      confirmBox(t('removeDayTitle')(d.day_index), t('removeDayBody')(n), t('remove'), async () => { await write('remove_day', { p_trip: tripId, p_day: dId }).catch(() => {}); dayIdx = 0; });
      break;
    }
    case 'exportJson': {
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const l = document.createElement('a'); l.href = url; l.download = `travel-studio-${tripId}.json`; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      break;
    }
    case 'useTheirs': closeEditor(); scheduleReload(0); break;
    case 'useMine': saveEditor(editing.pendingForce); break;
    case 'closeDlg': a.closest('dialog').close(); break;
    case 'linkAccount': signIn(null); break;
    case 'anonData':   // 匿名旅伴：匯出這個身分的資料、刪除匿名身分（規格書 12.4）
      $('anonTitle').textContent = t('anonDataTitle'); $('anonBody').textContent = t('anonDataBody');
      $('anonExportBtn').textContent = t('anonExport'); $('anonDeleteBtn').textContent = t('anonDelete');
      $('anonStatT').textContent = t('anonStatT'); $('anonStatD').textContent = t('anonStatD');
      try { const rows = await rpc('my_consent'); $('anonStat').checked = !!((rows || []).find(r => r.purpose === 'stats') || {}).granted; } catch (err) {}
      $('anonDlg').showModal(); break;
    case 'anonExport':
      try {
        const mine = await rpc('export_my_data');
        const url = URL.createObjectURL(new Blob([JSON.stringify(mine, null, 2)], { type: 'application/json' }));
        const l = document.createElement('a'); l.href = url; l.download = 'travel-studio-my-data.json'; document.body.appendChild(l); l.click(); l.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000); toast(t('anonExported'));
      } catch (err) { toast(errMsg(err)); }
      break;
    case 'anonDelete':
      $('anonDlg').close();
      confirmBox(t('anonDelTitle'), t('anonDelBody'), t('anonDelOk'), async () => {
        try { await rpc('delete_my_account'); await sb.auth.signOut(); location.replace('index.html'); }
        catch (err) { toast(errMsg(err)); }
      });
      break;
    case 'copyPublic': copyPublic(); break;
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape' && syncState === 'conflict') setSync('saved'); });

/* ---------- 登入（綁定帳號、複製公開行程、檢舉） ---------- */
const PENDING = 'ts-ed-pending';
function signIn(pending) {
  try { if (pending) sessionStorage.setItem(PENDING, JSON.stringify({ trip: tripId, act: pending })); } catch (e) {}
  AUTH.open({ sb, cfg: CFG, lang, ic, esc, link: !!(session && session.user.is_anonymous), redirectTo: location.href,
    onSignedIn: async s => { session = s; await load().catch(() => {}); resumePending(); } });
}
function resumePending() {
  let p = null; try { p = JSON.parse(sessionStorage.getItem(PENDING) || 'null'); sessionStorage.removeItem(PENDING); } catch (e) {}
  if (!p || p.trip !== tripId || !session) return;
  if (p.act === 'copy') copyPublic();
  if (p.act === 'report') openReport();
}
async function copyPublic() {
  // 起步模板：回首頁選出發日期再建立（日期整份平移），不直接沿用模板的佔位日期
  if (data && data.trip && data.trip.origin === 'platform') { location.href = 'index.html?tpl=' + encodeURIComponent(tripId); return; }
  if (!session || session.user.is_anonymous) return signIn('copy');
  try { const nid = await rpc('copy_trip', { p_trip: tripId }); location.href = `editor.html?trip=${encodeURIComponent(nid)}`; }
  catch (er) {
    if (/consent_required/.test(er.message)) { toast(t('needConsent')); setTimeout(() => { location.href = 'index.html'; }, 1500); return; }
    toast(errMsg(er));
  }
}
function openReport() {
  if (!session) return signIn('report');
  $('reportBody').innerHTML = `<p class="hint">${t('reportHint')}</p>
    ${['inappropriate', 'copyright', 'privacy', 'spam', 'other'].map((k, i) => `<label class="opt"><input type="radio" name="rcat" value="${k}" ${i ? '' : 'checked'}><span><b>${t('rcat')[k][0]}</b><span class="hint">${t('rcat')[k][1]}</span></span></label>`).join('')}
    <label class="fl" for="rNote">${t('reportNote')}</label><textarea class="ta" id="rNote" maxlength="500"></textarea>
    <p class="hint">${t('reportContact')(esc(CFG.CONTACT_EMAIL))}</p>`;
  $('reportDlg').showModal();
}
$('reportSend').addEventListener('click', async () => {
  const cat = ($('reportBody').querySelector('input[name=rcat]:checked') || {}).value;
  $('reportSend').classList.add('busy');
  try { await rpc('report_trip', { p_trip: tripId, p_category: cat, p_note: $('rNote').value.trim() || null }); $('reportDlg').close(); toast(t('reportThanks')); }
  catch (e) { toast(errMsg(e)); } finally { $('reportSend').classList.remove('busy'); }
});

/* ---------- 啟動 ---------- */
function fatal(title, body) {
  document.querySelector('.app').hidden = true; $('mnav').hidden = true;
  $('fatal').hidden = false;
  $('fatal').innerHTML = `<h1>${esc(title)}</h1><p>${esc(body)}</p><p style="margin-top:14px"><a href="index.html">${t('backHome')}</a></p>`;
}
async function init() {
  document.body.dataset.theme = theme;
  if (!tripId) return fatal(t('notFound'), t('notFoundBody'));
  try {
    const { data: s } = await sb.auth.getSession(); session = s.session;
    await load();
    if (session && canEdit()) { try { await restoreQueue(); flushQueue(); } catch (e) { toast(errMsg(e)); } }
  } catch (e) {
    if (/forbidden/.test(e.message)) return fatal(t('noAccess'), session ? t('noAccessBody') : t('noAccessLogin'));
    return fatal(t('loadFailed'), errMsg(e));
  }
  const m = /day=(\d+)/.exec(location.hash); if (m) { dayIdx = Math.min(days().length - 1, Math.max(0, +m[1] - 1)); render(); }
  if (wantRead) { reading = true; render(); }
  if (location.hash === '#share' && isOwner()) openShare();
  if (location.hash === '#report' && !data.role) openReport();   // 從分享頁的「檢舉這份行程」過來
  $('skel').hidden = true;
  if (session) rpc('touch_activity').catch(() => {});   // 記錄最後活動時間（匿名帳號 12 個月無活動才清理；一天最多記一次）
  resumePending();
  startRealtime();
  sb.auth.onAuthStateChange((ev, s) => { const was = session && session.user.id; session = s; if ((s && s.user.id) !== was) { window.TS_PHOTOS.clear(); queue.splice(0); queueScope = null; if (s) scheduleReload(0); } });
}
// 給帳本（ledger.js）用的接口：帳本是另一個檔案，透過這裡使用編輯器的資料與工具
window.TS_ED = { tripId, rpc, write, toast, errMsg, esc, ic, money, digits, toMinor, toMajor, parse, iso, CURRENCIES, confirmBox, copyText, render,
  lang: () => lang, data: () => data, session: () => session, role, canEdit, isOwner, days, items,
  log: (n, p) => { if (session) sb.rpc('log_event', { p_name: n, p_trip: tripId, p_props: p || {} }).then(() => {}, () => {}); } };
init();
})();
