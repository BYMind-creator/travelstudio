/* Travel Studio 分享連結頁（手帳版型）
   閱讀網址 /t/<行程ID> 會轉到 trip.html?trip=<行程ID>。
   讀取：get_trip。非成員拿到的是資料庫遮蔽後的版本（沒有訂位代碼、付款、實際花費、提醒日、備忘、成員名單），
         所以這一頁不需要、也不應該自己再判斷哪些欄位能不能顯示。
   成員（旅伴）會多看到三樣：小錢包、時間衝突提醒、去了沒的標記。
   這一頁只讀不寫；唯一的寫入是已登入的非成員打開時記一筆 share_opened 事件。 */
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

const CFG = window.TS_CONFIG, SH = window.TS_SHARE;
const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
  auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
});
const $ = id => document.getElementById(id);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stored = (k, d) => { try { return localStorage.getItem(k) || d; } catch (e) { return d; } };
const lang = stored('ts-lang', (navigator.language || 'zh').toLowerCase().startsWith('zh') ? 'zh' : 'en');
const QS = new URLSearchParams(location.search);
const tripId = QS.get('trip') || '';
const LAYOUT43 = QS.get('layout') === '43';   // 橫式 4:3 手帳頁
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const safeUrl = u => /^https:\/\/[^\s<>"]+$/i.test(u || '');
const parse = v => { const [y, m, d] = String(v).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const hhmm = s => s ? String(s).slice(0, 5) : '';
const toMin = s => { if (!s) return null; const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };

const T = {
  zh: {
    loading: '讀取行程中…', home: '回首頁',
    forbidden: '這份行程沒有公開，或連結已經失效。', failed: '讀不到這份行程，請稍後再試。',
    date: d => `${d.getMonth() + 1}/${d.getDate()}（${'日一二三四五六'[d.getDay()]}）`,
    md: d => `${d.getMonth() + 1}/${d.getDate()}`,
    overview: '行程總覽', notes: '重要小紙條', wallet: '小錢包', membersOnly: '只有成員看得到',
    paid: '已付款', unpaid: '尚未支付（預估）', walletNote: '整團金額，都是預估；旅途中記的實際花費另外計算。',
    todoH: n => `還沒訂（${n}）`, bookedH: n => `已訂好（${n}）`, remind: d => `${d} 提醒`, noRemind: '未設提醒', noCode: '沒有代碼',
    conflictLabel: '時間衝突', conflict: (n, a, b) => `DAY ${n}「${a}」和「${b}」的時間太近`,
    went: '去了', skipped: '沒去', visitHint: '出發前一天起，可以在編輯行程裡標記每一站「去了」或「沒去」。',
    more: n => `還有 ${n} 項`, emptyDay: '這一天還沒排行程。',
    modes: { walk: '步行', train: '鐵路／捷運', bus: '公車', taxi: '計程車／叫車', flight: '飛機', boat: '船' },
    leg: (m, n) => (m ? `${m}約 ${n} 分` : `車程約 ${n} 分`), legNote: '車程是 AI 預估的，出發前請用地圖確認。',
    qrWide: '掃描看完整行程', qrNarrow1: '給朋友掃描', qrNarrow2: '一起看這份行程', credit: '以 Travel Studio 製作',
    strip: '你是這份行程的旅伴', edit: '編輯行程', full: '看完整行程', print: '列印／PDF', useTpl: '用這份開始', report: '檢舉這份行程',
    privacy: '隱私權政策', terms: '服務條款', privacyUrl: 'privacy.html', termsUrl: 'terms.html',
    coverAlt: '封面照片', dayAlt: n => `DAY ${n} 照片`, noPhoto: '沒有照片', qrAlt: '這份行程的 QR code',
    periods: ['上午', '下午', '晚上'],
    ls: '橫式 4:3', portrait: '回直式', lsHint: '橫式頁適合電腦、平板、列印或截圖分享；用手機看請把手機轉橫。',
    lsBar: n => `橫式 4:3 手帳頁 · 共 ${n} 頁`, lsDays: (a, b) => a === b ? `DAY ${a}` : `DAY ${a}–${b}`, lsMore: n => `還有 ${n} 項`, lsMoreDays: n => `還有 ${n} 天`, lsMoreNotes: n => `還有 ${n} 則`
  },
  en: {
    loading: 'Loading trip…', home: 'Back to home',
    forbidden: 'This trip is not shared, or the link is no longer valid.', failed: 'Could not load this trip. Please try again later.',
    date: d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'short' }),
    md: d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    overview: 'Overview', notes: 'Important notes', wallet: 'Wallet', membersOnly: 'Members only',
    paid: 'Paid', unpaid: 'Unpaid (est.)', walletNote: 'Whole-group amounts, all estimates. Actual spending is tracked separately.',
    todoH: n => `To book (${n})`, bookedH: n => `Booked (${n})`, remind: d => `Remind ${d}`, noRemind: 'No reminder', noCode: 'No code',
    conflictLabel: 'Time conflict', conflict: (n, a, b) => `DAY ${n}: “${a}” and “${b}” are too close`,
    went: 'Went', skipped: 'Skipped', visitHint: 'From the day before departure, mark each stop as went or skipped in the editor.',
    more: n => `${n} more`, emptyDay: 'Nothing planned for this day yet.',
    modes: { walk: 'Walk', train: 'Train / metro', bus: 'Bus', taxi: 'Taxi / ride-hail', flight: 'Flight', boat: 'Boat' },
    leg: (m, n) => (m ? `${m}, about ${n} min` : `About ${n} min travel`), legNote: 'Travel times are AI estimates. Check them on a map before you go.',
    qrWide: 'Scan to open this trip', qrNarrow1: 'Let a friend scan', qrNarrow2: 'to see this trip', credit: 'Made with Travel Studio',
    strip: 'You are a member of this trip', edit: 'Edit trip', full: 'View full trip', print: 'Print / PDF', useTpl: 'Start with this', report: 'Report this trip',
    privacy: 'Privacy', terms: 'Terms', privacyUrl: 'privacy-en.html', termsUrl: 'terms-en.html',
    coverAlt: 'Cover photo', dayAlt: n => `Photo for day ${n}`, noPhoto: 'No photo', qrAlt: 'QR code for this trip',
    periods: ['Morning', 'Afternoon', 'Evening'],
    ls: 'Landscape 4:3', portrait: 'Portrait view', lsHint: 'Landscape pages suit computers, tablets, printing or screenshots. On a phone, turn it sideways.',
    lsBar: n => `Landscape 4:3 pages · ${n} in total`, lsDays: (a, b) => a === b ? `DAY ${a}` : `DAY ${a}–${b}`, lsMore: n => `${n} more`, lsMoreDays: n => `${n} more days`, lsMoreNotes: n => `${n} more notes`
  }
};
const t = k => T[lang][k];

const svg = (body, size, sw) => `<svg width="${size || 20}" height="${size || 20}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw || 2}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ICON = {
  check: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="1.5" y="1.5" width="17" height="17" rx="4" stroke="currentColor" stroke-width="1.8"/><path d="M5.5 10.5l3 3 6-7" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  note: svg('<path d="M13 20l7-7"/><path d="M13 20v-6a1 1 0 0 1 1-1h6V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h7z"/>'),
  pin: svg('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', 22),
  tack: svg('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>'),
  wallet: svg('<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>', 22),
  lock: svg('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', 13, 2.2),
  users: svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>', 18),
  place: svg('<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>', 32, 1.6),
  food: svg('<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3zm0 0v7"/>', 32, 1.6),
  activity: svg('<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>', 32, 1.6),
  lodging: svg('<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>', 32, 1.6),
  transport: svg('<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>', 32, 1.6)
};

function fail(msg) {
  const el = $('tp'); el.removeAttribute('aria-busy');
  el.innerHTML = `<p class="tp-msg">${esc(msg)}<br><a href="index.html">${esc(t('home'))}</a></p>`;
}

/* ---------- 金額與人數（算法與編輯器一致） ---------- */
function partySize(d) {
  const p = d.trip.party_size;
  if (p && /^\d+$/.test(p)) return +p;
  if (p === '7-9') return 8; if (p === '10+') return 10;
  return Math.max(1, (d.members || []).length);
}
function digits(cur) { try { return new Intl.NumberFormat('en', { style: 'currency', currency: cur }).resolvedOptions().maximumFractionDigits; } catch (e) { return 2; } }
function money(minor, cur) { return `${cur} ${(minor / Math.pow(10, digits(cur))).toLocaleString('en-US', { maximumFractionDigits: digits(cur) })}`; }

/* ---------- 時間衝突（與編輯器同一套規則：相鄰兩站；中間有交通卡用交通卡的分鐘數，沒有就用這一站自己的車程 extra.leg_min） ---------- */
function conflictsOf(list) {
  const out = []; let prev = null, transport = 0, legs = 0;
  list.forEach(i => {
    if (i.kind === 'transport') { transport += +(i.extra && i.extra.duration) || 0; return; }
    if (i.kind === 'lodging' || i.kind === 'note') return;
    legs += +(i.extra && i.extra.leg_min) || 0;
    if (!i.start_time) return;
    if (prev && prev.end_time) {
      const gap = toMin(i.start_time) - toMin(prev.end_time), need = transport || legs;
      const key = `${hhmm(prev.end_time)}-${hhmm(i.start_time)}-${need}`;
      if ((gap < need || (gap === 0 && need === 0)) && !(i.extra && i.extra.ignore_conflict === key)) out.push({ prev, cur: i });
    }
    prev = i; transport = 0; legs = 0;
  });
  return out;
}
/* ---------- 車程（v35）：寫在站自己的卡片上＝從上一站過來。當天前面有一站才顯示 ---------- */
const LEG_KINDS = ['place', 'food', 'activity', 'lodging'];
function legsOf(list) {
  const out = new Map(); let seen = false;
  list.forEach(i => {
    if (!LEG_KINDS.includes(i.kind)) return;
    const ex = i.extra || {}, m = +ex.leg_min || 0;
    if (seen && m) out.set(i.id, { text: t('leg')(t('modes')[ex.leg_mode] || '', m), est: ex.leg_est === true });
    seen = true;
  });
  return out;
}

/* ---------- 各區塊 ---------- */
function stampHtml(d) {
  const nm = d.place && d.place.name_en ? String(d.place.name_en).toUpperCase() : '';
  if (!nm || nm.length > 14 || !/^[A-Z .'-]+$/.test(nm)) return '';
  return `<div class="tp-stamp" aria-hidden="true"><span>TRAVEL</span><b${nm.length > 6 ? ' class="sm"' : ''}>${esc(nm)}</b><span>${parse(d.trip.start_date).getFullYear()}</span></div>`;
}
function dayTitle(day) {
  const s = (day.subtitle || '').trim();
  if (!s) return esc(t('date')(parse(day.date)));
  const k = s.indexOf('｜');
  return k > 0 ? `<em>${esc(s.slice(0, k))}</em>｜${esc(s.slice(k + 1))}` : esc(s);
}
// 上午 05:00–11:59、下午 12:00–17:59、晚上 18:00–04:59。沒填時間的卡片跟著前一張；第一張有時間的卡片之前的不標時段。
// 整天都沒填時間就不分段。回傳 [{ item, idx, head }]，head 是這張卡片前面要插入的時段標籤（0／1／2）或 null。
function periodOf(s) { const m = toMin(s); return m == null ? null : m < 300 ? 2 : m < 720 ? 0 : m < 1080 ? 1 : 2; }
function withPeriods(list) {
  if (!list.some(i => i.start_time)) return list.map((item, idx) => ({ item, idx, head: null }));
  let cur = null;
  return list.map((item, idx) => {
    const p = periodOf(item.start_time);
    const head = p != null && p !== cur ? p : null;
    if (p != null) cur = p;
    return { item, idx, head };
  });
}
function periodLi(p, hidden) { return `<li class="pd${hidden ? ' more' : ''}">${esc(t('periods')[p])}</li>`; }
function reviewSummary(i,member) {
 const rows=i.reviews||[];
 return rows.map(r=>{const stars=Number.isInteger(r.rating)&&r.rating>=1&&r.rating<=5?'★'.repeat(r.rating)+'☆'.repeat(5-r.rating)+' '+r.rating+'/5':'';
 const rec=r.recommended===true?(lang==='zh'?'推薦':'Recommend'):r.recommended===false?(lang==='zh'?'不推薦':'Not recommended'):'';
 const src=window.TS_PHOTOS.reviewDisplay(r);
 return '<span class="lgm" style="display:block;white-space:normal;overflow-wrap:anywhere">'+esc([stars,rec,r.body].filter(Boolean).join(' · '))+(src?'<img src="'+esc(src)+'" alt="'+(lang==='zh'?'實際造訪照片':'Visit photo')+'" loading="lazy" referrerpolicy="no-referrer" style="display:block;max-width:100%;max-height:140px;object-fit:contain">':'')+'</span>';}).join('');
}
function itemLi(i, idx, member, leg) {
  const cls = [i.kind === 'note' ? 'note' : '', idx >= 5 ? 'more' : '', member && i.visit_status === 'skipped' ? 'skip' : ''].filter(Boolean).join(' ');
  const tm = i.start_time ? `<span class="tm">${esc(hhmm(i.start_time))}</span>` : '';
  const vs = !member ? '' : i.visit_status === 'went' ? `<span class="vs">${esc(t('went'))}</span>` : i.visit_status === 'skipped' ? `<span class="vs no">${esc(t('skipped'))}</span>` : '';
  return `<li${cls ? ` class="${cls}"` : ''}><span class="mk">${i.kind === 'note' ? ICON.note : ICON.check}</span><span class="tx">${tm}${esc(i.title)}${leg ? `<span class="lgm">${esc(leg.text)}</span>` : ''}${reviewSummary(i,member)}</span>${vs}</li>`;
}
function dayHtml(day, list, member, fullUrl) {
  const n = day.day_index, hasSub = !!(day.subtitle || '').trim();
  const head = `<div class="hd"><span class="tag">DAY ${n}</span><h2>${dayTitle(day)}</h2>${hasSub ? `<span class="dt">${esc(t('date')(parse(day.date)))}</span>` : ''}</div>`;
  if (!list.length) return `<section class="tp-card tp-day">${head}<p class="empty">${esc(t('emptyDay'))}</p></section>`;
  const withPhoto = list.find(i => safeUrl(i.extra && i.extra.photo_url) && !isTemplateIllustration(i.extra.photo_url)) || list.find(i=>safeUrl(i.extra?.photo_url)) || list.find(i=>templateIllustration(i));
  const imageUrl=withPhoto&&(safeUrl(withPhoto.extra?.photo_url)?withPhoto.extra.photo_url:templateIllustration(withPhoto));
  const kind = (list.find(i => i.kind !== 'note') || list[0]).kind;
  const photo = withPhoto
    ? `<img class="ph" src="${esc(templateImageSrc(imageUrl))}" data-template-fallback="${esc(templateIllustration(withPhoto))}" alt="${esc(t('dayAlt')(n))}" data-kind="${esc(kind)}" loading="lazy" referrerpolicy="no-referrer">`
    : `<div class="ph none" role="img" aria-label="${esc(t('noPhoto'))}">${ICON[kind] || ICON.place}</div>`;
  const more = list.length > 5 ? `<p class="tp-more more-wrap"><a href="${esc(fullUrl)}#day=${n}">${esc(t('more')(list.length - 5))}</a></p>` : '';
  const legs = legsOf(list);
  const lis = withPeriods(list).map(({ item, idx, head }) => (head != null ? periodLi(head, idx >= 5) : '') + itemLi(item, idx, member, legs.get(item.id))).join('');
  return `<section class="tp-card tp-day">${head}${photo}${templatePhotoCredit(withPhoto?.extra?.photo_url)}<ul>${lis}</ul>${more}</section>`;
}
function walletHtml(d) {
  const items = d.items, party = partySize(d);
  const base = d.trip.base_currency || (items.find(i => i.currency) || {}).currency || null;
  let est = 0, paid = 0;
  items.forEach(i => {
    if (base && i.currency !== base) return;
    const v = i.est_max_minor != null ? i.est_max_minor : i.est_min_minor;
    if (v != null) est += i.cost_basis === 'group' ? v : v * party;
    if (i.paid_minor) paid += i.paid_minor;
  });
  const todo = items.filter(i => i.booking_status === 'todo').sort((a, b) => String(a.remind_on || '9').localeCompare(String(b.remind_on || '9')));
  const booked = items.filter(i => i.booking_status === 'booked');
  const hasAmt = !!base && (est > 0 || paid > 0);
  if (!hasAmt && !todo.length && !booked.length) return '';
  return `<section class="tp-wallet" aria-label="${esc(t('wallet'))}"><div class="in">
    <div class="hd"><h2>${ICON.wallet}${esc(t('wallet'))}</h2><span class="tp-lock">${ICON.lock}${esc(t('membersOnly'))}</span></div>
    ${hasAmt ? `<div class="amt"><div><span>${esc(t('paid'))}</span><b>${esc(money(paid, base))}</b></div><div><span>${esc(t('unpaid'))}</span><b>${esc(money(Math.max(0, est - paid), base))}</b></div></div>` : ''}
    ${todo.length ? `<div><h3 class="todo">${esc(t('todoH')(todo.length))}</h3><ul>${todo.map(i => `<li><span>${esc(i.title)}</span><span class="r">${esc(i.remind_on ? t('remind')(t('md')(parse(i.remind_on))) : t('noRemind'))}</span></li>`).join('')}</ul></div>` : ''}
    ${booked.length ? `<div><h3 class="done">${esc(t('bookedH')(booked.length))}</h3><ul>${booked.map(i => `<li><span>${esc(i.title)}</span><span class="${i.booking_code ? 'code' : 'r'}">${esc(i.booking_code || t('noCode'))}</span></li>`).join('')}</ul></div>` : ''}
    ${hasAmt ? `<p class="ft">${esc(t('walletNote'))}</p>` : ''}
  </div></section>`;
}
// 「類別：內容」→ 類別加粗。只認全形冒號、半形冒號加空白、或純中文類別加半形冒號，網址（https://）與時間（10:30）不會被拆開。
function splitNote(n) {
  const s = String(n);
  const m = /^([^\s:：]{1,8})：\s*(.+)$/.exec(s) || /^([^\s:：]{1,12}):\s+(.+)$/.exec(s) || /^([\u4e00-\u9fff]{1,8}):(.+)$/.exec(s);
  return m && !/^\d+$/.test(m[1]) ? [m[1], m[2]] : null;
}
function notesHtml(d, days, byDay, member) {
  const rows = [];
  if (member) days.forEach(day => conflictsOf(byDay(day.id)).forEach(c =>
    rows.push(`<li class="sys"><b>${esc(t('conflictLabel'))}：</b>${esc(t('conflict')(day.day_index, c.prev.title, c.cur.title))} <span class="tp-lock">${ICON.lock}${esc(t('membersOnly'))}</span></li>`)));
  (d.trip.share_notes || []).forEach(n => {
    const m = splitNote(n);
    rows.push(m ? `<li><b>${esc(m[0])}${lang === 'zh' ? '：' : ': '}</b>${esc(m[1])}</li>` : `<li>${esc(n)}</li>`);
  });
  if (!rows.length) return '';
  return `<section class="tp-notes"><div class="tape" aria-hidden="true"></div><h2>${ICON.tack}${esc(t('notes'))}</h2><ul>${rows.join('')}</ul></section>`;
}

// 照片讀不到（網址失效、圖床停了）時不留破圖：每天的照片換成圖示色塊；封面整塊拿掉，郵戳移回標題旁。
function watchPhotos(root) {
  const dayFail = img => {
    if(templateFallbackImage(img))return;
    const ph = document.createElement('div');
    ph.className = 'ph none'; ph.setAttribute('role', 'img'); ph.setAttribute('aria-label', t('noPhoto'));
    ph.innerHTML = ICON[img.dataset.kind] || ICON.place;
    img.replaceWith(ph);
  };
  const heroFail = img => {
    const hero = img.closest('.tp-hero'), head = root.querySelector('.tp-head'), stamp = hero && hero.querySelector('.tp-stamp');
    if (!hero) return;
    if (stamp && head) { head.appendChild(stamp); head.classList.add('has-stamp'); }
    hero.remove();
  };
  root.querySelectorAll('.tp-day img.ph').forEach(img => img.addEventListener('error', () => dayFail(img), { once: true }));
  const cover = root.querySelector('.tp-hero img');
  if (cover) {
    cover.addEventListener('error', () => heroFail(cover), { once: true });
    if (cover.complete && cover.naturalWidth === 0) heroFail(cover);   // 監聽之前就已經失敗
  }
}

function render(d) {
  const tr = d.trip, member = !!d.role;
  const days = (d.days || []).slice().sort((a, b) => a.day_index - b.day_index);
  const byDay = id => (d.items || []).filter(i => i.day_id === id).sort((a, b) => a.sort - b.sort);
  const enc = encodeURIComponent(tripId);
  const fullUrl = `editor.html?trip=${enc}${member ? '' : '&mode=read'}`;
  const cover = safeUrl(tr.cover_url) ? tr.cover_url : ((d.items || []).map(i => i.extra && i.extra.photo_url).find(u=>safeUrl(u)&&!isTemplateIllustration(u)) || templateCoverIllustration(tr.title) || null);
  const stamp = stampHtml(d);
  const sub = (tr.share_subtitle || '').trim() || SH.subtitle(lang, days.length, tr.party_size);
  const qr = SH && SH.qrSvg ? SH.qrSvg(SH.readUrl(tripId)) : '';

  document.title = `${tr.title} · Travel Studio`;
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  document.body.dataset.theme = tr.share_theme || 'paper';
  if (LAYOUT43) return renderSheets(d, days, byDay, cover, stamp, sub, qr, fullUrl);
  const el = $('tp'); el.removeAttribute('aria-busy');
  el.innerHTML = `<div class="tp-grid">
  <div class="tp-main">
    <header class="tp-head${!cover && stamp ? ' has-stamp' : ''}">
      <h1${tr.title.length > 9 ? ' class="long"' : ''}>${esc(tr.title)}</h1>
      <p class="tp-ribbon">${esc(sub)}</p>
      ${!cover ? stamp : ''}
    </header>
    ${cover ? `<div class="tp-hero"><div class="frame"><img src="${esc(cover)}" alt="${esc(t('coverAlt'))}" referrerpolicy="no-referrer"></div><div class="tape" aria-hidden="true"></div>${stamp}</div>` : ''}
    ${member ? `<div class="tp-strip"><span>${ICON.users}${esc(t('strip'))}</span><a href="editor.html?trip=${enc}">${esc(t('edit'))}</a></div>` : ''}
    <div class="tp-days">${member && !(d.items || []).some(i => i.visit_status && i.visit_status !== 'unknown') ? `<p class="tp-hint">${esc(t('visitHint'))}</p>` : ''}${days.map(day => dayHtml(day, byDay(day.id), member, fullUrl)).join('')}${days.some(day => [...legsOf(byDay(day.id)).values()].some(l => l.est)) ? `<p class="tp-hint tp-legnote">${esc(t('legNote'))}</p>` : ''}</div>
  </div>
  <aside class="tp-side">
    <section class="tp-card tp-ov"><div class="hd">${ICON.pin}<h2 class="tp-pill">${esc(t('overview'))}</h2></div>
      <ul>${days.map(day => `<li><span class="d">DAY ${day.day_index}</span><span class="s">${esc((day.subtitle || '').trim() || t('date')(parse(day.date)))}</span></li>`).join('')}</ul></section>
    ${member ? walletHtml(d) : ''}
    ${notesHtml(d, days, byDay, member)}
    ${qr ? `<section class="tp-card tp-qr" aria-label="${esc(t('qrAlt'))}"><div class="code" role="img" aria-label="${esc(t('qrAlt'))}">${qr}</div>
      <div class="tx"><p class="t1 wide">${esc(t('qrWide'))}</p><p class="t1 narrow">${esc(t('qrNarrow1'))}</p><p class="t2 narrow">${esc(t('qrNarrow2'))}</p><p class="cr">${esc(t('credit'))}</p></div></section>` : ''}
    <nav class="tp-acts">
      ${!member && tr.origin === 'platform' ? `<a class="pri" href="index.html?tpl=${enc}">${esc(t('useTpl'))}</a>` : ''}
      ${member ? `<a class="pri" href="editor.html?trip=${enc}">${esc(t('edit'))}</a>` : `<a href="${esc(fullUrl)}">${esc(t('full'))}</a>`}
      <button type="button" id="tpPrint">${esc(t('print'))}</button>
      <a href="trip.html?trip=${enc}&amp;layout=43" id="tpLs">${esc(t('ls'))}</a>
      ${member ? '' : `<a class="quiet" href="${esc(fullUrl)}#report">${esc(t('report'))}</a>`}
    </nav>
    <p class="tp-legal"><a href="${t('privacyUrl')}">${esc(t('privacy'))}</a> · <a href="${t('termsUrl')}">${esc(t('terms'))}</a></p>
  </aside></div>`;
  $('tpPrint').addEventListener('click', () => window.print());
  watchPhotos(el);
}

/* ---------- 橫式 4:3 手帳頁 ----------
   第 1 頁：標題、副標、封面、總覽、重要小紙條、QR；之後每頁 4 天（2×2），每天最多 7 項，其餘「還有 N 項」。
   只放可公開的內容：不放小錢包、時間衝突、去了沒（成員截圖轉傳也不會外流）。 */
function sheetDay(day, list, fullUrl, member) {
  if (!day) return '<section class="ls-day empty-slot" aria-hidden="true"></section>';
  const n = day.day_index, hasSub = !!(day.subtitle || '').trim();
  const withPhoto = list.find(i => safeUrl(i.extra && i.extra.photo_url) && !isTemplateIllustration(i.extra.photo_url)) || list.find(i=>safeUrl(i.extra?.photo_url)) || list.find(i=>templateIllustration(i));
  const imageUrl=withPhoto&&(safeUrl(withPhoto.extra?.photo_url)?withPhoto.extra.photo_url:templateIllustration(withPhoto));
  const shown = withPeriods(list).filter(x => x.idx < 7);
  const lis = shown.map(({ item, head }) => (head != null ? periodLi(head) : '') +
    `<li${item.kind === 'note' ? ' class="note"' : ''}><span class="mk"></span><span class="tx">${item.start_time ? `<span class="tm">${esc(hhmm(item.start_time))}</span>` : ''}${esc(item.title)}${reviewSummary({...item,reviews:(item.reviews||[]).filter(r=>r.visibility==='public')},member)}</span></li>`).join('');
  const more = list.length > 7 ? `<li class="more"><a href="${esc(fullUrl)}#day=${n}">${esc(t('lsMore')(list.length - 7))}</a></li>` : '';
  return `<section class="ls-day"><div class="hd"><span class="tag">DAY ${n}</span><h2>${dayTitle(day)}</h2>${hasSub ? `<span class="dt">${esc(t('date')(parse(day.date)))}</span>` : ''}</div>
    <div class="body">${withPhoto ? `<img class="ph" src="${esc(templateImageSrc(imageUrl))}" data-template-fallback="${esc(templateIllustration(withPhoto))}" alt="${esc(t('dayAlt')(n))}" referrerpolicy="no-referrer">` : ''}${templatePhotoCredit(withPhoto?.extra?.photo_url)}<ul>${list.length ? lis + more : `<li class="note"><span class="tx">${esc(t('emptyDay'))}</span></li>`}</ul></div></section>`;
}
function renderSheets(d, days, byDay, cover, stamp, sub, qr, fullUrl) {
  const tr = d.trip, enc = encodeURIComponent(tripId);
  const chunks = []; for (let i = 0; i < days.length; i += 4) chunks.push(days.slice(i, i + 4));
  const total = 1 + chunks.length;
  const foot = k => `<div class="ls-foot"><span>${esc(t('credit'))}</span><span>${k} / ${total}</span></div>`;
  const ov = days.slice(0, 10).map(day => `<li><span class="d">DAY ${day.day_index}</span><span class="s">${esc((day.subtitle || '').trim() || t('date')(parse(day.date)))}</span></li>`).join('')
    + (days.length > 10 ? `<li><span class="s">${esc(t('lsMoreDays')(days.length - 10))}</span></li>` : '');
  const notes = (tr.share_notes || []);
  const noteLis = notes.slice(0, 5).map(n => { const m = splitNote(n); return m ? `<li><b>${esc(m[0])}${lang === 'zh' ? '：' : ': '}</b>${esc(m[1])}</li>` : `<li>${esc(n)}</li>`; }).join('')
    + (notes.length > 5 ? `<li>${esc(t('lsMoreNotes')(notes.length - 5))}</li>` : '');
  const first = `<section class="ls-sheet ls-first" aria-label="1 / ${total}"><div class="ls-cover">
    <div class="ls-left"><h1${tr.title.length > 9 ? ' class="long"' : ''}>${esc(tr.title)}</h1><p class="ls-ribbon">${esc(sub)}</p>
      <div class="ls-photo">${cover ? `<img src="${esc(cover)}" alt="${esc(t('coverAlt'))}" referrerpolicy="no-referrer">` : ICON.place}</div>${stamp}</div>
    <div class="ls-right"><div class="ls-box"><h2>${esc(t('overview'))}</h2><ul>${ov}</ul></div>
      ${noteLis ? `<div class="ls-box ls-notes"><h2>${esc(t('notes'))}</h2><ul>${noteLis}</ul></div>` : ''}
      ${qr ? `<div class="ls-qr"><div class="code" role="img" aria-label="${esc(t('qrAlt'))}">${qr}</div><p><b>${esc(t('qrWide'))}</b>Travel Studio</p></div>` : ''}</div>
  </div>${foot(1)}</section>`;
  const rest = chunks.map((c, k) => `<section class="ls-sheet" aria-label="${k + 2} / ${total}"><div class="ls-head"><h1>${esc(tr.title)}</h1><span>${esc(t('lsDays')(c[0].day_index, c[c.length - 1].day_index))}</span></div>
    <div class="ls-days">${[0, 1, 2, 3].map(j => sheetDay(c[j], c[j] ? byDay(c[j].id) : [], fullUrl, !!d.role)).join('')}</div>${foot(k + 2)}</section>`).join('');
  const el = $('tp'); el.removeAttribute('aria-busy'); el.classList.add('ls');
  el.innerHTML = `<div class="ls-bar"><span>${esc(t('lsBar')(total))}</span><span class="acts"><a href="trip.html?trip=${enc}" id="lsBack">${esc(t('portrait'))}</a><button type="button" id="lsPrint" class="pri">${esc(t('print'))}</button></span><p class="ls-hint">${esc(t('lsHint'))}</p></div>${first}${rest}`;
  $('lsPrint').addEventListener('click', () => window.print());
  // 照片讀不到：每天的照片拿掉，封面換成圖示
  el.querySelectorAll('.ls-day img.ph').forEach(img => img.addEventListener('error', () => {if(!templateFallbackImage(img))img.remove();}, { once: true }));
  const cv = el.querySelector('.ls-photo img');
  if (cv) { const f = () => { cv.insertAdjacentHTML('afterend', ICON.place); cv.remove(); }; cv.addEventListener('error', f, { once: true }); if (cv.complete && cv.naturalWidth === 0) f(); }
}

async function init() {
  document.documentElement.lang = lang === 'zh' ? 'zh-Hant' : 'en';
  $('tpMsg').textContent = t('loading');
  if (!UUID.test(tripId)) return fail(t('forbidden'));
  try {
    const { data: s } = await sb.auth.getSession();
    const { data, error } = await sb.rpc('get_trip', { p_trip: tripId });
    if (error) return fail(/forbidden/.test(error.message || '') ? t('forbidden') : t('failed'));
    await window.TS_PHOTOS.prepare(sb,data,s?.session?.user.id);
    const display = v => window.TS_PHOTOS.display(v,s?.session?.user.id);
    data.trip.cover_url = display(data.trip.cover_url);
    for (const i of data.items || []) if (i.extra) i.extra.photo_url = display(i.extra.photo_url);
    render(data);
    if (s && s.session && !data.role) sb.rpc('log_event', { p_name: 'share_opened', p_trip: tripId, p_props: { page: 'trip' } }).then(() => {}, () => {});
  } catch (e) { fail(t('failed')); }
}
init();
})();
