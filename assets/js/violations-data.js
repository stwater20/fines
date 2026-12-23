// 由 tools/build.py 產生，請勿手動編輯
export const VIOLATIONS = [
 {
  "slug": "red-light",
  "name": "闖紅燈",
  "short": "闖紅燈",
  "category": "signal",
  "categoryName": "號誌",
  "article": "第53條第1項",
  "fine": [
   1800,
   5400
  ],
  "extra": "當場舉發可能另記違規點數",
  "summary": "行經有燈光號誌管制的交岔路口，在紅燈亮起後仍越過停止線進入路口，就構成闖紅燈。",
  "rarity": 4,
  "remind": "現實中闖紅燈，橫向來車和正在過馬路的人都不會預期你出現。"
 },
 {
  "slug": "red-light-right-turn",
  "name": "紅燈右轉",
  "short": "紅燈右轉",
  "category": "signal",
  "categoryName": "號誌",
  "article": "第53條第2項",
  "fine": [
   600,
   1800
  ],
  "extra": "",
  "summary": "台灣路口除非設有「紅燈可右轉」的標誌或號誌，否則紅燈時一律不能右轉。",
  "rarity": 3,
  "remind": "紅燈右轉最容易撞上正在走斑馬線的行人。現實中請停在停止線前等綠燈。"
 },
 {
  "slug": "speeding",
  "name": "一般道路超速",
  "short": "超速",
  "category": "speed",
  "categoryName": "速度",
  "article": "第40條",
  "fine": [
   1200,
   2400
  ],
  "extra": "",
  "summary": "行車速度超過路段最高速限就可能受罰。符合第 43 條嚴重超速情形時，適用較重規定。",
  "rarity": 3,
  "remind": "車速越快，煞車距離越長；同樣的撞擊，行人的存活機會會大幅下降。"
 },
 {
  "slug": "severe-speeding",
  "name": "嚴重超速",
  "short": "嚴重超速",
  "category": "speed",
  "categoryName": "速度",
  "article": "第43條第1項第2款",
  "fine": [
   6000,
   36000
  ],
  "extra": "當場禁止駕駛，吊扣車輛牌照 6 個月。因而肇事另吊銷駕照",
  "summary": "行車速度比速限高出逾 40 公里時，適用第 43 條的加重處罰。",
  "rarity": 5,
  "remind": "超速逾 40 公里，任何突發狀況都來不及反應。現實中請放慢。"
 },
 {
  "slug": "pedestrian-yield",
  "name": "未停讓行人",
  "short": "未禮讓行人",
  "category": "pedestrian",
  "categoryName": "行人",
  "article": "第44條第2項",
  "fine": [
   1200,
   6000
  ],
  "extra": "應接受道路交通安全講習，當場舉發另依規定記點",
  "summary": "行近行人穿越道或其他依法可供行人穿越的交岔路口，有行人穿越時，駕駛人應暫停讓行人先通過。",
  "rarity": 4,
  "remind": "斑馬線上是行人的時間。現實中看到有人要過馬路，請先停下來。"
 },
 {
  "slug": "stop-sign",
  "name": "未依「停」標誌停車再開",
  "short": "未停車再開",
  "category": "marking",
  "categoryName": "標誌標線",
  "article": "第45條第1項第18款",
  "fine": [
   600,
   1800
  ],
  "extra": "",
  "summary": "路口有「停」字標誌或標線時，必須在停止線前完全停止、確認安全後才能起步，只減速滑過去也算違規。",
  "rarity": 3,
  "remind": "「停」就是要完全停下來，看清楚左右來車再走。"
 },
 {
  "slug": "wrong-way",
  "name": "逆向行駛",
  "short": "逆向",
  "category": "marking",
  "categoryName": "標誌標線",
  "article": "第45條第1項第1款",
  "fine": [
   600,
   1800
  ],
  "extra": "",
  "summary": "不依規定行駛方向，例如在單行道反方向行駛、或持續行駛在對向車道上。",
  "rarity": 3,
  "remind": "逆向時，對向來車不會預期你在那裡；迎面相撞的後果最嚴重。"
 },
 {
  "slug": "double-yellow",
  "name": "跨越雙黃線駛入來車道",
  "short": "跨越雙黃線",
  "category": "marking",
  "categoryName": "標誌標線",
  "article": "第45條第1項第3款",
  "fine": [
   600,
   1800
  ],
  "extra": "",
  "summary": "本頁說明跨越分向限制線、違規駛入來車道的情況。違規超車、迴轉或單純不遵守標線可能適用其他條款。",
  "rarity": 3,
  "remind": "雙黃線分隔兩個方向的車流，跨過去就等於開進對向車道。"
 },
 {
  "slug": "illegal-u-turn",
  "name": "違規迴轉",
  "short": "違規迴轉",
  "category": "marking",
  "categoryName": "標誌標線",
  "article": "第49條",
  "fine": [
   600,
   1800
  ],
  "extra": "",
  "summary": "在禁止迴轉的路段、劃有分向限制線的路段或其他不准迴轉的地點迴轉。",
  "rarity": 3,
  "remind": "在禁止迴轉的地方迴轉，後方與對向來車都可能撞上你。"
 },
 {
  "slug": "sidewalk-driving",
  "name": "行駛人行道",
  "short": "行駛人行道",
  "category": "pedestrian",
  "categoryName": "行人",
  "article": "第45條第1項第6款",
  "fine": [
   600,
   1800
  ],
  "extra": "",
  "summary": "人行道是行人專用空間，車輛開上人行道行駛屬於爭道行駛的違規。",
  "rarity": 3,
  "remind": "人行道是行人的空間，車子開上去，是把危險帶給最沒有保護的人。"
 },
 {
  "slug": "red-curb-parking",
  "name": "紅線停車",
  "short": "紅線停車",
  "category": "parking",
  "categoryName": "停車",
  "article": "第56條第1項第1款",
  "fine": [
   600,
   1200
  ],
  "extra": "可能被拖吊並負擔移置保管費",
  "summary": "在禁止臨時停車的紅線路段停車，適用第 56 條。若屬臨時停車，依第 55 條第 1 項第 3 款處 300 至 600 元。",
  "rarity": 3,
  "remind": "紅線常畫在路口、消防栓或公車站旁，停在那裡會擋住視線和救援。"
 },
 {
  "slug": "phone-while-driving",
  "name": "開車手持手機",
  "short": "手持手機",
  "category": "behavior",
  "categoryName": "駕駛行為",
  "article": "第31條之1第1項",
  "fine": [
   3000,
   3000
  ],
  "extra": "",
  "summary": "駕駛時以手持方式使用行動電話、電腦或其他相類功能裝置進行撥接、通話、數據通訊等，處固定罰鍰。",
  "rarity": 4,
  "remind": "低頭看手機兩秒，車子在市區已經開出二、三十公尺。現實中請放下手機。"
 },
 {
  "slug": "seatbelt",
  "name": "未繫安全帶",
  "short": "未繫安全帶",
  "category": "behavior",
  "categoryName": "駕駛行為",
  "article": "第31條第1項",
  "fine": [
   1500,
   1500
  ],
  "extra": "行駛高速公路處較高罰鍰",
  "summary": "一般道路上，自用小型車駕駛、前座或後座乘客未依規定繫安全帶，駕駛人可能受罰。營業車、特殊情況與高快速公路另有規定。",
  "rarity": 3,
  "remind": "安全帶是撞擊時把你留在座位上的那條線，前後座都要繫。"
 },
 {
  "slug": "no-turn-signal",
  "name": "轉彎未打方向燈",
  "short": "未打方向燈",
  "category": "behavior",
  "categoryName": "駕駛行為",
  "article": "第42條",
  "fine": [
   1200,
   3600
  ],
  "extra": "",
  "summary": "一般道路上轉彎或變換車道時，駕駛人應依規定使用方向燈，讓其他用路人知道行車方向。",
  "rarity": 4,
  "remind": "方向燈是你跟其他用路人說話的方式，轉彎、變換車道前都要先打。"
 },
 {
  "slug": "dangerous-driving",
  "name": "蛇行、甩尾等危險駕駛",
  "short": "危險駕駛",
  "category": "behavior",
  "categoryName": "駕駛行為",
  "article": "第43條第1項第1款",
  "fine": [
   6000,
   36000
  ],
  "extra": "當場禁止駕駛，吊扣車輛牌照 6 個月。因而肇事另吊銷駕照",
  "summary": "在道路上蛇行或以其他危險方式駕車，會危及周圍用路人。兩車以上共同違規或競駛另有加重規定。",
  "rarity": 5,
  "remind": "蛇行、甩尾在遊戲裡很帥，在現實中會傷到別人，也會被吊扣車牌。"
 },
 {
  "slug": "drunk-driving",
  "name": "汽車酒後駕車",
  "short": "酒駕",
  "category": "behavior",
  "categoryName": "駕駛行為",
  "article": "第35條第1項第1款",
  "fine": [
   36000,
   150000
  ],
  "extra": "車輛當場移置保管，通常吊扣駕照 1 至 2 年、車牌 2 年。累犯、載兒童或肇事等另有規定",
  "summary": "汽車駕駛人經測試酒精濃度超過規定標準，適用本條罰則。機車有不同的罰鍰範圍，另可能涉及刑事責任。",
  "rarity": 5,
  "remind": "喝酒不開車，開車不喝酒。現實中酒駕可能讓你失去自由，也讓別人失去生命。"
 },
 {
  "slug": "highway-speed",
  "name": "快速公路超速或低於最低速限",
  "short": "快速公路速限",
  "category": "highway",
  "categoryName": "快速公路",
  "article": "第33條第1項第1款",
  "fine": [
   3000,
   6000
  ],
  "extra": "",
  "summary": "在高速公路或快速公路上，超過最高速限或低於最低速限行駛，適用第33條，罰鍰高於一般道路。",
  "rarity": 4,
  "remind": "國道上最危險的是速差：太快會追撞別人，太慢也可能被追撞。"
 },
 {
  "slug": "highway-shoulder",
  "name": "違規行駛路肩",
  "short": "行駛路肩",
  "category": "highway",
  "categoryName": "快速公路",
  "article": "第33條第1項第9款",
  "fine": [
   3000,
   6000
  ],
  "extra": "",
  "summary": "路肩是給故障車與緊急車輛使用的，除開放路肩時段外，一般車輛不得行駛。",
  "rarity": 4,
  "remind": "路肩是故障車與救護車的通道，占用它可能耽誤救援。"
 },
 {
  "slug": "hit-and-run",
  "name": "肇事逃逸（無人傷亡）",
  "short": "肇事逃逸",
  "category": "accident",
  "categoryName": "事故與攔查",
  "article": "第62條第1項",
  "fine": [
   1000,
   3000
  ],
  "extra": "逃逸者吊扣駕照 1 至 3 個月",
  "summary": "無人傷亡的事故仍應依法處置，逃逸還會吊扣駕照。有人受傷或死亡時另有規定。",
  "rarity": 4,
  "remind": "發生事故請立即停車、報警、協助傷者；離開現場只會讓事情更嚴重。"
 },
 {
  "slug": "evading-police",
  "name": "拒絕停車受檢",
  "short": "拒絕停車",
  "category": "accident",
  "categoryName": "事故與攔查",
  "article": "第60條第1項",
  "fine": [
   10000,
   30000
  ],
  "extra": "吊扣駕照 6 個月，累犯或無照等情形另有規定",
  "summary": "本頁適用於駕車違規後，經執勤人員制止仍不聽制止或拒停受檢而逃逸的情形。",
  "rarity": 5,
  "remind": "遇到警察攔停，請靠邊停車配合；逃逸會讓自己和路人都陷入危險。"
 },
 {
  "slug": "scooter-box",
  "name": "汽車占用機車停等區",
  "short": "占用機車停等區",
  "category": "marking",
  "categoryName": "標誌標線",
  "article": "第60條第2項第3款",
  "fine": [
   900,
   1800
  ],
  "extra": "",
  "summary": "路口停止線前畫有「機車停等區」時，汽車必須停在後方的汽車停止線，不可以把車頭開進機車專用的停等格。",
  "rarity": 3,
  "remind": "機車停等區是機車族的安全空間，汽車請停在後方的停止線。"
 },
 {
  "slug": "ambulance-yield",
  "name": "未避讓救護車等緊急車輛",
  "short": "未讓救護車",
  "category": "accident",
  "categoryName": "事故與攔查",
  "article": "第45條第2項",
  "fine": [
   6000,
   30000
  ],
  "extra": "吊銷駕照並吊扣車輛牌照 6 個月。致人死傷另有加重處罰",
  "summary": "聽到消防車、救護車、警備車等緊急車輛的警號時，應立即減速靠邊避讓，讓出「生命通道」。",
  "rarity": 5,
  "remind": "聽到警笛請減速靠邊，讓出生命通道；車上的人可能正在跟時間賽跑。"
 },
 {
  "slug": "scooter-helmet",
  "name": "機車未依規定戴安全帽",
  "short": "未戴安全帽",
  "category": "scooter",
  "categoryName": "機車專區",
  "article": "第31條第6項",
  "fine": [
   500,
   500
  ],
  "extra": "",
  "summary": "騎士或後座乘客未按規定戴安全帽，受罰的是機車駕駛人。",
  "rarity": 3,
  "remind": "騎士和乘客都要戴好安全帽，扣緊頤帶再出發。"
 },
 {
  "slug": "scooter-phone",
  "name": "騎機車手持使用手機",
  "short": "騎車滑手機",
  "category": "scooter",
  "categoryName": "機車專區",
  "article": "第31條之1第2項",
  "fine": [
   1200,
   1200
  ],
  "extra": "",
  "summary": "機車行駛時，手持手機通話、收發訊息或操作其他同類裝置，妨礙行車安全，適用機車罰則。",
  "rarity": 3,
  "remind": "在合法安全處停妥車輛，再操作手機。"
 },
 {
  "slug": "scooter-highway",
  "name": "普通重型機車違規進入高速公路",
  "short": "機車上國道",
  "category": "scooter",
  "categoryName": "機車專區",
  "article": "第33條第4項",
  "fine": [
   3000,
   6000
  ],
  "extra": "",
  "summary": "依第 92 條，普通重型機車不能行駛高速公路。進入禁止通行的高速公路即可能受罰。",
  "rarity": 4,
  "remind": "普通重型機車請走平面道路，留意匝道前的禁行標誌。"
 },
 {
  "slug": "scooter-dui",
  "name": "機車酒後駕車",
  "short": "機車酒駕",
  "category": "scooter",
  "categoryName": "機車專區",
  "article": "第35條第1項第1款",
  "fine": [
   18000,
   120000
  ],
  "extra": "車輛當場移置保管，通常吊扣駕照 1 至 2 年、車牌 2 年。累犯、載兒童或肇事等另有規定",
  "summary": "機車駕駛人經測試酒精濃度超過規定標準，適用機車酒駕罰則，也可能涉及刑事責任。",
  "rarity": 5,
  "remind": "倒數只用於遊戲。酒後請改搭大眾運輸或計程車。"
 },
 {
  "slug": "no-headlights",
  "name": "夜間、雨天或隧道內未開頭燈",
  "short": "未開頭燈",
  "category": "behavior",
  "categoryName": "駕駛行為",
  "article": "第42條",
  "fine": [
   1200,
   3600
  ],
  "extra": "高速公路與快速公路（含國道隧道）依第 33 條第 1 項第 6 款，處 3,000 至 6,000 元",
  "summary": "夜間、行經隧道，或遇到濃霧、下雨、天色昏暗時，都應開亮頭燈。沒開燈，別人很難看見你的車。",
  "rarity": 4,
  "remind": "頭燈也是讓別人看見你。天黑、下雨或進隧道，先開燈再走。"
 },
 {
  "slug": "breath-test-refusal",
  "name": "拒絕酒測",
  "short": "拒絕酒測",
  "category": "accident",
  "categoryName": "事故與攔查",
  "article": "第35條第4項",
  "fine": [
   180000,
   180000
  ],
  "extra": "車輛當場移置保管，吊銷駕照且 3 年內不得重考，並吊扣車牌 2 年",
  "summary": "經過設有告示的酒測攔檢站不依指示停車，或停車後拒絕酒測，都適用第 35 條第 4 項。汽車和機車罰鍰相同。",
  "rarity": 5,
  "remind": "看到酒測告示，請減速停車、配合受檢。喝了酒就把車留在原地。"
 },
 {
  "slug": "following-distance",
  "name": "國道未保持安全距離",
  "short": "未保持車距",
  "category": "highway",
  "categoryName": "快速公路",
  "article": "第33條第1項第2款",
  "fine": [
   3000,
   6000
  ],
  "extra": "",
  "summary": "在高速公路或快速公路跟車太近，前車一煞車就來不及反應。正常天候下，小型車的最小車距是時速除以 2，單位為公尺。",
  "rarity": 4,
  "remind": "把時速除以 2，就是小型車至少要留的公尺數。雨天和夜間再拉遠一點。"
 },
 {
  "slug": "stop-line",
  "name": "紅燈越線停車",
  "short": "越線停車",
  "category": "marking",
  "categoryName": "標誌標線",
  "article": "第60條第2項第3款",
  "fine": [
   900,
   1800
  ],
  "extra": "",
  "summary": "紅燈停等時，車頭不能超過停止線。越線後停住，屬於不遵守標線。繼續開進路口，則可能依闖紅燈處罰。",
  "rarity": 3,
  "remind": "停止線後面留出來的，是行人過馬路的空間。車頭也請停在線後。"
 },
 {
  "slug": "highway-lane-change",
  "name": "國道變換車道未打方向燈",
  "short": "國道未打方向燈",
  "category": "highway",
  "categoryName": "快速公路",
  "article": "第33條第1項第4款",
  "fine": [
   3000,
   6000
  ],
  "extra": "",
  "summary": "在高速公路或快速公路變換車道，要先打方向燈，並亮到換完車道為止。沒打燈屬於未依規定變換車道。",
  "rarity": 4,
  "remind": "國道車速快，後車需要時間反應。先打燈、看清楚，再慢慢換車道。"
 },
 {
  "slug": "scooter-hook-turn",
  "name": "機車未依規定兩段式左轉",
  "short": "未兩段式左轉",
  "category": "scooter",
  "categoryName": "機車專區",
  "article": "第48條第1項第2款",
  "fine": [
   600,
   1800
  ],
  "extra": "",
  "summary": "路口設有兩段左轉標誌時，機車要先直行到待轉區，等橫向綠燈亮起再前進。直接左轉就可能受罰。",
  "rarity": 3,
  "remind": "看到兩段左轉標誌，請先直行到待轉區，等橫向綠燈再出發。"
 }
];
export const BY_SLUG = Object.fromEntries(VIOLATIONS.map(v => [v.slug, v]));
