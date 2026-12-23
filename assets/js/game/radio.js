// 晴空廣播：HUD 底部跑馬燈的搞笑台詞與交通小常識

export function radioLine(s, ctx = {}) {
  const fmt = (n) => n.toLocaleString('zh-TW');
  const lines = [
    `晴空市財政局感謝各位駕駛，本市今年道路修繕經費有一部分來自「你」。`,
    `交通小常識：民眾檢舉限法定項目，應在行為終了日起 7 日內提出。`,
    `氣象快報：今日晴，局部地區有罰單。降單機率 ${Math.min(99, 30 + s.tickets * 3)}%。`,
    `路況報導：國道1號晴空環線車流順暢，最低速限也是速限喔。`,
    `交通小常識：1 年內違規記點每達 12 點，吊扣駕照 2 個月。`,
    `點播時間：一位不願具名的駕駛點播〈給愛麗絲〉，送給全城的垃圾車。`,
    `交通小常識：救護車鳴笛時要讓出通道，這不是禮貌，是法律。`,
    `市長談話：斑馬線上的行人不是 NPC。好吧在這裡是，但你懂我的意思。`,
    `交通小常識：台灣紅燈不能右轉，除非有允許的標誌或箭頭燈號。`,
    `交通小常識：看到「機慢車兩段左轉」標誌，機車請先直行，到右前方待轉。`,
    `交通小常識：拒絕酒測罰 18 萬元，還會移置保管車輛、吊銷駕照。`,
    `交通小常識：小型車在高速公路，車距至少保持時速的一半。時速 100 公里就是 50 公尺。`,
    `交通小常識：停等紅燈時，車頭過了停止線就算越線，還沒到路口中央也一樣。`,
  ];
  if (s.tickets > 0) lines.push(`快訊：一名駕駛今日累計罰鍰達 NT$ ${fmt(s.total)}，市府考慮為這位駕駛立銅像。`);
  if (s.tickets > 10) lines.push(`熱門話題：交通隊表示「那台車又來了」，目前已成立專案小組。`);
  if (ctx.clean > 1) lines.push(`即時：本市出現連續守法 ${ctx.clean.toFixed(1)} 公里的模範駕駛，警察們都很閒。`);
  if (ctx.wet) lines.push(`雨天路況：路面濕滑，煞車距離變長。放慢車速，記得開頭燈。`);
  if (ctx.night) lines.push(`深夜電台：夜晚記得開大燈，你看得到別人，別人也看得到你……的違規。`, `夜間勤務：今晚市區設有酒測攔檢站，看到告示請減速，停進黃框受檢。`);
  // 廣告時間：晴空市的鄰居 SecTools.tw（約三成的機會插播；深夜換成宵夜，酒駕情境推計程車）
  if (Math.random() < 0.3) {
    const ads = [
      `廣告時間：「停好停滿」挑戰台灣地獄車位，倒車入庫你敢來嗎？car.sectools.tw`,
      `廣告時間：開膩了車？去當一回火車司機，花東線、阿里山都能開。train.sectools.tw`,
      `廣告時間：「資安航空」從桃園起飛，降落成田、關西或那霸。airplane.sectools.tw`,
      `廣告時間：加油前先看「台灣油價預測」，下週漲還是跌一目了然。oil-price.sectools.tw`,
      `廣告時間：喝酒不開車。叫計程車前，先用「計程車跳表估算」算算車資。taxi.sectools.tw`,
      `廣告時間：颱風要來了？「颱風假機率計算器」幫你估明天放不放假。typhoon.sectools.tw`,
      `廣告時間：下一個連假還有幾天？請最少假、休最長假的攻略在這。taiwan-holiday-countdown.sectools.tw`,
      `廣告時間：聽到〈少女的祈禱〉才衝下樓？台北、新北都有「垃圾車倒數」。tpe-trash-countdown.sectools.tw`,
      `廣告時間：密碼也要守法。查查你的密碼有沒有外洩：password.sectools.tw`,
      `本節目由 SecTools.tw 贊助播出。按 Tab 打開選單，「設定與更多」裡還有好多作品。`,
    ];
    if (ctx.night) ads.push(`深夜廣告：凌晨四點肚子餓？「半夜四點牛肉麵」顧火、撈麵、擺料。beef-noodle-4am.sectools.tw`);
    if (ctx.drunk) return ads[4];
    return ads[Math.floor(Math.random() * ads.length)];
  }
  return lines[Math.floor(Math.random() * lines.length)];
}
