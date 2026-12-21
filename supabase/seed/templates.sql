-- =====================================================================
-- Travel Studio · 起步模板內容（10 份；v13 起兩份香港合併為一份；v25 加入土耳其、埃及；v26 日本拆成兩份並加入曼谷、台南；v27 加入關西）
--
-- 用法：
--   1. 先用「平台帳號」在網站登入一次並同意條款，讓資料庫裡有這個帳號；
--      再到「隱私與資料設定」關閉去識別化統計（v20 起統計預設加入，同意畫面沒有勾選框）。
--   2. 把下面 v_email 換成那個帳號的 Email，整份貼到 Supabase SQL Editor 執行。
--   3. 重複執行不會產生重複的模板。已經建立過的模板，行程內容不會被改，只會：
--        · 更新封面與照片的網址（這份檔案裡換了圖，再執行一次就會換上）
--        · 補上還沒有的重要小紙條（已經在編輯器寫過小紙條的不會被蓋掉）
--
-- 之後要改內容：用平台帳號在編輯器裡直接改那份行程即可。
-- 要下架：update public.trip_templates set enabled = false where trip_id = '<行程ID>';
--
-- 內容原則：不放金額、訂位代碼與個人條件；日期只是佔位（使用者套用時會選自己的出發日）；
-- 需要先訂的項目標成「待訂」，套用後會自動出現在使用者的「出發前重要手寫小紙條」。
-- 整趟都適用的注意事項寫在 notes（分享頁的「重要小紙條」，套用時會帶到使用者的行程）；
-- 只跟某一天有關的注意事項留在那一天的「筆記」卡片。
-- 照片用線上圖片：cover（封面）與卡片的 photo 直接寫完整的 https 網址。原有 Unsplash 圖片與 Wikimedia Commons 開放授權照片
-- （各圖授權見 TEMPLATE_PHOTOS.md 及網站 photo-credits.html）。
-- 要換圖：把網址換掉後再執行一次這份檔案。網址裡的 w= 是寬度（封面 1600、每天的照片 960）。
-- 目的地不在內建城市清單（places）時，不寫 place_slug，改寫 "dest": "目的地文字"（例如土耳其、埃及）；
-- 這種模板沒有時區，分享頁標題旁也不會有城市郵戳。
-- 也可以把圖放在自己的網站：photo 寫相對路徑（例如 assets/templates/xxx.jpg），並在下面填 v_site。
-- =====================================================================
do $seed$
declare
  v_email text := 'templates@example.com';   -- ← 換成平台帳號的 Email
  v_site  text := null;   -- 選填：只有照片寫「相對路徑」時才需要，填網站的正式網址（不要結尾斜線）。目前的照片都是完整網址，不用填
  v_owner uuid;
  v_base  jsonb;
begin
  select id into v_owner from auth.users where email = v_email;
  if v_owner is null then raise exception '找不到平台帳號 %，請先用這個 Email 登入網站一次', v_email; end if;
  v_base := jsonb_build_object('asset_base', v_site);

  -- 1. 釜山·大邱·慶州
  perform public.seed_template(v_owner, v_base || $j$
  { "title": "釜山·大邱·慶州", "place_slug": "pus", "start": "2027-01-11", "sort": 1,
    "blurb_zh": "冬日慢遊、拍照、美食；第 3 天順路去大邱和慶州。",
    "blurb_en": "A slow winter trip for photos and food, with a day in Daegu and Gyeongju.",
    "cover": "https://images.unsplash.com/photo-1700277841528-3bb0633675f1?auto=format&fit=crop&w=1600&q=80",
    "notes": [
      "入境：出發前確認護照效期與韓國入境規定",
      "預約：海岸列車／天空膠囊列車先上官網看訂位方式",
      "天氣：冬天海邊風大，帶防風外套與保暖配件",
      "有空可加：Arte Museum、Flipbook Studio、韓服體驗、荒嶺山夜景" ],
    "days": [
      { "subtitle": "釜山｜海雲台", "items": [
        { "kind": "activity", "title": "海岸列車／天空膠囊列車", "booking": "todo", "photo": "https://images.unsplash.com/photo-1747064585919-c667628abd6e?auto=format&fit=crop&w=960&q=80" },
        { "kind": "place",    "title": "Busan X the Sky" },
        { "kind": "activity", "title": "Club D Oasis 汗蒸幕" },
        { "kind": "food",     "title": "海景咖啡：BRONI 或 Dongbaek Dessert Cafe" },
        { "kind": "food",     "title": "大海鮑魚粥／自然島鹽麵包" } ] },
      { "subtitle": "釜山｜機張·廣安里", "items": [
        { "kind": "activity", "title": "Skyline Luge 斜坡滑車" },
        { "kind": "activity", "title": "滑索體驗" },
        { "kind": "food",     "title": "Working Holiday／All Sunday Bagel" },
        { "kind": "place",    "title": "廣安里沙灘＆廣安大橋夜景", "photo": "https://images.unsplash.com/photo-1777018712016-359e68978534?auto=format&fit=crop&w=960&q=80" },
        { "kind": "food",     "title": "晚餐：Seokhwayeon 或 83獬豸烤肉" } ] },
      { "subtitle": "大邱＋慶州｜順路一日遊", "items": [
        { "kind": "note",     "title": "先查釜山來回大邱、慶州的車次與末班車" },
        { "kind": "place",    "title": "西門市場（大邱）" },
        { "kind": "place",    "title": "近代文化胡同（大邱）" },
        { "kind": "place",    "title": "金光石路（大邱）" },
        { "kind": "place",    "title": "大陵苑（慶州）" },
        { "kind": "place",    "title": "皇理團路（慶州）" },
        { "kind": "place",    "title": "瞻星臺（慶州）", "photo": "https://images.unsplash.com/photo-1674567874707-acc78a4b3434?auto=format&fit=crop&w=960&q=80" },
        { "kind": "place",    "title": "東宮與月池（晚上）", "photo": "https://images.unsplash.com/photo-1669764372822-3cb8476d4f47?auto=format&fit=crop&w=960&q=80" } ] },
      { "subtitle": "釜山｜松島·白淺灘·甘川", "items": [
        { "kind": "activity", "title": "松島海上纜車" },
        { "kind": "place",    "title": "白淺灘文化村" },
        { "kind": "place",    "title": "甘川文化村", "photo": "https://images.unsplash.com/photo-1672671187899-a10f547341f1?auto=format&fit=crop&w=960&q=80" },
        { "kind": "place",    "title": "BIFF 廣場／南浦商圈" },
        { "kind": "food",     "title": "小吃：Burger Yo／元祖糖餅" } ] },
      { "subtitle": "釜山｜購物·回程", "items": [
        { "kind": "place",     "title": "新世界百貨 Centum City", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Centum_City%2C_Busan.jpg?width=960" },
        { "kind": "place",     "title": "Millac The Market／ZM-Millennial" },
        { "kind": "food",      "title": "Solsot 釜飯" },
        { "kind": "food",      "title": "Busan Bada Sand／Momos Coffee" },
        { "kind": "transport", "title": "依航班時間前往機場" } ] }
    ] }
  $j$::jsonb);

  -- 2. 香港市區＋迪士尼（v13：原「香港市區 4天3夜」與「香港迪士尼＋市區 3天2夜」合併）
  perform public.seed_template(v_owner, v_base || $j$
  { "title": "香港市區＋迪士尼", "place_slug": "hkg", "start": "2027-03-05", "sort": 2,
    "blurb_zh": "尖沙咀、旺角、太平山、中環，再留一天玩迪士尼、住官方飯店。",
    "blurb_en": "Tsim Sha Tsui, Mong Kok, the Peak and Central, plus a day at Disneyland with a night at an official hotel.",
    "cover": "https://images.unsplash.com/photo-1734205815301-906d483b0f5e?auto=format&fit=crop&w=1600&q=80",
    "notes": [
      "入境：出發前確認護照效期與香港入境規定",
      "交通：市區移動以港鐵為主，可準備八達通",
      "燈光秀：幻彩詠香江提早 15 分鐘到海濱長廊，當天先看官方公告",
      "排隊：山頂纜車與熱門茶餐廳常要排隊，時間抓寬一點",
      "門票：確認迪士尼入園是否需要先預約日期；旺季留意房價與人潮",
      "套票：官方飯店和樂園門票不一定綁在一起賣，訂之前看清楚套票內容" ],
    "days": [
      { "subtitle": "抵達·尖沙咀", "items": [
        { "kind": "transport", "title": "抵達香港，先到尖沙咀住宿放行李" },
        { "kind": "place",     "title": "星光大道" },
        { "kind": "place",     "title": "維多利亞港·尖沙咀海濱長廊", "photo": "https://images.unsplash.com/photo-1577871598838-a543ee47cd79?auto=format&fit=crop&w=960&q=80" },
        { "kind": "activity",  "title": "幻彩詠香江燈光秀（提早 15 分鐘到海濱長廊）", "start": "20:00", "fixed": true },
        { "kind": "food",      "title": "譚仔雲南米線" },
        { "kind": "food",      "title": "松記糖水（油麻地）" } ] },
      { "subtitle": "旺角·太子", "items": [
        { "kind": "place", "title": "旺角逛街", "photo": "https://images.unsplash.com/photo-1616394158624-a2ba9cfe2994?auto=format&fit=crop&w=960&q=80" },
        { "kind": "food",  "title": "金華冰廳（太子）" },
        { "kind": "food",  "title": "譚仔三哥米線" },
        { "kind": "food",  "title": "Owl's Choux 泡芙（尖沙咀 K11 附近）" },
        { "kind": "note",  "title": "晚上自由安排" } ] },
      { "subtitle": "太平山·中環·銅鑼灣", "items": [
        { "kind": "activity", "title": "山頂纜車 → 山頂凌霄閣摩天台 428", "photo": "https://images.unsplash.com/photo-1678110721308-a08ed05a7938?auto=format&fit=crop&w=960&q=80" },
        { "kind": "place",    "title": "香港杜莎夫人蠟像館" },
        { "kind": "food",     "title": "Bakehouse 蛋塔（中環）" },
        { "kind": "food",     "title": "蘭芳園（中環）" },
        { "kind": "place",    "title": "大館（中環）", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Tai_Kwun_from_Hongkong_-_Aug_2023.jpg?width=960" },
        { "kind": "place",    "title": "時代廣場（銅鑼灣）" },
        { "kind": "food",     "title": "Shake Shack（時代廣場）" } ] },
      { "subtitle": "迪士尼", "items": [
        { "kind": "note",     "title": "從市區搭港鐵到欣澳轉迪士尼線，行李可先寄放或直接帶到官方飯店" },
        { "kind": "activity", "title": "香港迪士尼樂園一日遊", "booking": "todo" },
        { "kind": "lodging",  "title": "入住迪士尼官方飯店", "booking": "todo" } ] },
      { "subtitle": "回程", "items": [
        { "kind": "food",      "title": "飯店早餐" },
        { "kind": "transport", "title": "前往機場" } ] }
    ] }
  $j$::jsonb);

  -- 3. 首爾＋滑雪
  perform public.seed_template(v_owner, v_base || $j$
  { "title": "首爾＋滑雪", "place_slug": "sel", "start": "2027-01-18", "sort": 3,
    "blurb_zh": "冬天出發；第 3 天整天滑雪，含雪具租借。",
    "blurb_en": "A winter trip with a full ski day, gear rental included.",
    "cover": "https://images.unsplash.com/photo-1734828813095-29918ed39c8d?auto=format&fit=crop&w=1600&q=80",
    "notes": [
      "入境：出發前確認護照效期與韓國入境規定",
      "交通：市區交通可用 T-money 交通卡",
      "天氣：冬天室外很冷，帶保暖衣物、手套與暖暖包" ],
    "days": [
      { "subtitle": "抵達·明洞", "items": [
        { "kind": "transport", "title": "抵達首爾" },
        { "kind": "place",     "title": "明洞", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Myeongdong_street.jpg?width=960" },
        { "kind": "place",     "title": "惠化" } ] },
      { "subtitle": "古宮·韓屋", "items": [
        { "kind": "note",     "title": "景福宮留意休館日；韓服先確認租借時間、押金與歸還地點" },
        { "kind": "place",    "title": "景福宮" },
        { "kind": "activity", "title": "韓服體驗" },
        { "kind": "place",    "title": "北村韓屋村", "photo": "https://images.unsplash.com/photo-1770236597463-5d2c7081f09b?auto=format&fit=crop&w=960&q=80" },
        { "kind": "place",    "title": "仁寺洞" },
        { "kind": "place",    "title": "三清洞" } ] },
      { "subtitle": "滑雪一日", "items": [
        { "kind": "activity", "title": "滑雪場一日遊（含雪具租借）", "booking": "todo", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Ski_slopes_of_YongPyong_Resort%2C_2013-03-10.jpg?width=960" },
        { "kind": "note",     "title": "訂之前確認費用是否包含雪板、雪鞋、雪衣褲、安全帽、纜車與教練" },
        { "kind": "note",     "title": "確認接駁巴士的集合點與出發時間，以及旅遊保險有沒有涵蓋滑雪" } ] },
      { "subtitle": "東大門", "items": [
        { "kind": "place", "title": "東大門設計廣場 DDP", "photo": "https://images.unsplash.com/photo-1597259309583-aaa2584e2085?auto=format&fit=crop&w=960&q=80" },
        { "kind": "place", "title": "東大門購物" } ] },
      { "subtitle": "南山·回程", "items": [
        { "kind": "place",     "title": "南山首爾塔", "photo": "https://images.unsplash.com/photo-1570191913384-7b4ff11716e7?auto=format&fit=crop&w=960&q=80" },
        { "kind": "place",     "title": "買伴手禮" },
        { "kind": "transport", "title": "前往仁川機場" } ] }
    ] }
  $j$::jsonb);

  -- 4. 富士山·河口湖·山中湖（v26：原「富士山·東京·橫濱·鎌倉」的第 1–3 天；目的地不在內建城市清單，用 dest 寫）
  perform public.seed_template(v_owner, v_base || $j$
  { "title": "富士山·河口湖·山中湖", "dest": "富士山", "start": "2027-02-01", "sort": 4,
    "blurb_zh": "冬季；從東京出發的富士山 3 天：富士急、河口湖單車、小賽車與山中湖水陸巴士。",
    "blurb_en": "Winter: three days around Mt. Fuji from Tokyo, with Fuji-Q, a Kawaguchiko bike loop, eco karts and the Yamanakako amphibious bus.",
    "cover": "https://images.unsplash.com/photo-1618278942403-e973260cc425?auto=format&fit=crop&w=1600&q=80",
    "notes": [
      "入境：出發前確認護照效期與日本入境規定",
      "起點：行程從東京新宿出發，機場到新宿的時間要另外算",
      "駕照：富士山小賽車要台灣汽車駕照正本、日文譯本和護照",
      "冬季：積雪、結冰或強風時戶外活動可能取消，三天都保留調整空間",
      "預約：火影主題房、小賽車先訂；KABA 約 30 天前開放",
      "現場：河口湖腳踏車不接受預約，當天帶護照現場租",
      "住宿：富士急 1 晚、河口湖 1 晚；第 3 天從山中湖直接回東京" ],
    "days": [
      { "subtitle": "富士山｜富士急", "items": [
        {"kind": "transport", "title": "新宿搭高速巴士到富士急樂園（約 2 小時，冬季與假日可能塞車）"},
        {"kind": "activity", "title": "富士急樂園·NARUTO×BORUTO 富士木葉隱村", "booking": "todo", "photo": "https://images.unsplash.com/photo-1682394549510-538a3a2b5c32?auto=format&fit=crop&w=960&q=80"},
        {"kind": "note", "title": "冬季部分設施可能因低溫或風雪暫停；只想逛木葉隱村、拍照，不一定要買一日通行券"},
        {"kind": "lodging", "title": "Highland Resort Hotel & Spa 火影主題房（只接受網路預約）", "booking": "todo"} ] },
      { "subtitle": "富士山｜河口湖", "items": [
        {"kind": "activity", "title": "河口湖租電動輔助腳踏車環湖", "photo": "https://images.unsplash.com/photo-1713346641342-dfb698c555a9?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "大石公園", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Mount_Fuji_from_Oishi_Park.jpg?width=960" },
        {"kind": "note", "title": "租車不接受預約，帶護照現場租；冬天約 17:00 前還車，結冰或下雪不要騎"},
        {"kind": "lodging", "title": "河口湖站附近飯店", "booking": "todo"} ] },
      { "subtitle": "富士山｜小賽車·山中湖", "items": [
        {"kind": "activity", "title": "Mt. Fuji Ecokart 富士山電動小賽車（建議上午場）", "booking": "todo"},
        {"kind": "activity", "title": "山中湖 KABA 水陸兩用巴士", "booking": "todo", "photo": "https://images.unsplash.com/photo-1760891046556-988bce37cd90?auto=format&fit=crop&w=960&q=80"},
        {"kind": "note", "title": "KABA 在山中湖不是河口湖，移動抓 1 小時以上；強風或下雪可能停駛"},
        {"kind": "transport", "title": "從山中湖直接搭巴士或電車回東京或前往機場，不必繞回河口湖"} ] }
    ] }
  $j$::jsonb);

  -- 5. 東京·橫濱·鎌倉（v26：原「富士山·東京·橫濱·鎌倉」的第 4–9 天，第 1 天補上抵達與住宿）
  perform public.seed_template(v_owner, v_base || $j$
  { "title": "東京·橫濱·鎌倉", "place_slug": "tyo", "start": "2027-02-08", "sort": 5,
    "blurb_zh": "冬季；住東京不換飯店：日本橋神社、澀谷、寶可夢樂園，橫濱和鎌倉江之島當日往返。",
    "blurb_en": "Winter: one Tokyo base for Nihonbashi shrines, Shibuya and PokéPark, with day trips to Yokohama and Kamakura–Enoshima.",
    "cover": "https://images.unsplash.com/photo-1513407030348-c983a97b98d8?auto=format&fit=crop&w=1600&q=80",
    "notes": [
      "入境：出發前確認護照效期與日本入境規定",
      "駕照：鎌倉電動車要台灣汽車駕照正本、日文譯本和護照",
      "預約：SUSHI BUS、SHIBUYA SKY、PokéPark、Emobi 先訂",
      "現場：橫濱空中纜車不接受預約，當天現場購票",
      "住宿：東京連住 5 晚；橫濱、鎌倉從東京當日往返，不用換飯店",
      "保暖：鎌倉海風強、SHIBUYA SKY 屋頂風大，帶防風外套與手套" ],
    "days": [
      { "subtitle": "東京｜日本橋", "items": [
        {"kind": "transport", "title": "抵達東京，先到飯店放行李"},
        {"kind": "lodging", "title": "東京飯店（上野、東京車站或品川周邊，連住 5 晚）", "booking": "todo"},
        {"kind": "place", "title": "小網神社（財運御守）", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Koami_Shrine%2C_Nihonbashi-Koamich%C5%8D%2C_Tokyo_-_Feb_10%2C_2026.jpg?width=960" },
        {"kind": "place", "title": "兜神社（投資祈願）"},
        {"kind": "note", "title": "兜神社沒有常駐人員，以參拜為主；御守在小網神社買。1、2 月週末人多，平日上午去"},
        {"kind": "activity", "title": "壽司巴士 SUSHI BUS", "booking": "todo"},
        {"kind": "note", "title": "SUSHI BUS 在東京車站旁的鍛冶橋停車場集合，不是一般公車月台"},
        {"kind": "note", "title": "班機下午才到的話，神社與壽司巴士改排到其他天"} ] },
      { "subtitle": "東京｜澀谷", "items": [
        {"kind": "activity", "title": "SHIBUYA SKY 透明手扶梯拍照（14:30 左右入場）", "booking": "todo"},
        {"kind": "place", "title": "澀谷散策", "photo": "https://images.unsplash.com/photo-1542051841857-5f90071e7989?auto=format&fit=crop&w=960&q=80"} ] },
      { "subtitle": "東京｜寶可夢樂園", "items": [
        {"kind": "activity", "title": "寶可夢樂園 PokéPark KANTO 一日遊", "booking": "todo"} ] },
      { "subtitle": "橫濱｜港口一日", "items": [
        {"kind": "transport", "title": "搭 JR 到櫻木町"},
        {"kind": "activity", "title": "YOKOHAMA AIR CABIN 空中纜車（單程到運河公園）"},
        {"kind": "place", "title": "紅磚倉庫"},
        {"kind": "place", "title": "山下公園"},
        {"kind": "food", "title": "橫濱中華街"},
        {"kind": "place", "title": "港口夜景與摩天輪", "photo": "https://images.unsplash.com/photo-1703023583480-118746a1376f?auto=format&fit=crop&w=960&q=80"} ] },
      { "subtitle": "鎌倉·江之島", "items": [
        {"kind": "transport", "title": "搭電車到鎌倉"},
        {"kind": "activity", "title": "Emobi 雙人電動三輪車（建議租 6 小時）", "booking": "todo"},
        {"kind": "place", "title": "鎌倉大佛"},
        {"kind": "place", "title": "長谷寺"},
        {"kind": "place", "title": "鎌倉高校前平交道"},
        {"kind": "place", "title": "江之島", "photo": "https://images.unsplash.com/photo-1605371600861-715f380fdb71?auto=format&fit=crop&w=960&q=80"},
        {"kind": "note", "title": "鎌倉高校前拍照不要站在車道或鐵軌上；假日塞車，平日去比較順"} ] },
      { "subtitle": "回程", "items": [
        {"kind": "place", "title": "東京買伴手禮", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Exterior_-_Tokyo_Station_Marunouchi_Building_-_DSC09896.JPG?width=960" },
        {"kind": "transport", "title": "前往機場"} ] }
    ] }
  $j$::jsonb);

  -- 6. 大阪·京都·淡路島·吉卜力（v27 新增；依原本的關西自由行整理，不放實際旅行日期、航班與票價；v28 依決定放回大阪旅館名稱、卡丁車業者與時段、新幹線車次與時刻）
  perform public.seed_template(v_owner, v_base || $j$
  { "title": "大阪·京都·淡路島·吉卜力", "place_slug": "osa", "start": "2027-06-10", "sort": 6,
    "blurb_zh": "自由行：淡路島火影主題房與忍里、名古屋吉卜力公園一日往返、勝尾寺達摩、京都和服，最後一天大阪卡丁車。",
    "blurb_en": "A Kansai free-and-easy trip: Awaji Island’s ninja village, a day trip to Ghibli Park, Katsuo-ji’s daruma, kimono in Kyoto and go-karts in Osaka.",
    "cover": "https://images.unsplash.com/photo-1782937256344-9a7fe53ef71d?auto=format&fit=crop&w=1600&q=80",
    "notes": [
      "入境：出發前確認護照效期與日本入境規定",
      "預約：火影主題房、忍里、吉卜力大倉庫、和服、卡丁車都要先訂",
      "駕照：公道卡丁車要台灣駕照正本、日文譯本和護照，先確認資格與保險",
      "吉卜力：確認票券適用區域、各區營業時間與入場時段",
      "名古屋當日往返：大阪到園區要轉車，入場時段前留緩衝",
      "天氣：雨天步道濕滑，箕面瀑布依天氣決定；卡丁車先看雨天取消規定",
      "和服：確認最晚歸還時間、髮型服務、押金與行李寄放",
      "回程：搭深夜航班時抵台是隔日，核對住宿夜數",
      "想吃的：大阪燒、和牛、壽喜燒、拉麵、章魚燒，分散排進每天" ],
    "days": [
      { "subtitle": "抵達關西 → 神戶 → 淡路島", "items": [
        {"kind": "transport", "title": "抵達關西機場，前往神戶"},
        {"kind": "transport", "title": "從神戶搭高速巴士或渡輪到淡路島岩屋"},
        {"kind": "place", "title": "明石海峽大橋（岩屋港邊看橋）", "photo": "https://images.unsplash.com/photo-1792047583967-31d97925ea83?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "岩屋神社"},
        {"kind": "food", "title": "Awaji Burger 淡路島漢堡"},
        {"kind": "lodging", "title": "GRAND CHARIOT 北斗七星135° 火影忍者主題房", "booking": "todo"},
        {"kind": "note", "title": "備選：租腳踏車、溫泉"} ] },
      { "subtitle": "火影忍者忍里 → 大阪", "items": [
        {"kind": "activity", "title": "NARUTO＆BORUTO 忍里：主題設施與拍照", "booking": "todo"},
        {"kind": "food", "title": "一樂拉麵（園區內）"},
        {"kind": "transport", "title": "下午或傍晚搭高速巴士回大阪"},
        {"kind": "lodging", "title": "Popway Residence Tennoji（大阪天王寺，連住 4 晚）", "booking": "todo"},
        {"kind": "food", "title": "晚餐：天王寺周邊，大阪燒或章魚燒"} ] },
      { "subtitle": "名古屋｜吉卜力公園", "items": [
        {"kind": "transport", "title": "新大阪 → 名古屋：新幹線 NOZOMI 74（原規劃 07:30 左右，出發前核對車次）", "booking": "todo"},
        {"kind": "transport", "title": "名古屋轉地鐵與磁浮線 Linimo 到愛·地球博紀念公園"},
        {"kind": "activity", "title": "吉卜力公園·大倉庫（指定入場時段）", "booking": "todo"},
        {"kind": "note", "title": "大阪到園區轉車耗時，入場時段前留緩衝"},
        {"kind": "place", "title": "園區其他區域或名古屋車站周邊（依票券與時間）"},
        {"kind": "transport", "title": "名古屋 → 新大阪：新幹線 NOZOMI 109（原規劃 20:49 左右，出發前核對車次）"} ] },
      { "subtitle": "勝尾寺·箕面瀑布", "items": [
        {"kind": "transport", "title": "從大阪搭電車再轉巴士到勝尾寺"},
        {"kind": "place", "title": "勝尾寺：買達摩、蓋紀念章、拍照", "photo": "https://images.unsplash.com/photo-1777498268828-38910fc8729d?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "箕面瀑布（依天氣決定）"},
        {"kind": "note", "title": "雨天步道濕滑，瀑布可以不去"},
        {"kind": "food", "title": "晚餐：回大阪吃壽喜燒或和牛"} ] },
      { "subtitle": "京都｜和服·清水寺·祇園", "items": [
        {"kind": "transport", "title": "早上從大阪搭電車到京都"},
        {"kind": "activity", "title": "和服租借", "booking": "todo"},
        {"kind": "place", "title": "清水寺", "photo": "https://images.unsplash.com/photo-1651679486141-4c8b1cce94b7?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "二年坂·三年坂"},
        {"kind": "place", "title": "祇園：拍照、逛特色店家"},
        {"kind": "note", "title": "在最晚歸還時間前回到和服店，再回大阪"} ] },
      { "subtitle": "大阪｜卡丁車·回程", "items": [
        {"kind": "activity", "title": "Akiba Kart Osaka 公道卡丁車（原規劃 12:00–13:30）", "booking": "todo"},
        {"kind": "note", "title": "帶台灣駕照正本、日文譯本與護照；先確認保險與雨天取消規定"},
        {"kind": "place", "title": "大阪購物、採買伴手禮", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Dotonbori_Street_at_Night.jpg?width=960" },
        {"kind": "food", "title": "拉麵或章魚燒"},
        {"kind": "transport", "title": "晚上前往關西機場"} ] }
    ] }
  $j$::jsonb);

  -- 7. 曼谷＋夜市（v26 新增）
  perform public.seed_template(v_owner, v_base || $j$
  { "title": "曼谷＋夜市", "place_slug": "bkk", "start": "2027-03-12", "sort": 7,
    "blurb_zh": "度假放鬆、夜市美食；寺廟集中排一天，其餘留給河畔夜景、按摩、咖啡廳和逛街。",
    "blurb_en": "A laid-back Bangkok break: one temple day, then riverside views, massages, cafés, malls and night markets.",
    "cover": "https://images.unsplash.com/photo-1613672803979-a6edfc5a179b?auto=format&fit=crop&w=1600&q=80",
    "notes": [
      "入境：出發前確認護照效期與泰國入境規定",
      "服裝：大皇宮與寺廟要穿有袖上衣與過膝褲裙，出發前看官方規定",
      "交通：市區以 BTS、MRT 和叫車 App 為主，昭披耶河可搭交通船",
      "天氣：全年炎熱，中午排室內行程，隨身帶水與防曬",
      "夜市：多半傍晚才開，有些只在特定日子營業，出發前確認地點與營業日",
      "按摩：熱門店家先預約；小費與小吃攤付現，準備小額泰銖" ],
    "days": [
      { "subtitle": "抵達·河畔夜景", "items": [
        {"kind": "transport", "title": "抵達曼谷，前往飯店"},
        {"kind": "lodging", "title": "入住飯店（連住 4 晚，選 BTS 沿線或河畔）", "booking": "todo"},
        {"kind": "place", "title": "昭披耶河畔夜景（ICONSIAM 一帶）", "photo": "https://images.unsplash.com/photo-1694676319276-3731a7320ecd?auto=format&fit=crop&w=960&q=80"},
        {"kind": "food", "title": "ICONSIAM 室內水上市場 SookSiam 吃小吃"},
        {"kind": "activity", "title": "昭披耶河晚餐遊船（選項）"} ] },
      { "subtitle": "大皇宮·鄭王廟", "items": [
        {"kind": "note", "title": "早點出發避開中午高溫；穿有袖上衣與過膝褲裙"},
        {"kind": "place", "title": "大皇宮與玉佛寺", "photo": "https://images.unsplash.com/photo-1690299490301-2eb3865bee58?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "臥佛寺 Wat Pho"},
        {"kind": "transport", "title": "搭渡輪過河到鄭王廟"},
        {"kind": "place", "title": "鄭王廟 Wat Arun", "photo": "https://images.unsplash.com/photo-1762950297550-1d8d7cce12ae?auto=format&fit=crop&w=960&q=80"},
        {"kind": "food", "title": "河畔餐廳看鄭王廟夕陽"} ] },
      { "subtitle": "逛街·泰式按摩", "items": [
        {"kind": "place", "title": "暹羅商圈：Siam Paragon、Siam Center、centralwOrld", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Siam_Paragon_New.jpg?width=960" },
        {"kind": "food", "title": "百貨美食街午餐"},
        {"kind": "activity", "title": "泰式按摩或 SPA", "booking": "todo"},
        {"kind": "food", "title": "晚餐：冬蔭功、泰式炒河粉、芒果糯米"} ] },
      { "subtitle": "咖啡廳·夜市", "items": [
        {"kind": "food", "title": "早午餐與咖啡廳（阿黎 Ari 或通羅 Thonglor 一帶）"},
        {"kind": "note", "title": "下午回飯店休息或泳池，傍晚再出門"},
        {"kind": "place", "title": "夜市：喬德夜市 Jodd Fairs（出發前確認地點與營業日）", "photo": "https://images.unsplash.com/photo-1623076019191-4d57d9f3c902?auto=format&fit=crop&w=960&q=80"},
        {"kind": "food", "title": "夜市小吃：烤肉串、海鮮、泰式奶茶"} ] },
      { "subtitle": "返程", "items": [
        {"kind": "place", "title": "超市或百貨買伴手禮"},
        {"kind": "transport", "title": "依航班時間前往機場"} ] }
    ] }
  $j$::jsonb);

  -- 8. 台南·安平·奇美（v26 新增）
  perform public.seed_template(v_owner, v_base || $j$
  { "title": "台南·安平·奇美", "place_slug": "tnn", "start": "2027-03-19", "sort": 8,
    "blurb_zh": "週末小旅行：國華街小吃、神農街老屋、安平古堡與漁光島夕陽，最後一天逛奇美博物館。",
    "blurb_en": "A weekend in Tainan: Guohua Street snacks, Shennong Street, Anping Old Fort, a Yuguang Island sunset and the Chimei Museum.",
    "cover": "https://images.unsplash.com/photo-1582557881844-12b774f6abb6?auto=format&fit=crop&w=1600&q=80",
    "notes": [
      "交通：高鐵台南站在歸仁，進市區要轉台鐵沙崙線或搭接駁車",
      "市區移動：景點分散，騎機車、共享單車或搭計程車比較省時",
      "小吃：熱門店常排隊、賣完就收，想吃的排在上午",
      "公休：小吃店與老屋店家常在平日公休，出發前確認營業日",
      "奇美博物館：出發前上官網看開放時間與購票方式，假日人多",
      "防曬：台南日照強，帶帽子與水；漁光島傍晚風大" ],
    "days": [
      { "subtitle": "市區｜國華街·神農街·海安路", "items": [
        {"kind": "transport", "title": "抵達台南，先到住宿放行李"},
        {"kind": "lodging", "title": "台南市區住宿（中西區一帶，連住 2 晚）", "booking": "todo"},
        {"kind": "food", "title": "國華街·永樂市場小吃：碗粿、春捲、割包"},
        {"kind": "place", "title": "神農街老屋與燈籠", "photo": "https://images.unsplash.com/photo-1786500142695-8a5399446041?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "海安路藝術街"},
        {"kind": "food", "title": "晚餐：鱔魚意麵、蝦捲或棺材板"} ] },
      { "subtitle": "安平｜古堡·老街·漁光島", "items": [
        {"kind": "food", "title": "早餐：牛肉湯（清晨就開，賣完為止）"},
        {"kind": "place", "title": "安平古堡", "photo": "https://images.unsplash.com/photo-1677607223752-aa6ae7e582ae?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "安平樹屋·德記洋行", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/2010-02-18_Angping_Tree_House.jpg?width=960" },
        {"kind": "food", "title": "安平老街小吃：蝦餅、豆花、蜜餞"},
        {"kind": "place", "title": "漁光島看夕陽"},
        {"kind": "note", "title": "漁光島大眾運輸不方便，騎車或搭計程車；日落前到月牙灣"} ] },
      { "subtitle": "奇美博物館·返程", "items": [
        {"kind": "place", "title": "奇美博物館", "booking": "todo", "photo": "https://images.unsplash.com/photo-1793799326728-c5c8edb5d8fe?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "台南都會公園散步（博物館戶外園區）"},
        {"kind": "food", "title": "午餐：博物館內餐廳或回市區"},
        {"kind": "transport", "title": "返程：台鐵保安站，或高鐵台南站"} ] }
    ] }
  $j$::jsonb);

  -- 9. 土耳其經典環線（v25 新增，v26 補封面與照片；目的地不在內建城市清單，用 dest 寫，分享頁標題旁的城市郵戳不會顯示）
  perform public.seed_template(v_owner, v_base || $j$
  { "title": "土耳其經典環線", "dest": "土耳其", "start": "2027-01-25", "sort": 9,
    "blurb_zh": "伊斯坦堡、番紅花城、卡帕多奇亞熱氣球與洞穴飯店、棉堡、艾菲索斯一次走完。",
    "blurb_en": "Istanbul, Safranbolu, Cappadocia balloons and cave hotels, Pamukkale and Ephesus in one loop.",
    "cover": "https://images.unsplash.com/photo-1666856097914-a5375130c0a7?auto=format&fit=crop&w=1600&q=80",
    "notes": [
      "入境：出發前確認護照效期與土耳其入境規定",
      "熱氣球：常因天候取消，排在第一個早上，第二天早上當備案",
      "熱氣球：要提前預約，越早訂越有選擇；跟團多為加購項目",
      "清真寺：女生帶頭巾、穿長褲或長裙，禮拜時段不開放參觀",
      "棉堡：石灰棚要脫鞋，帶毛巾與拖鞋；冬天水溫低",
      "天氣：1 月內陸冷、可能下雪，帶保暖衣物與防滑鞋",
      "長程車多：準備頸枕、零食與暈車藥",
      "跟團比較：看是否直飛、洞穴飯店幾晚、熱氣球與餐食是否含在團費" ],
    "days": [
      { "subtitle": "出發", "items": [
        {"kind": "transport", "title": "台北 → 伊斯坦堡（夜間航班）", "booking": "todo"} ] },
      { "subtitle": "伊斯坦堡 → 番紅花城", "items": [
        {"kind": "transport", "title": "清晨抵達伊斯坦堡"},
        {"kind": "transport", "title": "搭車前往番紅花城（長程車）"},
        {"kind": "place", "title": "番紅花城老城區（世界遺產）", "photo": "https://images.unsplash.com/photo-1678719887881-a897f3823e29?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "希德利克山丘觀景台（俯瞰老城）"},
        {"kind": "food", "title": "番紅花茶與土耳其軟糖"},
        {"kind": "lodging", "title": "番紅花城鄂圖曼老宅飯店", "booking": "todo"} ] },
      { "subtitle": "安卡拉 → 卡帕多奇亞", "items": [
        {"kind": "transport", "title": "搭車前往安卡拉"},
        {"kind": "place", "title": "土耳其國父紀念館（安卡拉）", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Ankara_An%C4%B1tkabir.jpg?width=960" },
        {"kind": "place", "title": "圖茲鹽湖"},
        {"kind": "transport", "title": "搭車前往卡帕多奇亞"},
        {"kind": "lodging", "title": "卡帕多奇亞洞穴飯店（連住 2 晚）", "booking": "todo"} ] },
      { "subtitle": "卡帕多奇亞", "items": [
        {"kind": "activity", "title": "熱氣球（清晨起飛，依天候決定）", "booking": "todo", "photo": "https://images.unsplash.com/photo-1568322503878-6c2762c21724?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "格雷梅露天博物館（世界遺產）"},
        {"kind": "place", "title": "地下城（凱馬克利或代林庫尤）"},
        {"kind": "place", "title": "帕夏貝精靈煙囪"},
        {"kind": "place", "title": "鴿子谷"},
        {"kind": "place", "title": "烏奇沙城堡夕陽"},
        {"kind": "activity", "title": "土耳其之夜民俗表演（選項）"} ] },
      { "subtitle": "孔亞 → 棉堡", "items": [
        {"kind": "note", "title": "前一天熱氣球取消的話，今天清晨再排一次"},
        {"kind": "place", "title": "蘇丹哈尼商隊驛站（絲路）"},
        {"kind": "place", "title": "梅夫拉納博物館（孔亞）", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/MevlanaMuseum.jpg?width=960" },
        {"kind": "transport", "title": "搭車前往棉堡（長程車）"},
        {"kind": "lodging", "title": "棉堡溫泉飯店", "booking": "todo"} ] },
      { "subtitle": "棉堡 → 艾菲索斯", "items": [
        {"kind": "place", "title": "棉堡石灰棚（世界遺產）", "photo": "https://images.unsplash.com/photo-1744154374002-141f285577e6?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "希拉波利斯古城"},
        {"kind": "transport", "title": "搭車前往艾菲索斯"},
        {"kind": "place", "title": "艾菲索斯古城：塞爾蘇斯圖書館、大劇場", "photo": "https://images.unsplash.com/photo-1714255544821-b8a307118353?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "聖母瑪利亞之屋"},
        {"kind": "lodging", "title": "庫薩達西或伊茲密爾住宿", "booking": "todo"} ] },
      { "subtitle": "回到伊斯坦堡｜新城", "items": [
        {"kind": "transport", "title": "伊茲密爾 → 伊斯坦堡（國內線）", "booking": "todo"},
        {"kind": "activity", "title": "博斯普魯斯海峽遊船"},
        {"kind": "place", "title": "獨立大街與塔克辛廣場"},
        {"kind": "place", "title": "加拉達塔", "photo": "https://images.unsplash.com/photo-1612293507534-9c88e23b7fd9?auto=format&fit=crop&w=960&q=80"},
        {"kind": "food", "title": "撒鹽哥 Nusr-Et 牛排館（要另外訂位）", "booking": "todo"} ] },
      { "subtitle": "伊斯坦堡｜舊城", "items": [
        {"kind": "place", "title": "藍色清真寺", "photo": "https://images.unsplash.com/photo-1586871818843-dbce27eaf410?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "聖索菲亞清真寺"},
        {"kind": "place", "title": "地下水宮殿"},
        {"kind": "place", "title": "托普卡匹皇宮"},
        {"kind": "place", "title": "大巴扎"},
        {"kind": "place", "title": "香料市場"},
        {"kind": "food", "title": "晚餐：米其林指南推薦的土耳其料理", "booking": "todo"} ] },
      { "subtitle": "回程", "items": [
        {"kind": "transport", "title": "依航班時間前往機場，伊斯坦堡 → 台北"} ] }
    ] }
  $j$::jsonb);

  -- 10. 埃及古文明（v25 新增，v26 補封面與照片）
  perform public.seed_template(v_owner, v_base || $j$
  { "title": "埃及古文明", "dest": "埃及", "start": "2027-02-15", "sort": 10,
    "blurb_zh": "金字塔、大埃及博物館、亞歷山大港、尼羅河遊輪到路克索，最後在紅海放空。",
    "blurb_en": "Pyramids, the Grand Egyptian Museum, Alexandria, a Nile cruise to Luxor and a Red Sea finish.",
    "cover": "https://images.unsplash.com/photo-1716639154447-98e6cd8de2e8?auto=format&fit=crop&w=1600&q=80",
    "notes": [
      "入境：出發前確認埃及簽證、入境規定與護照效期",
      "大埃及博物館：出發前看官網開放展區與購票方式",
      "自費項目：阿布辛貝、熱氣球、騎駱駝多為加購，報名前問清楚",
      "跟團比較：看是否含尼羅河遊輪、紅海住宿、亞歷山大港",
      "小費：埃及小費文化普遍，準備小額現金",
      "衣著：清真寺女生帶頭巾，穿過膝衣物",
      "天氣：1 月白天舒適、早晚涼，沙漠溫差大",
      "飲食：只喝瓶裝水，生菜與冰塊少碰" ],
    "days": [
      { "subtitle": "出發", "items": [
        {"kind": "transport", "title": "台北 → 開羅（中途轉機）", "booking": "todo"} ] },
      { "subtitle": "開羅｜抵達", "items": [
        {"kind": "transport", "title": "抵達開羅"},
        {"kind": "place", "title": "薩拉丁城堡與穆罕默德·阿里清真寺", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Muhamed_Ali_Mosque.jpg?width=960" },
        {"kind": "place", "title": "舊開羅科普特區"},
        {"kind": "note", "title": "長途飛行後行程排鬆，早點休息"} ] },
      { "subtitle": "吉薩｜金字塔", "items": [
        {"kind": "place", "title": "吉薩金字塔群", "photo": "https://images.unsplash.com/photo-1761688200139-fa6c455528b9?auto=format&fit=crop&w=960&q=80"},
        {"kind": "place", "title": "人面獅身像"},
        {"kind": "activity", "title": "騎駱駝看金字塔（選項）"},
        {"kind": "place", "title": "大埃及博物館", "booking": "todo"},
        {"kind": "activity", "title": "金字塔聲光秀（選項）"} ] },
      { "subtitle": "亞歷山大港", "items": [
        {"kind": "transport", "title": "開羅 → 亞歷山大港（搭車）"},
        {"kind": "place", "title": "龐貝柱與塞拉皮斯神殿遺址"},
        {"kind": "place", "title": "孔索卡法地下墓穴 Kom El Shoqafa"},
        {"kind": "place", "title": "亞歷山大圖書館"},
        {"kind": "place", "title": "奎特貝城堡 Qaitbay（法羅斯燈塔舊址）", "photo": "https://images.unsplash.com/photo-1646559988263-d521979257ab?auto=format&fit=crop&w=960&q=80"},
        {"kind": "food", "title": "地中海海鮮"},
        {"kind": "transport", "title": "回開羅"} ] },
      { "subtitle": "亞斯文｜登上遊輪", "items": [
        {"kind": "transport", "title": "開羅 → 亞斯文（國內線）", "booking": "todo"},
        {"kind": "place", "title": "亞斯文高壩"},
        {"kind": "place", "title": "未完成的方尖碑", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Unfinished_Obelisk_at_Aswan.JPG?width=960" },
        {"kind": "activity", "title": "三桅帆船遊尼羅河"},
        {"kind": "lodging", "title": "尼羅河遊輪（連住 3 晚）", "booking": "todo"} ] },
      { "subtitle": "阿布辛貝·康翁波", "items": [
        {"kind": "activity", "title": "阿布辛貝神殿（清晨出發，選項）", "booking": "todo", "photo": "https://images.unsplash.com/photo-1502250493741-939d1c76eaad?auto=format&fit=crop&w=960&q=80"},
        {"kind": "note", "title": "中午前回到遊輪，啟航往康翁波"},
        {"kind": "place", "title": "康翁波神殿 Kom Ombo（傍晚）"},
        {"kind": "note", "title": "晚上在遊輪上，沿尼羅河北上"} ] },
      { "subtitle": "艾德芙·路克索東岸", "items": [
        {"kind": "place", "title": "艾德芙神殿 Edfu（早上，常搭馬車前往）"},
        {"kind": "note", "title": "遊輪過伊斯納水閘，下午抵達路克索"},
        {"kind": "place", "title": "路克索神殿（傍晚點燈後）", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Luxor_Temple_at_night.jpg?width=960" },
        {"kind": "note", "title": "遊輪最後一晚"} ] },
      { "subtitle": "路克索 → 紅海", "items": [
        {"kind": "activity", "title": "路克索熱氣球（清晨，選項）", "booking": "todo"},
        {"kind": "place", "title": "帝王谷"},
        {"kind": "place", "title": "哈姬蘇女王神殿 Hatshepsut"},
        {"kind": "place", "title": "曼農巨像"},
        {"kind": "place", "title": "卡納克神殿", "photo": "https://images.unsplash.com/photo-1587975844610-40f1ad10d07e?auto=format&fit=crop&w=960&q=80"},
        {"kind": "transport", "title": "搭車前往紅海赫加達 Hurghada（長程車）"},
        {"kind": "lodging", "title": "紅海度假村（連住 2 晚）", "booking": "todo"} ] },
      { "subtitle": "紅海｜放空", "items": [
        {"kind": "activity", "title": "紅海浮潛或玻璃底船", "photo": "https://images.unsplash.com/photo-1722264219947-725d4e20ef23?auto=format&fit=crop&w=960&q=80"},
        {"kind": "note", "title": "度假村自由活動"} ] },
      { "subtitle": "回開羅｜哈利利市集", "items": [
        {"kind": "transport", "title": "赫加達 → 開羅"},
        {"kind": "place", "title": "哈利利市集", "photo": "https://commons.wikimedia.org/wiki/Special:FilePath/Khan_El-Khalili.jpg?width=960" },
        {"kind": "food", "title": "埃及國民美食 Koshari"},
        {"kind": "transport", "title": "晚上前往機場"} ] },
      { "subtitle": "回程", "items": [
        {"kind": "transport", "title": "轉機返回台北"} ] }
    ] }
  $j$::jsonb);

  -- v26：9 天的「富士山·東京·橫濱·鎌倉」拆成「富士山·河口湖·山中湖」與「東京·橫濱·鎌倉」，9 天版同樣從模板區下架
  -- v13：兩份香港合併為一份、模板名稱拿掉天數。資料庫裡如果已經有舊名稱的模板，一律從模板區下架
  -- （種子檔用名稱判斷模板是否已存在，改名後會建立新的一份；舊的行程本身保留，已套用的副本不受影響）
  update public.trip_templates m set enabled = false
    from public.trips t
   where t.id = m.trip_id and t.owner_id = v_owner and m.enabled
     and t.title in ('釜山·大邱·慶州 5天4夜', '香港市區 4天3夜', '首爾＋滑雪 5天4夜',
                     '富士山·東京·鎌倉 9天8夜', '富士山·東京·橫濱·鎌倉', '香港迪士尼＋市區 3天2夜', '香港市區＋迪士尼 5天4夜');

  raise notice '模板建立完成：上架中 % 份', (select count(*) from public.trip_templates m join public.trips t on t.id = m.trip_id where t.owner_id = v_owner and m.enabled);
end $seed$;
