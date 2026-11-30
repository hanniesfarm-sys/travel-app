const C=require('../js/core.js');
let fail=0;function eq(n,a,b){const ok=JSON.stringify(a)===JSON.stringify(b);if(!ok)fail++;console.log(ok?'PASS':'FAIL',n,ok?'':JSON.stringify(a)+' != '+JSON.stringify(b));}
eq('expr',C.evalExpr('1200+850×2'),2900);
eq('fullwidth paren',C.evalExpr('（１００＋５０）×２'),300);
eq('bad',Number.isNaN(C.evalExpr('alert(1)')),true);
const r1=`ラーメン一蘭 難波店\n2026年11月29日 21:34\nラーメン ¥1,280\n替玉 ¥210\n小計 ¥1,490\n消費税(10%) ¥135\n合計 ¥1,625\nお預り ¥2,000\nお釣り ¥375`;
const p1=C.parseReceipt(r1,{decimals:0});
eq('jp total',p1.best,1625);eq('jp date',p1.date,'2026-11-29');eq('jp time',p1.time,'21:34');
eq('usd',C.parseReceipt('CAFE\nSubtotal 7.75\nTax 0.62\nTOTAL 8.37\nCash 10.00',{decimals:2}).best,8.37);
eq('kr',C.parseReceipt('합계 12,300원\n받은금액 20,000\n거스름 7,700',{decimals:0}).best,12300);
eq('split ko+jp',C.splitPlaceName('[A] 돈카츠 야스시로 (康四郎) (とんかつ 康四郎)'),{ko:'돈카츠 야스시로',local:'とんかつ 康四郎'});
eq('split jp only',C.splitPlaceName('[B] 馳走 うお佐'),{ko:'',local:'馳走 うお佐'});
eq('split ko only',C.splitPlaceName('스시로 난바점'),{ko:'스시로 난바점',local:''});
// share formats (assumed)
let s=C.parseShare('','一蘭 道頓堀店本館\n〒542-0071 大阪府大阪市中央区道頓堀１丁目４−１６\nhttps://maps.app.goo.gl/abc123','');
eq('share name',s.name,'一蘭 道頓堀店本館');eq('share local',s.local,'一蘭 道頓堀店本館');
eq('share addr',s.address.startsWith('〒542-0071'),true);eq('share url',s.url,'https://maps.app.goo.gl/abc123');
s=C.parseShare('Ichiran Dotonbori','https://maps.app.goo.gl/xyz','');
eq('share title+url',[s.name,s.url],['Ichiran Dotonbori','https://maps.app.goo.gl/xyz']);
s=C.parseShare('','https://maps.app.goo.gl/only','');
eq('share url only',[s.name,s.url],['','https://maps.app.goo.gl/only']);
s=C.parseShare('','이치란 도톤보리점\n일본 〒542-0071 Osaka, Chuo Ward, Dotonbori, 1-chōme−4−16\nhttps://maps.app.goo.gl/k','');
eq('share ko',[s.ko,s.name],['이치란 도톤보리점','이치란 도톤보리점']);eq('share addr2',s.address.indexOf('Osaka')>0,true);
// days
eq('eff normal',C.effectiveDate('2026-11-29','21:00',4),'2026-11-29');
eq('eff late night',C.effectiveDate('2026-11-30','01:30',4),'2026-11-29');
eq('eff month boundary',C.effectiveDate('2026-12-01','03:59',4),'2026-11-30');
eq('eff cutoff 0',C.effectiveDate('2026-11-30','01:30',0),'2026-11-30');
eq('eff no time',C.effectiveDate('2026-11-30','',4),'2026-11-30');
eq('day1',C.dayNumber('2026-11-27','2026-11-27'),1);
eq('day4',C.dayNumber('2026-11-30','2026-11-27'),4);
eq('before',C.dayNumber('2026-11-26','2026-11-27'),0);
const ag=C.aggregate([{cur:'JPY',amount:1000,cat:'a'},{cur:'USD',amount:1,cat:'a'}],e=>e.cur==='JPY'?9:null,{cat:e=>e.cat});
eq('agg',[ag.total,ag.missing,ag.groups.cat.a],[9000,1,9000]);
eq('csv',C.toCSV([['a','b,c','d"e']]),'a,"b,c","d""e"');

// 카드 매출표(クレジット売上票): 번호·코드가 많아도 金額만 읽어야 함
const slip=`クレジット売上票\n加盟店名 スイスホテルナンカイオオサカ\nMERCHANT 06-6646-1111\n端末番号 TERM No 71111-620-37999\nご利用日 DATE 2026/11/30 22:56:09\n会員番号 464960******5800 IC\n承認番号 APP CODE 0243184\n処理通番 TRAN No 0164706\n取引内容 伝票番号 有効期限\n売上 72901 XX/XX\n支払区分 取扱区分 商品区分\n一括 110 300\n金額 ¥1,120\nAMOUNT\nARC 00 ATC 00040 No.01\nAID A0000000031010`;
eq('slip ideal',C.parseReceipt(slip,{decimals:0}).best,1120);
eq('slip spaced thousands',C.parseReceipt(slip.replace('¥1,120','¥1, 120'),{decimals:0}).best,1120);
eq('slip yen misread Y',C.parseReceipt(slip.replace('¥1,120','Y1,120'),{decimals:0}).best,1120);
eq('slip no yen sign',C.parseReceipt(slip.replace('¥1,120','1,120'),{decimals:0}).best,1120);
eq('slip date/time',[C.parseReceipt(slip,{decimals:0}).date,C.parseReceipt(slip,{decimals:0}).time],['2026-11-30','22:56']);
eq('azukari not total',C.parseReceipt('お預り金額 ¥2,000\n金額 ¥1,625\nお釣り ¥375',{decimals:0}).best,1625);
// 합계 확신 여부: 키워드/¥ 없는 번호만 있으면 자동 입력하지 않는다
eq('confident yes',C.parseReceipt('金額 ¥1,120\n売上 72901',{decimals:0}).confident,true);
eq('confident no (번호만)',C.parseReceipt('売上 72901\n一括 110 300\n71L-620',{decimals:0}).confident,false);
eq('confident no (빈 텍스트)',C.parseReceipt('',{decimals:0}).confident,false);
// 사진 전처리: 어두운 배경 위 밝은 종이 → 종이 영역, 전체가 밝거나 종이가 없으면 null
(function(){
  var W=200,H=300,g=new Uint8Array(W*H).fill(90);
  for(var y=60;y<260;y++)for(var x=70;x<150;x++)g[y*W+x]=220;
  var b=C.paperBox(g,W,H);
  eq('paperBox found',!!b&&b.x<=70&&b.y<=60&&b.x+b.w>=150&&b.y+b.h>=260&&b.w<W&&b.h<H,true);
  eq('paperBox all bright',C.paperBox(new Uint8Array(W*H).fill(220),W,H),null);
  eq('otsu splits',(function(t){return t>=90&&t<220;})(C.otsuThreshold(g)),true);
})();
process.exit(fail?1:0);
