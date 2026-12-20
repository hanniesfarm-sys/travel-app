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
const slip=`クレジット売上票\n加盟店名 サンプルホテルオオサカ\nMERCHANT 06-0000-0000\n端末番号 TERM No 00000-000-00000\nご利用日 DATE 2026/11/30 22:56:09\n会員番号 411111******1111 IC\n承認番号 APP CODE 0000000\n処理通番 TRAN No 0000000\n取引内容 伝票番号 有効期限\n売上 72901 XX/XX\n支払区分 取扱区分 商品区分\n一括 110 300\n金額 ¥1,120\nAMOUNT\nARC 00 ATC 00040 No.01\nAID A0000000031010`;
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

// v2.2: 전화번호·AI 결과 정리·구글맵 검색
eq('phone TEL line',C.findPhone('ラーメン一蘭 難波店\n大阪市中央区難波1-1-1\nTEL 06-6211-0000\nカード ****-****-****-1234'),'06-6211-0000');
eq('phone fullwidth',C.findPhone('電話：０７５－２２１－１２３４'),'075-221-1234');
eq('phone skip card/date',C.findPhone('2026-11-30 12:00\n承認番号 123-456-7890\nVISA 4111-1111-1111-1111'),'');
eq('phone no label',C.findPhone('ダイソー なんば店\n06-1234-5678'),'06-1234-5678');
const n=C.normalizeAiReceipt({store_name:'一蘭',branch:'難波店',store_name_ko:'이치란',address:'大阪市中央区',phone:'TEL 06-6211-0000',date:'2026-11-30',time:'21:05',total:'¥1,625',currency:'jpy'},0);
eq('ai norm',[n.local,n.ko,n.phone,n.total,n.currency,n.date,n.time],['一蘭 難波店','이치란','06-6211-0000',1625,'JPY','2026-11-30','21:05']);
const n2=C.normalizeAiReceipt({store_name:'X',date:'30/11/2026',time:'9:5',total:0,currency:'dollars'},0);
eq('ai norm invalid',[n2.date,n2.time,n2.total,n2.currency],['','',null,'']);
eq('ai yen',C.normalizeAiReceipt({currency:'yen'},0).currency,'JPY');
eq('ai norm branch dup',C.normalizeAiReceipt({store_name:'一蘭 難波店',branch:'難波店'},0).local,'一蘭 難波店');
eq('maps by name',C.mapsSearchUrl({local:'一蘭',addr:'大阪'},false),'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent('一蘭 大阪'));
eq('maps by phone',C.mapsSearchUrl({local:'一蘭',phone:'06-6211-0000'},true),'https://www.google.com/maps/search/?api=1&query=06-6211-0000');
eq('maps empty',C.mapsSearchUrl({},false),'');
/* v2.2.3: 실제 영수증 OCR 출력(年·月·日이 A/공백으로 깨짐) */
eq('ocr broken date',C.findDate('T9120001114999\n© 2026 11A30A 15:26   POS:001'),'2026-11-30');
eq('ocr broken date2',C.findDate('ご利用日 DATE2026 11 30 15:26:36'),'2026-11-30');
eq('no false date from reg no',C.findDate('登録番号 T9120001114999\nTEL:06-0000-0050'),null);
eq('no false date no time',C.findDate('2026 11A30A'),null);
eq('strict still ok',C.findDate('2026/11/30 15:26:36'),'2026-11-30');
const fs=require('fs');const swv=(fs.readFileSync(__dirname+'/../sw.js','utf8').match(/VERSION = '([^']+)'/)||[])[1];const shv=(fs.readFileSync(__dirname+'/../js/shell.js','utf8').match(/APP_VERSION = '([^']+)'/)||[])[1];
eq('sw/shell version match',swv&&swv===shv,true);

// v2.5.0: 장소 검색 순수 함수 18건 (가공 데이터)
eq('normQuery fullwidth+case',C.normalizeQuery('　ＡＢＣ　우동  '),'abc 우동');
eq('normQuery ja+ko',C.normalizeQuery('サンプル　카페  '),'サンプル 카페');
eq('gradeRank order',C.gradeRank('A+')>C.gradeRank('A')&&C.gradeRank('A')>C.gradeRank('B+')&&C.gradeRank('B+')>C.gradeRank('B'),true);
eq('gradeRank low+invalid',C.gradeRank('C')>C.gradeRank('U')&&C.gradeRank('U')>C.gradeRank('X'),true);

const mockPlaces=[
  {id:'T01',name:'샘플 우동',ko:'샘플 우동',local:'サンプルうどん',grade:'A+',region:'난바',type:'음식점',subtype:'우동',feat:'자가제면',addr:'大阪市',menu:'붓카케',tip:'점심 추천',status:'active',coordQuality:'verified',coord:[34.6648,135.5032],gmap:'https://maps.google.com/?q=T01'},
  {id:'T02',name:'샘플 카페',ko:'샘플 카페',local:'サンプルカフェ',grade:'A',region:'교토',type:'카페',feat:'말차',addr:'京都市',status:'active',coordQuality:'approx',coord:[35.0031,135.7752],gmap:'https://maps.google.com/?q=T02'},
  {id:'T03',name:'샘플 예비',ko:'샘플 예비',local:'予備店',grade:'B+',region:'난바',type:'음식점',feat:'예비',addr:'',status:'reserve',coordQuality:'none',gmap:'https://maps.google.com/?q=T03'},
  {id:'L0-T1',name:'샘플 간략',ko:'',local:'簡易店',grade:'B',region:'우메다',type:'주점',feat:'간략',addr:'',status:'brief',coordQuality:'none',gmap:'https://maps.google.com/?q=L0T1'}
];
eq('filter default excludes reserve',C.filterPlaces(mockPlaces).map(x=>x.id),['T01','T02','L0-T1']);
eq('filter includeReserve',C.filterPlaces(mockPlaces,{includeReserve:true}).map(x=>x.id),['T01','T02','T03','L0-T1']);
eq('filter excludeBrief',C.filterPlaces(mockPlaces,{includeBrief:false}).map(x=>x.id),['T01','T02']);
eq('filter multi-token AND',C.filterPlaces(mockPlaces,{q:'난바 우동'}).map(x=>x.id),['T01']);
eq('filter region+type+grade+verified',C.filterPlaces(mockPlaces,{region:'난바',type:'음식점',grade:'A+',verifiedOnly:true}).map(x=>x.id),['T01']);

eq('sort default',C.sortPlaces(mockPlaces,'default').map(x=>x.id),['T01','T02','L0-T1','T03']);
eq('sort grade',C.sortPlaces(mockPlaces,'grade').map(x=>x.id),['T01','T02','T03','L0-T1']);
eq('sort name',C.sortPlaces([mockPlaces[1],mockPlaces[0]],'name').map(x=>x.id),['T01','T02']);
eq('sort dist verified before approx/none',C.sortPlaces([mockPlaces[3],mockPlaces[1],mockPlaces[0]],'dist',[35.0,135.77]).map(x=>x.id),['T01','T02','L0-T1']);

const distKm=C.haversineKm(34.6648,135.5032,35.0031,135.7752);
eq('haversine namba-gion range',distKm>=42&&distKm<=48,true);
eq('haversine invalid null',C.haversineKm('34.6',135.5,35.0,135.7),null);

eq('placeMapUrl verified',C.placeMapUrl(mockPlaces[0]),'https://www.google.com/maps/dir/?api=1&destination=34.6648,135.5032');
eq('placeMapUrl approx blocked',C.placeMapUrl(mockPlaces[1]),'');
eq('placeMapUrl none blocked',C.placeMapUrl(mockPlaces[2]),'');
eq('placeToLedgerRef mapping',C.placeToLedgerRef(mockPlaces[0]),{src:'guide',gid:'T01',ko:'샘플 우동',local:'サンプルうどん',addr:'大阪市',url:'https://maps.google.com/?q=T01'});

process.exit(fail?1:0);
