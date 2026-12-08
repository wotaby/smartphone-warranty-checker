const { evaluate: e } = require('../app.js');
const out = []; const chk = (n, c) => out.push([n, !!c]);
const R = (r, k) => r.routes[k];
// T01 故障0回・24ヶ月
let r = e({ category: 'iphone_std', months: 24, scenario: 'none', acMonthly: 1540, mobileMonthly: 700 });
chk('T01 totals', R(r,'applecare').total===36960 && R(r,'mobile').total===16800 && R(r,'none').total===0 && r.cheapest==='none');
chk('T01 fixed-loss alert', r.alerts.some(a=>a.includes('36,960')));
// T02 画面割れ1回 64,800
r = e({ category: 'iphone_std', months: 24, scenario: 'screen1', acMonthly: 1540, screenRepair: 64800 });
chk('T02 totals', R(r,'applecare').total===40660 && R(r,'mobile').total===16800 && R(r,'none').total===64800 && r.cheapest==='mobile' && r.savingsVsNone===48000);
// T03 盗難・全損 150,000
r = e({ category: 'iphone_std', months: 24, scenario: 'theft1', price: 150000, acTheftPlan: true, acTheftMonthly: 1740, carrierMonthly: 3500 });
chk('T03 totals', R(r,'applecare').total===54660 && R(r,'mobile').total===129300 && R(r,'none').total===150000 && r.cheapest==='applecare');
chk('T03 theft cap alert', r.alerts.some(a=>a.includes('37,500')));
// T04 キャリア2,450 + 画面1回3,700 + iCloud+
r = e({ category: 'iphone_std', months: 24, scenario: 'screen1', carrierMonthly: 2450, carrierDeductible: 3700, carrierIcloud: true });
chk('T04 carrier', R(r,'carrier').total===58900 && r.alerts.some(a=>a.includes('58,900')));
r = e({ category: 'iphone_std', months: 24, scenario: 'screen1', carrierMonthly: 2450, carrierDeductible: 3700 });
chk('T04 carrier w/o icloud', R(r,'carrier').total===62500);
// T05 クレカ重複
r = e({ hasCardInsurance: true });
chk('T05', r.alerts.some(a=>a.includes('二重加入')));
r = e({}); chk('T05 off', !r.alerts.some(a=>a.includes('二重加入')));
// T06 ガード
r = e({ months: 0, scenario: 'none' });
chk('T06 months 0', r.months===1 && R(r,'mobile').total===700 && r.warnings.length>0);
r = e({ months: -5, price: -100, carrierMonthly: -1, scenario: 'screen1' });
chk('T06 negatives', r.months===1 && r.price===0 && R(r,'carrier').premium===0);
r = e({ months: 'abc', price: 'x' });
chk('T06 NaN', Object.values(r.routes).every(x=>!x.eligible || Number.isFinite(x.total)));
r = e(undefined); chk('E undefined', !!r.routes);
// 損益分岐点
r = e({ months: 24, scenario: 'screen1', acMonthly: 1540, screenRepair: 64800 });
chk('breakeven AC+ (36960/(64800-3700)=0.6 -> 1回)', r.breakeven.applecare===1 && r.breakeven.mobile===1);
r = e({ months: 36, scenario: 'screen1', acMonthly: 1540, screenRepair: 3000 });
chk('breakeven never when repair<=deductible', r.breakeven.applecare===null);
// Android: AppleCare+ 対象外
r = e({ category: 'android_mid', scenario: 'screen1' });
chk('android no applecare', !R(r,'applecare').eligible && r.cheapest!=='applecare' && r.mobileVsAppleCare===null);
// 旧端末ズレ・docomo・返却プログラム
r = e({ usesDocomo: true, returnProgram: true, deviceUpdated: false });
chk('docomo/zombie/update alerts', r.alerts.some(a=>a.includes('12月16日')) && r.alerts.some(a=>a.includes('ゾンビ')) && r.alerts.some(a=>a.includes('更新されていない')));
// 無保険最安時の自衛アラート
r = e({ scenario: 'none' });
chk('self-defense alert', r.cheapest==='none' && r.alerts.some(a=>a.includes('3,000円')));
// 年間上限超過
r = e({ months: 12, scenario: 'screen2', screenRepair: 100000 });
chk('mobile annual cap excess', R(r,'mobile').outOfPocket===50000);
// 参考目安バッジ・チェックリスト
chk('badge+checklist', r.badge.includes('参考目安（2026年12月時点）') && r.checklist.includes('30日以内'));
// 手動上書き
r = e({ scenario: 'none', months: 12, mobileMonthly: 500 });
chk('override', R(r,'mobile').total===6000);
const ng = out.filter(x=>!x[1]);
out.forEach(x=>console.log((x[1]?'PASS ':'FAIL ')+x[0]));
console.log('CHECKS ' + out.length + ' FAILED ' + ng.length);
process.exit(ng.length?1:0);
