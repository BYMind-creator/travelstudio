# 起步模板的照片來源

模板的封面與每天的照片都是**線上圖片**：種子檔（`templates.sql`）裡直接寫 Unsplash 的圖片網址，網站不存圖檔。

- 授權：[Unsplash License](https://unsplash.com/license)。可商用、不需要事先取得同意、不強制標示作者（標示是禮貌）。不可以把圖片原封不動拿去賣，也不可以拿來做類似 Unsplash 的圖庫。
- 授權不包含照片裡的人物肖像、商標與藝術作品。這批圖都挑風景與街景，沒有以人物為主角的；街景裡的路人與招牌是附帶入鏡。
- 下表每一張都逐頁確認過：頁面標示「Free to use under the Unsplash License」（不是付費的 Unsplash+）、拍攝地點與卡片相符。確認日期 2026-11-15。
- 選圖時只能讀到頁面上的文字說明（標題、地點、標籤），**沒有看到圖片本身**。上線前請用瀏覽器打開同資料夾的 `模板照片一覽.html` 實際看過一輪。
- 圖片在別人的主機上：攝影師刪圖或 Unsplash 改網址規則時，那張照片會讀不到，分享頁會自動改顯示圖示色塊，不會破圖。想完全自己掌握，就把圖下載後放到網站的 `assets/templates/`，種子檔改寫相對路徑並填 `v_site`。
- 要換圖：到 Unsplash 找到照片 → 在圖片上按右鍵複製圖片網址，只留 `https://images.unsplash.com/photo-xxxx` 這一段 → 後面接 `?auto=format&fit=crop&w=1600&q=80`（封面）或 `w=960`（每天的照片）→ 貼進種子檔後重新執行。

## 釜山·大邱·慶州

| 用在哪裡 | 內容（依頁面說明） | 攝影 | 來源頁 |
|---|---|---|---|
| 封面 | 海雲台海灘與後方高樓 | IRa Kang | https://unsplash.com/photos/a-beach-with-a-bunch-of-tall-buildings-in-the-background-j-jDz9TPkiI |
| 第 1 天｜海岸列車／天空膠囊列車 | 海雲台 Blueline Park 的天空膠囊列車，沿海軌道 | Hui Ling Chua | https://unsplash.com/photos/a-cable-car-travels-along-tracks-near-the-sea-ZROeX2deuFk |
| 第 2 天｜廣安里沙灘＆廣安大橋夜景 | 釜山的跨海吊橋，日落時分。頁面只標「Busan」，**沒有寫明是廣安大橋**，請看圖確認 | note thanun | https://unsplash.com/photos/a-long-suspension-bridge-over-the-ocean-at-sunset-NFvfJ1S03u4 |
| 第 3 天｜瞻星臺（慶州） | 慶州草地上的古代石造觀星臺 | Elizabeth Cho | https://unsplash.com/photos/a-stone-tower-sitting-in-the-middle-of-a-field-69PmDM6YQb4 |
| 第 3 天｜東宮與月池（晚上） | 東宮與月池夜間打燈與水面倒影 | john ko | https://unsplash.com/photos/a-building-with-lights-on-at-night-mgVMtZiOaeo |
| 第 4 天｜甘川文化村 | 甘川文化村山坡上的彩色房屋 | Luke Ow | https://unsplash.com/photos/a-large-group-of-colorful-houses-on-a-hill-mLKkqlqFiZ4 |

## 香港市區＋迪士尼

| 用在哪裡 | 內容（依頁面說明） | 攝影 | 來源頁 |
|---|---|---|---|
| 封面 | 香港，隔著水面看城市天際線 | Andrew Krotov | https://unsplash.com/photos/a-large-body-of-water-with-a-city-in-the-background-Hh5EX9tFd3c |
| 第 1 天｜維多利亞港·尖沙咀海濱長廊 | 維多利亞港夜裡的紅帆中式帆船 | Andres Garcia | https://unsplash.com/photos/junk-boat-on-hong-kong-harbour-OgrfLCYqfVY |
| 第 2 天｜旺角逛街 | 旺角夜裡霓虹招牌下的小巴與街道 | Chi Hung Wong | https://unsplash.com/photos/minibuses-on-neon-street-in-mong-kok-7z_TmCWC5C0 |
| 第 3 天｜山頂纜車 → 山頂凌霄閣摩天台 428 | 從太平山頂看香港夜景 | Henry Lai | https://unsplash.com/photos/hong-kong-skyline-at-night-m9rFc4nazXo |

第 4 天（迪士尼）與第 5 天（回程）沒有放照片：迪士尼樂園的畫面涉及角色與商標，Unsplash 的授權不涵蓋，沒有採用。v13 起原「香港迪士尼＋市區」併入這一份，它原本的封面（Emma Lau 拍的香港海港日落）不再使用。

## 首爾＋滑雪

| 用在哪裡 | 內容（依頁面說明） | 攝影 | 來源頁 |
|---|---|---|---|
| 封面 | 雪中的景福宮 | Fili Santillán | https://unsplash.com/photos/a-red-building-with-a-green-roof-in-the-snow-YSdVTGfZFPo |
| 第 2 天｜北村韓屋村 | 首爾的韓屋屋頂，遠方是南山塔。頁面標「Seoul」，沒有寫明是北村 | Jean Carlo Emer | https://unsplash.com/photos/traditional-korean-houses-with-a-tower-in-the-distance-Ds0_4JCFGfQ |
| 第 4 天｜東大門設計廣場 DDP | 東大門設計廣場的建築外觀（遠處有人群） | Håkon Grimstad | https://unsplash.com/photos/gray-concrete-building-under-blue-sky-during-daytime-x7Xd-ZvcZzM |
| 第 5 天｜南山首爾塔 | 樹林與石牆上方的南山塔 | Robson Hatsukami Morgan | https://unsplash.com/photos/namsan-tower-above-stone-wall-seoul-ku9Ftte6Ymo |

第 1 天（明洞）與第 3 天（滑雪）沒有放照片：明洞的圖都是以路人為主的街拍；韓國滑雪場找不到免費授權的圖。

## v26 新增與調整的照片（確認日期 2026-11-18）

v26 新增 24 張：土耳其 7 張、埃及 6 張、曼谷 5 張、台南 4 張、東京 2 張。每一張都逐頁確認過頁面標示「Free to use under the Unsplash License」（不是付費的 Unsplash+）與拍攝地點；和先前一樣，**只讀得到頁面上的文字，沒有看到圖片本身**。說明欄標了「請看圖確認」的幾張，是頁面沒有把景點名稱寫清楚的，上線前優先看。

## 富士山·河口湖·山中湖

| 用在哪裡 | 內容（依頁面說明） | 攝影 | 來源頁 |
|---|---|---|---|
| 封面 | 日出後的富士山與河口湖 | Tommy Silver | https://unsplash.com/photos/body-of-water-near-mountain-under-blue-sky-during-daytime-cCw6KQVJnyU |
| 第 1 天｜富士急樂園·NARUTO×BORUTO 富士木葉隱村 | 富士急樂園的雲霄飛車，背景是富士山 | Hong Ki Tang | https://unsplash.com/photos/a-roller-coaster-with-a-mountain-in-the-background-W-graT3u32g |
| 第 2 天｜河口湖租電動輔助腳踏車環湖 | 河口湖、橋與富士山，黃昏 | Dana Andreea Gheorghe | https://unsplash.com/photos/a-large-body-of-water-with-a-mountain-in-the-background-f0UaQs9AE8g |
| 第 3 天｜山中湖 KABA 水陸兩用巴士 | 山中湖上的 KABA 水陸兩用巴士 | Da-shika | https://unsplash.com/photos/amphibious-bus-on-a-calm-lake-with-mountains-Lv8LnN1PQnQ |

三天都有照片。這 4 張是原本 9 天版的照片，確認日期 2026-11-15。

## 東京·橫濱·鎌倉

| 用在哪裡 | 內容（依頁面說明） | 攝影 | 來源頁 |
|---|---|---|---|
| 封面 | 黃昏點燈的東京鐵塔與市區天際線 | Louie Martinez | https://unsplash.com/photos/tokyo-tower-illuminated-at-dusk-with-city-skyline-IocJwyqRv3M |
| 第 2 天｜澀谷散策 | 澀谷夜裡霓虹燈下的路口與車流 | Jezael Melgoza | https://unsplash.com/photos/cars-in-neon-shibuya-intersection-alY6_OpdwRQ |
| 第 4 天｜港口夜景與摩天輪 | 橫濱港邊的夜景，隔著水面看市區燈光 | mos design | https://unsplash.com/photos/a-view-of-a-city-at-night-from-across-the-water-d5yVvO3L2OE |
| 第 5 天｜江之島 | 江之島海邊的日落剪影 | natsuki | https://unsplash.com/photos/silhouette-of-mountain-and-body-of-water-during-sunset-VycvbZo4UPQ |

第 1 天（日本橋）、第 3 天（寶可夢樂園）與第 6 天（回程）沒有放照片；寶可夢樂園涉及角色與商標。澀谷、江之島兩張是原本 9 天版的照片；封面與橫濱是 v26 新增。

## 大阪·京都·淡路島·吉卜力（v27 新增，確認日期 2026-11-18）

| 用在哪裡 | 內容（依頁面說明） | 攝影 | 來源頁 |
|---|---|---|---|
| 封面 | 大阪新世界的夜間街景與通天閣（在天王寺住宿附近） | Ramon Buçard | https://unsplash.com/photos/vibrant-night-street-scene-with-tsutenkaku-tower-in-osaka-japan-anZYVKfvXyY |
| 第 1 天｜明石海峽大橋（岩屋港邊看橋） | 從淡路島岩屋看明石海峽大橋，晴天 | TA NI | https://unsplash.com/photos/akashi-kaikyo-bridge-in-kobe-q77dezF1mH8 |
| 第 4 天｜勝尾寺：買達摩、蓋紀念章、拍照 | 勝尾寺屋瓦上成排的紅色達摩 | Trac Vu | https://unsplash.com/photos/many-red-daruma-dolls-displayed-on-a-tiled-roof-StVVzn8ydMw |
| 第 5 天｜清水寺 | 清水寺的塔與周圍樹林 | Darren Lin | https://unsplash.com/photos/kiyomizu-dera-with-a-tower-and-trees-around-it-CErMEsaBCp8 |

第 2 天（火影忍者忍里）與第 3 天（吉卜力公園）沒有放照片，因為涉及角色與商標；第 6 天（大阪、回程）沒有放。這 4 張同樣只確認過頁面文字，沒有看到圖片本身。

## 曼谷＋夜市

| 用在哪裡 | 內容（依頁面說明） | 攝影 | 來源頁 |
|---|---|---|---|
| 封面 | 昭披耶河畔的鄭王廟與中央佛塔 | Anantachai Saothong | https://unsplash.com/photos/wat-arun-temple-in-bangkok-0DKDTSFBXc8 |
| 第 1 天｜昭披耶河畔夜景（ICONSIAM 一帶） | 從昭披耶河上看 ICONSIAM 的夜景 | Kylle Pangan | https://unsplash.com/photos/a-large-body-of-water-next-to-a-city-at-night-66yS6ZmJals |
| 第 2 天｜大皇宮與玉佛寺 | 曼谷的宮殿建築與前方樹木。頁面標籤寫 grand palace bangkok，**標題沒有寫明是大皇宮**，請看圖確認 | Wally Yang | https://unsplash.com/photos/a-large-building-with-a-lot-of-trees-in-front-of-it-VlMH50V1Ris |
| 第 2 天｜鄭王廟 Wat Arun | 黃昏點燈的鄭王廟與彩色天空 | Haley Hong | https://unsplash.com/photos/wat-arun-temple-illuminated-at-sunset-with-colorful-sky-MKVGJ4d3E6c |
| 第 4 天｜夜市：喬德夜市 Jodd Fairs（出發前確認地點與營業日） | 曼谷夜市成片亮燈的帳篷，俯瞰。頁面標籤寫 night market，**沒有寫是哪一個夜市**，請看圖確認 | Mikhail Preobrazhenskiy | https://unsplash.com/photos/a-large-group-of-tents-are-lit-up-at-night-FGg239gIbGQ |

第 3 天（逛街·按摩）與第 5 天（返程）沒有放照片。

## 台南·安平·奇美

| 用在哪裡 | 內容（依頁面說明） | 攝影 | 來源頁 |
|---|---|---|---|
| 封面 | 台南的紅白色廟宇與藍天。頁面只標 Tainan City，**沒有寫是哪一間廟**，請看圖確認 | Packie Chen | https://unsplash.com/photos/red-and-white-temple-under-blue-sky-during-daytime-ujHUGOl_5zY |
| 第 1 天｜神農街老屋與燈籠 | 神農街的石板窄巷、老屋與橘色紙燈籠 | Mings 小銘 | https://unsplash.com/photos/narrow-alleyway-with-hanging-paper-lanterns-8bpoixorseI |
| 第 2 天｜安平古堡 | 安平古堡的紅磚階梯與瞭望塔 | Ricky LK | https://unsplash.com/photos/a-red-brick-staircase-leading-to-a-light-house-l4-9aB_bbwI |
| 第 3 天｜奇美博物館 | 奇美博物館的圓頂與金色雕像 | YING CHUN TSAI | https://unsplash.com/photos/chimei-museum-dome-in-tainan-TNWH4I2tdB4 |

三天都有照片。封面那張頁面沒有寫是哪一間廟，請看圖決定要不要換。

## 土耳其經典環線

| 用在哪裡 | 內容（依頁面說明） | 攝影 | 來源頁 |
|---|---|---|---|
| 封面 | 卡帕多奇亞的岩石地景上空飄著成群熱氣球，日出 | v2osk | https://unsplash.com/photos/a-group-of-hot-air-balloons-flying-over-a-rocky-landscape-with-cappadocia-in-the-background-3uCg6ejBP6Y |
| 第 2 天｜番紅花城老城區（世界遺產） | 番紅花城山坡上的成排老屋與樹林 | Ramazan G | https://unsplash.com/photos/a-group-of-houses-on-a-hill-with-trees-in-the-background-ZE1FrNoOg24 |
| 第 4 天｜熱氣球（清晨起飛，依天候決定） | 卡帕多奇亞格雷梅上空的熱氣球 | Alex Azabache | https://unsplash.com/photos/a-bunch-of-hot-air-balloons-flying-in-the-sky-UeX_qw9lnzc |
| 第 6 天｜棉堡石灰棚（世界遺產） | 棉堡的白色石灰華梯田 | Kristina Tochilko | https://unsplash.com/photos/white-travertine-terraces-in-pamukkale-turkey-uYThZZmJFik |
| 第 6 天｜艾菲索斯古城：塞爾蘇斯圖書館、大劇場 | 艾菲索斯古城遺址。頁面標籤有 library、statue，**沒有寫明是塞爾蘇斯圖書館**，請看圖確認 | Utku Özen | https://unsplash.com/photos/the-ruins-of-the-ancient-city-of-ephes-s51HyZk8rdU |
| 第 7 天｜加拉達塔 | 伊斯坦堡卡拉柯伊一帶的街景與加拉達塔 | Onur Binay | https://unsplash.com/photos/city-with-high-rise-buildings-under-blue-and-white-cloudy-sky-during-daytime-dL6o-ihH8xo |
| 第 8 天｜藍色清真寺 | 伊斯坦堡藍色清真寺外觀 | Hans-Jürgen Weinhardt | https://unsplash.com/photos/brown-and-white-concrete-building-mWxKMCLtnyw |

第 1、3、5、9 天（出發、移動日、回程）沒有放照片。

## 埃及古文明

| 用在哪裡 | 內容（依頁面說明） | 攝影 | 來源頁 |
|---|---|---|---|
| 封面 | 吉薩的人面獅身像與後方金字塔 | Ale | https://unsplash.com/photos/the-sphinx-and-the-pyramids-of-giza-egypt-__f2qY5R9tE |
| 第 3 天｜吉薩金字塔群 | 藍天下的吉薩大金字塔。頁面標籤有 tourists，**畫面可能有遊客**，請看圖確認 | Fatih Beki | https://unsplash.com/photos/great-pyramid-of-giza-against-a-blue-sky-lsMNF5mPWvg |
| 第 4 天｜奎特貝城堡 Qaitbay（法羅斯燈塔舊址） | 亞歷山大港的奎特貝城堡，塔頂有旗幟 | Mohanad Ayman | https://unsplash.com/photos/a-castle-with-a-flag-on-top-of-it-gpZExi4OrVg |
| 第 6 天｜阿布辛貝神殿（清晨出發，選項） | 阿布辛貝神殿正面的法老坐像；攝影者註明趕在人潮前拍，畫面沒有遊客 | AussieActive | https://unsplash.com/photos/GNdp2Q4VZjw |
| 第 8 天｜卡納克神殿 | 卡納克神殿多柱廳的石柱與藍天，仰角 | CALIN STAN | https://unsplash.com/photos/ancient-stone-columns-with-hieroglyphics-a8ZSKCBE1xk |
| 第 9 天｜紅海浮潛或玻璃底船 | 赫加達外海的空拍：島嶼與淺海 | Bahaa Mourad | https://unsplash.com/photos/a-birds-eye-view-of-an-island-in-the-middle-of-the-ocean-JQJ2MTtL_TU |

第 1、2、5、7、10、11 天沒有放照片。

## 2026-12-21 補圖：Wikimedia Commons

新增 16 張，沿用現有封面和圖片。下列授權取自各原始檔案頁，前端在照片附近顯示作者、授權及來源連結（`web/photo-credits.html`）。滑雪場及購物區域為情境示意，不代表指定業者。未取得品牌／角色圖片可重用授權的活動仍留白；不以假照片替代。遠端圖片可能受網路、主機限流影響。

| 模板 | 天 | 照片 | 作者 | 授權 |
|---|---:|---|---|---|
| 釜山·大邱·慶州 | 5 | [釜山 Centum City 百貨外觀](https://commons.wikimedia.org/wiki/File:Centum_City%2C_Busan.jpg) | Chris Yunker | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) |
| 香港市區＋迪士尼 | 3 | [香港大館建築群](https://commons.wikimedia.org/wiki/File:Tai_Kwun_from_Hongkong_-_Aug_2023.jpg) | HGShg | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 首爾＋滑雪 | 1 | [明洞街景](https://commons.wikimedia.org/wiki/File:Myeongdong_street.jpg) | Izzatfikry99 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 首爾＋滑雪 | 3 | [韓國龍平滑雪場（滑雪活動示意，非指定場地）](https://commons.wikimedia.org/wiki/File:Ski_slopes_of_YongPyong_Resort%2C_2013-03-10.jpg) | Kalatpadai | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 富士山·河口湖·山中湖 | 2 | [大石公園望河口湖及富士山](https://commons.wikimedia.org/wiki/File:Mount_Fuji_from_Oishi_Park.jpg) | Alpsdake | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 東京·橫濱·鎌倉 | 1 | [東京小網神社](https://commons.wikimedia.org/wiki/File:Koami_Shrine%2C_Nihonbashi-Koamich%C5%8D%2C_Tokyo_-_Feb_10%2C_2026.jpg) | Ken Marshall | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| 東京·橫濱·鎌倉 | 6 | [東京車站丸之內外觀（採買區域示意）](https://commons.wikimedia.org/wiki/File:Exterior_-_Tokyo_Station_Marunouchi_Building_-_DSC09896.JPG) | Daderot | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 大阪·京都·淡路島·吉卜力 | 6 | [大阪道頓堀／心齋橋商圈街景（購物區域示意）](https://commons.wikimedia.org/wiki/File:Dotonbori_Street_at_Night.jpg) | Ethan Doyle White | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 曼谷＋夜市 | 3 | [曼谷 Siam Paragon 外觀](https://commons.wikimedia.org/wiki/File:Siam_Paragon_New.jpg) | TunTunWin | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| 台南·安平·奇美 | 2 | [安平樹屋](https://commons.wikimedia.org/wiki/File:2010-02-18_Angping_Tree_House.jpg) | eazytraveler | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
| 土耳其經典環線 | 3 | [安卡拉國父紀念館](https://commons.wikimedia.org/wiki/File:Ankara_An%C4%B1tkabir.jpg) | Gulceacet | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 土耳其經典環線 | 5 | [孔亞梅夫拉納博物館](https://commons.wikimedia.org/wiki/File:MevlanaMuseum.jpg) | Niels Elgaard Larsen | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| 埃及古文明 | 2 | [開羅穆罕默德·阿里清真寺](https://commons.wikimedia.org/wiki/File:Muhamed_Ali_Mosque.jpg) | Hesham Ebaid | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 埃及古文明 | 5 | [亞斯文未完成的方尖碑](https://commons.wikimedia.org/wiki/File:Unfinished_Obelisk_at_Aswan.JPG) | Glenn Ashton | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) |
| 埃及古文明 | 7 | [路克索神殿夜間石柱](https://commons.wikimedia.org/wiki/File:Luxor_Temple_at_night.jpg) | Sandy Gamal | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 埃及古文明 | 10 | [開羅哈利利市集](https://commons.wikimedia.org/wiki/File:Khan_El-Khalili.jpg) | Peter Astbury | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |

## 2026-12-21 完整配圖補充

補上原先缺圖的 210 張卡片：7 張 Commons 實景照片，203 張明確標示的原創情境插圖。所有卡片保留原本圖說；不把示意畫當成指定業者或實景。外部照片無法讀取時使用同類別備用插圖。

- 景福宮光化門 — [Noh Mun Duek](https://commons.wikimedia.org/wiki/File:Gwanghwamun_(%EA%B4%91%ED%99%94%EB%AC%B8).jpg)，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- 橫濱紅磚倉庫 — [KENPEI](https://commons.wikimedia.org/wiki/File:Yokohama_Red_Brick_Warehouse-1.jpg)，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- 鎌倉大佛 — [Ray in Manila](https://commons.wikimedia.org/wiki/File:The_Great_Buddha_of_Kamakura_(Daibutsu).jpg)，[CC BY 2.0](https://creativecommons.org/licenses/by/2.0/)
- 曼谷臥佛寺 — [Philip Nalangan](https://commons.wikimedia.org/wiki/File:Reclining_Buddha_Temple_Bangkok.jpg)，[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 聖索菲亞清真寺外觀 — [Alvesgaspar](https://commons.wikimedia.org/wiki/File:Hagia_Sophia_Istanbul_July_2022-2.jpg)，[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
- 吉薩人面獅身像 — [Warren LeMay](https://commons.wikimedia.org/wiki/File:The_Great_Sphinx%2C_Giza%2C_GG%2C_EGY_(47902649251).jpg)，[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)
- 哈姬蘇女王神殿 — [Wouter Hagens](https://commons.wikimedia.org/wiki/File:Luxor_Temple_of_Hatshepsut_A.jpg)，[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)
