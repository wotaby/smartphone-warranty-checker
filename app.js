/* BL-046 スマホ補償・修理 4ルート損益分岐点チェッカー (参考目安・client-side only) */
(function (root) {
  'use strict';
  var KEY = 'bl046_warranty_checker_v1';
  var AS_OF = '参考目安（2026年12月時点）';
  var PRESETS = {
    iphone_std: { label: 'iPhone スタンダード', price: 130000, acMonthly: 1540, acTheftMonthly: 1740, screenRepair: 64800, otherRepair: 87800 },
    iphone_pro: { label: 'iPhone Pro', price: 190000, acMonthly: 1740, acTheftMonthly: 1940, screenRepair: 64800, otherRepair: 87800 },
    android_high: { label: 'Android ハイエンド', price: 120000, acMonthly: 0, acTheftMonthly: 0, screenRepair: 40000, otherRepair: 60000 },
    android_mid: { label: 'Android ミドルレンジ', price: 50000, acMonthly: 0, acTheftMonthly: 0, screenRepair: 20000, otherRepair: 30000 }
  };
  var DEFAULTS = {
    category: 'iphone_std', months: 24, scenario: 'screen1', acTheftPlan: false,
    acScreenDeductible: 3700, acOtherDeductible: 12900, acTheftDeductible: 12900,
    carrierMonthly: 1590, carrierDeductible: 5500, carrierIcloud: false,
    mobileMonthly: 700, mobileTheftCap: 37500, mobileAnnualCap: 150000,
    hasCardInsurance: false, usesDocomo: false, returnProgram: false, deviceUpdated: true
  };
  function num(v, d) { var n = Number(v); if (v === '' || v === null || v === undefined || !isFinite(n)) return d; return n < 0 ? 0 : Math.floor(n); }
  var SCEN = { none: { screen: 0, other: 0, theft: 0 }, screen1: { screen: 1, other: 0, theft: 0 }, screen2: { screen: 2, other: 0, theft: 0 },
    other1: { screen: 0, other: 1, theft: 0 }, theft1: { screen: 0, other: 0, theft: 1 } };
  function evaluate(input) {
    input = input || {};
    var warnings = [], alerts = [];
    var cat = PRESETS[input.category] ? input.category : DEFAULTS.category;
    var P = PRESETS[cat];
    var isIphone = cat.indexOf('iphone') === 0;
    function pick(k, d) { return input[k] === undefined || input[k] === '' ? d : num(input[k], d); }
    var price = pick('price', P.price);
    var rawMonths = Number(input.months === undefined || input.months === '' ? DEFAULTS.months : input.months);
    var months = (!isFinite(rawMonths) || rawMonths < 1) ? 1 : Math.floor(rawMonths);
    if (!isFinite(rawMonths) || rawMonths < 1) warnings.push('利用期間が1ヶ月未満/不正のため1ヶ月に補正しました。');
    var years = Math.ceil(months / 12);
    var scen = SCEN[input.scenario] || SCEN[DEFAULTS.scenario];
    var theftPlan = !!input.acTheftPlan || scen.theft > 0 && input.acTheftPlan !== false && input.autoTheft === true;
    var acMonthly = pick('acMonthly', P.acMonthly), acTheftMonthly = pick('acTheftMonthly', P.acTheftMonthly);
    var acM = theftPlan ? acTheftMonthly : acMonthly;
    var screenRepair = pick('screenRepair', P.screenRepair), otherRepair = pick('otherRepair', P.otherRepair);
    var acS = pick('acScreenDeductible', DEFAULTS.acScreenDeductible), acO = pick('acOtherDeductible', DEFAULTS.acOtherDeductible), acT = pick('acTheftDeductible', DEFAULTS.acTheftDeductible);
    var carM = pick('carrierMonthly', DEFAULTS.carrierMonthly), carD = pick('carrierDeductible', DEFAULTS.carrierDeductible);
    var mobM = pick('mobileMonthly', DEFAULTS.mobileMonthly), mobCap = pick('mobileTheftCap', DEFAULTS.mobileTheftCap), mobAnnual = pick('mobileAnnualCap', DEFAULTS.mobileAnnualCap);
    var events = scen.screen + scen.other + scen.theft;
    var repairTotal = scen.screen * screenRepair + scen.other * otherRepair;

    var routes = {};
    // AppleCare+
    var acPrem = acM * months;
    if (!isIphone) routes.applecare = { name: 'AppleCare+', eligible: false, reason: 'iPhone のみ対象', total: null };
    else {
      var acOut = scen.screen * acS + scen.other * acO + (scen.theft ? (theftPlan ? acT : price) : 0);
      routes.applecare = { name: 'AppleCare+', eligible: true, premium: acPrem, outOfPocket: acOut, total: acPrem + acOut, fixedLoss: acPrem };
      if (scen.theft && !theftPlan) warnings.push('AppleCare+ 盗難・紛失プラン未加入のため盗難は補償外(端末価格を全額計上)。');
    }
    // キャリア補償
    var carPrem = carM * months, carOut = events * carD;
    var carTotal = carPrem + carOut, icl = 0;
    if (input.carrierIcloud) { icl = 150 * months; carTotal -= icl; alerts.push('キャリア補償: iCloud+ 50GB相当(月150円×' + months + 'ヶ月=' + icl.toLocaleString('ja-JP') + '円)を差し引いても実質' + carTotal.toLocaleString('ja-JP') + '円です。'); }
    routes.carrier = { name: 'キャリア補償', eligible: true, premium: carPrem, outOfPocket: carOut, total: carTotal, fixedLoss: carPrem - icl };
    // モバイル保険
    var mobPrem = mobM * months;
    var mobRepairExcess = Math.max(0, repairTotal - mobAnnual * years);
    var mobTheft = scen.theft ? Math.max(0, price - mobCap) : 0;
    routes.mobile = { name: 'モバイル保険', eligible: true, premium: mobPrem, outOfPocket: mobRepairExcess + mobTheft, total: mobPrem + mobRepairExcess + mobTheft, fixedLoss: mobPrem };
    // 無保険
    var noneOut = repairTotal + (scen.theft ? price : 0);
    routes.none = { name: '無保険', eligible: true, premium: 0, outOfPocket: noneOut, total: noneOut, fixedLoss: 0 };

    var best = null;
    Object.keys(routes).forEach(function (k) { if (routes[k].eligible && (best === null || routes[k].total < routes[best].total)) best = k; });
    routes[best].cheapest = true;

    // 損益分岐点(画面割れ回数) vs 無保険
    var breakeven = {};
    [['applecare', acPrem, acS], ['carrier', carPrem - icl, carD], ['mobile', mobPrem, 0]].forEach(function (a) {
      if (!routes[a[0]].eligible) return;
      var gain = screenRepair - a[2];
      breakeven[a[0]] = gain <= 0 ? null : Math.floor(Math.max(0, a[1]) / gain) + 1;
    });
    var mobVsAc = routes.applecare.eligible ? routes.applecare.total - routes.mobile.total : null;

    // アラート
    if (input.hasCardInsurance) alerts.push('クレカ付帯スマホ保険との二重加入の可能性があります。カード規約の免責額・年間上限・対象条件(支払方法)を確認してください。');
    if (input.usesDocomo) alerts.push('ドコモ利用: 2026年12月16日に smartあんしん補償の料金改定・新コース追加。機種変更後に補償対象端末が旧機種のままになっていないかマイページで確認してください。');
    if (input.returnProgram) alerts.push('2年返却プログラム利用予定: 返却後も補償だけ解約し忘れると月額が課金され続けます(補償ゾンビ課金)。');
    if (input.deviceUpdated === false) alerts.push('補償対象端末が現在の端末に更新されていない可能性があります。キャリアマイページで確認してください。');
    if (scen.theft || price > mobCap && input.scenario === 'theft1') alerts.push('モバイル保険: 盗難・修理不能(全損)時の補償上限は主端末1回あたり' + mobCap.toLocaleString('ja-JP') + '円までです。');
    if (best === 'none') alerts.push('無保険が最安: 強化ガラスフィルム＋耐衝撃ケース(約3,000円)での事前自衛がおすすめです。');
    if (scen.screen + scen.other + scen.theft === 0) {
      if (routes.applecare.eligible) alerts.push('故障0回の場合、AppleCare+ は' + acPrem.toLocaleString('ja-JP') + '円の固定費損失になります。');
    }

    var checklist = [
      '□ キャリアのマイページで補償オプションの加入有無・月額・対象端末を確認する',
      '□ AppleCare+ は購入後30日以内に加入が必要(期限を確認)',
      '□ モバイル保険は新規取得から1年以内(または有償補償加入中)が加入条件',
      '□ クレジットカード付帯のスマホ補償の有無・免責額・年間上限を確認する',
      '□ 2年返却プログラム返却後・SIMフリー移行後に不要な補償を解約する',
      '□ ドコモ利用者は2026/12/16の料金改定内容と対象端末の更新状況を確認する',
      '※ 金額はすべて' + AS_OF + 'です。公式の見積り・契約内容で上書きしてください。'
    ].join('\n');

    return { months: months, price: price, routes: routes, cheapest: best, savingsVsNone: routes.none.total - routes[best].total,
      mobileVsAppleCare: mobVsAc, breakeven: breakeven, alerts: alerts, warnings: warnings, checklist: checklist, badge: AS_OF,
      disclaimer: '本ツールの金額はすべて' + AS_OF + 'です。機種・契約時期により変動します。最終判断は各社公式情報で確認してください。' };
  }
  var api = { evaluate: evaluate, PRESETS: PRESETS, DEFAULTS: DEFAULTS, KEY: KEY };
  root.BL046 = api;
  if (typeof module !== 'undefined') module.exports = api;
  if (typeof document === 'undefined') return;

  var $ = function (id) { return document.getElementById(id); };
  var IDS = ['category', 'price', 'months', 'acMonthly', 'acTheftMonthly', 'acScreenDeductible', 'acOtherDeductible', 'acTheftDeductible', 'carrierMonthly', 'carrierDeductible', 'mobileMonthly', 'screenRepair', 'otherRepair', 'scenario'];
  var CHECKS = ['acTheftPlan', 'carrierIcloud', 'hasCardInsurance', 'usesDocomo', 'returnProgram', 'deviceUpdated'];
  function read() { var o = {}; IDS.forEach(function (i) { o[i] = $(i).value; }); CHECKS.forEach(function (i) { o[i] = $(i).checked; }); return o; }
  function yen(n) { return n.toLocaleString('ja-JP') + '円'; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function applyPreset() {
    var p = PRESETS[$('category').value]; if (!p) return;
    $('price').value = p.price; $('acMonthly').value = p.acMonthly; $('acTheftMonthly').value = p.acTheftMonthly;
    $('screenRepair').value = p.screenRepair; $('otherRepair').value = p.otherRepair;
  }
  function render() {
    var inp = read();
    try { localStorage.setItem(KEY, JSON.stringify(inp)); } catch (e) {}
    var res = evaluate(inp), h = '';
    ['applecare', 'carrier', 'mobile', 'none'].forEach(function (k) {
      var r = res.routes[k];
      h += '<div class="card' + (r.cheapest ? ' best' : '') + (r.eligible ? '' : ' ng') + '"><h3>' + esc(r.name) +
        (r.cheapest ? ' <span class="badge best">最安</span>' : '') + ' <span class="badge est">' + esc(res.badge) + '</span></h3>';
      h += r.eligible ? '<p>実質総コスト: <strong>' + yen(r.total) + '</strong>(保険料 ' + yen(r.premium) + ' + 自己負担等 ' + yen(r.outOfPocket) + ')</p>' : '<p>' + esc(r.reason) + '</p>';
      if (res.breakeven[k] !== undefined) h += '<p class="sub">無保険より得になるのは画面割れ ' + (res.breakeven[k] === null ? '何回でも不利' : res.breakeven[k] + '回以上') + '</p>';
      h += '</div>';
    });
    if (res.mobileVsAppleCare !== null) h += '<p class="sub">モバイル保険は AppleCare+ より ' + yen(Math.abs(res.mobileVsAppleCare)) + (res.mobileVsAppleCare >= 0 ? ' お得' : ' 割高') + '(盗難・全損時は主端末上限あり)</p>';
    res.alerts.forEach(function (a) { h += '<div class="alert">' + esc(a) + '</div>'; });
    res.warnings.forEach(function (a) { h += '<div class="warn">' + esc(a) + '</div>'; });
    h += '<pre id="checklistText" class="checklist">' + esc(res.checklist) + '</pre><button type="button" id="copyBtn">チェックリストをコピー</button> <span id="copyMsg"></span>';
    h += '<p class="disc">' + esc(res.disclaimer) + '</p>';
    $('result').innerHTML = h;
    $('copyBtn').addEventListener('click', function () {
      function done(ok) { $('copyMsg').textContent = ok ? 'コピーしました' : 'コピーできませんでした'; }
      try { navigator.clipboard.writeText(res.checklist).then(function () { done(true); }, function () { done(false); }); } catch (e) { done(false); }
    });
  }
  document.addEventListener('DOMContentLoaded', function () {
    applyPreset();
    try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) Object.keys(s).forEach(function (k) {
      var el = $(k); if (!el) return; if (el.type === 'checkbox') el.checked = !!s[k]; else el.value = s[k]; }); } catch (e) {}
    $('category').addEventListener('change', function () { applyPreset(); render(); });
    Array.prototype.forEach.call(document.querySelectorAll('input,select'), function (el) { el.addEventListener('input', render); el.addEventListener('change', render); });
    render();
  });
})(typeof window !== 'undefined' ? window : globalThis);
