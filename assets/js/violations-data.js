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
  "extra": "可能另記違規點數",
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
  "name": "超速（40 公里以內）",
  "short": "超速",
  "category": "speed",
  "categoryName": "速度",
  "article": "第40條",
  "fine": [
   1200,
   2400
  ],
  "extra": "",
  "summary": "在一般道路行駛速度超過該路段的最高速限，就構成超速；超過 40 公里以上會改依第43條加重處罰。",
  "rarity": 3,
  "remind": "車速越快，煞車距離越長；同樣的撞擊，行人的存活機會會大幅下降。"
 },
 {
  "slug": "severe-speeding",
  "name": "嚴重超速（超過 40 公里以上）",
  "short": "嚴重超速",
  "category": "speed",
  "categoryName": "速度",
  "article": "第43條第1項第2款",
  "fine": [
   6000,
   36000
  ],
  "extra": "吊扣駕駛執照，並須參加道路交通安全講習",
  "summary": "行車速度超過最高速限 40 公里以上屬於危險駕駛，罰鍰大幅提高並吊扣駕照。",
  "rarity": 5,
  "remind": "超速 40 公里以上，任何突發狀況都來不及反應。現實中請放慢。"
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
  "extra": "可能另記違規點數",
  "summary": "行人正在行人穿越道上通行時，汽車應暫停讓行人先通過；從行人身旁或前方鑽過去都會被罰。",
  "rarity": 4,
  "remind": "斑馬線上是行人的時間。現實中看到有人要過馬路，請先停下來。"
 },
 {
  "slug": "stop-sign",
  "name": "未依「停」標誌停車再開",
  "short": "未停車再開",
  "category": "marking",
  "categoryName": "標誌標線",
  "article": "第60條第2項第3款",
  "fine": [
   900,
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
  "name": "跨越雙黃線（分向限制線）",
  "short": "跨越雙黃線",
  "category": "marking",
  "categoryName": "標誌標線",
  "article": "第60條第2項第3款",
  "fine": [
   900,
   1800
  ],
  "extra": "",
  "summary": "雙黃實線是分向限制線，禁止車輛跨越或壓線行駛，包含超車與迴轉。",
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
  "article": "第45條第1項",
  "fine": [
   600,
   1800
  ],
  "extra": "",
  "summary": "人行道是行人專用空間，汽車開上人行道行駛屬於爭道行駛的違規。",
  "rarity": 3,
  "remind": "人行道是行人的空間，車子開上去，是把危險帶給最沒有保護的人。"
 },
 {
  "slug": "red-curb-parking",
  "name": "紅線停車",
  "short": "紅線停車",
  "category": "parking",
  "categoryName": "停車",
  "article": "第56條第1項",
  "fine": [
   600,
   1200
  ],
  "extra": "可能被拖吊並負擔移置保管費",
  "summary": "路邊劃紅線表示禁止臨時停車，在紅線旁停車（含暫停等人）都會被開罰。",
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
  "summary": "汽車行駛於道路上，駕駛人及乘客未依規定繫安全帶，處罰駕駛人。",
  "rarity": 3,
  "remind": "安全帶是撞擊時把你留在座位上的那條線，前後座都要繫。"
 },
 {
  "slug": "no-turn-signal",
  "name": "轉彎未打方向燈",
  "short": "未打方向燈",
  "category": "behavior",
  "categoryName": "駕駛行為",
  "article": "第48條第1項第2款",
  "fine": [
   600,
   1800
  ],
  "extra": "",
  "summary": "轉彎或變換車道前沒有使用方向燈，讓後方與對向用路人無法預期你的動作。",
  "rarity": 3,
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
  "extra": "吊扣駕駛執照，並須參加道路交通安全講習",
  "summary": "在道路上蛇行、甩尾或以其他危險方式駕車，罰鍰高並吊扣駕照，情節重大可能涉及刑責。",
  "rarity": 5,
  "remind": "蛇行、甩尾在遊戲裡很帥，在現實中會傷到別人，也會被吊扣駕照。"
 },
 {
  "slug": "drunk-driving",
  "name": "酒後駕車",
  "short": "酒駕",
  "category": "behavior",
  "categoryName": "駕駛行為",
  "article": "第35條第1項",
  "fine": [
   30000,
   120000
  ],
  "extra": "吊扣駕駛執照、移置保管車輛、須參加講習；超過刑法標準另涉公共危險罪",
  "summary": "吐氣酒精濃度達每公升 0.15 毫克以上即違規；0.25 毫克以上另涉刑法公共危險罪。",
  "rarity": 5,
  "remind": "喝酒不開車，開車不喝酒。現實中酒駕可能讓你失去自由，也讓別人失去生命。"
 },
 {
  "slug": "highway-speed",
  "name": "快速公路超速或低於最低速限",
  "short": "快速公路速限",
  "category": "highway",
  "categoryName": "快速公路",
  "article": "第33條第1項",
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
  "article": "第33條第1項",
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
  "extra": "吊扣駕駛執照",
  "summary": "發生交通事故後，應立即停車處置並報警；無人傷亡的擦撞未停車處理就離開，也屬肇事逃逸。",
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
  "extra": "吊扣駕駛執照",
  "summary": "員警依法攔停時，駕駛人應停車接受稽查；不服攔停加速逃逸，罰鍰高並吊扣駕照。",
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
   3600,
   3600
  ],
  "extra": "另有吊扣或吊銷駕駛執照等處分，以最新條文為準",
  "summary": "聽到消防車、救護車、警備車等緊急車輛的警號時，應立即減速靠邊避讓，讓出「生命通道」。",
  "rarity": 4,
  "remind": "聽到警笛請減速靠邊，讓出生命通道；車上的人可能正在跟時間賽跑。"
 }
];
export const BY_SLUG = Object.fromEntries(VIOLATIONS.map(v => [v.slug, v]));
