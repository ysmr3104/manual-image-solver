//============================================================================
// test_wcs_fit.js - WCSFitter の当てはめを、真値のある合成データで検査する
//
// 実行方法: node tests/javascript/test_wcs_fit.js
//
// 3.1.2 までの当てはめは、星が画像の中心から片側に寄ると収束せず、誤差のない
// データでも数度ずれた。**星の位置の残差ではなく、星と別の格子点の位置**を
// 真値と比べる。星の配置は、中心を挟むものと、片側に寄るものの両方を使う。
//============================================================================

var path = require("path");
var m = require(path.join(__dirname, "../../javascript/wcs_math.js"));

var passed = 0, failed = 0;
function check(cond, msg) {
   if (cond) passed++;
   else { failed++; console.log("  FAIL: " + msg); }
}

var W = 800, H = 600;

// ピクセル -> 投影面（線形） -> 天球、を厳密な式で作る。東が左
function makeTruth(proj, crval, scale, rotDeg) {
   var cx = (W - 1) / 2, cy = (H - 1) / 2, th = rotDeg * Math.PI / 180;
   return function (px, py) {
      var x = px - cx, y = -(py - cy);
      return m.zenithalDeproject(proj, crval,
         [-scale * (x * Math.cos(th) - y * Math.sin(th)), scale * (x * Math.sin(th) + y * Math.cos(th))]);
   };
}

var LAYOUTS = {
   "中心を挟む 4 点": [[100, 100], [700, 120], [400, 300], [150, 500]],
   "3 点":           [[100, 100], [700, 120], [400, 300]],
   "上半分の 4 点":   [[100, 60], [700, 80], [300, 180], [550, 150]],
   "上半分の 7 点":   [[100, 60], [700, 80], [300, 180], [550, 150], [200, 120], [450, 40], [650, 200]],
   "右上の隅の 5 点": [[560, 40], [760, 60], [620, 180], [740, 200], [690, 110]],
   "左下の隅の 3 点": [[40, 420], [220, 470], [90, 570]]
};

var GRID = [];
for (var gx = 0; gx < 7; gx++) for (var gy = 0; gy < 5; gy++) GRID.push([60 + gx * 113, 40 + gy * 130]);

function gridError(result, proj, truth) {
   var worst = 0;
   GRID.forEach(function (p) {
      var u = (p[0] + 1) - result.crpix1, v = (H - p[1]) - result.crpix2;
      var c = m.zenithalDeproject(proj, [result.crval1, result.crval2],
         [result.cd[0][0] * u + result.cd[0][1] * v, result.cd[1][0] * u + result.cd[1][1] * v]);
      worst = Math.max(worst, m.angularSeparation(c, truth(p[0], p[1])));
   });
   return worst * 3600;
}

function starsFrom(truth, list) {
   return list.map(function (p, i) {
      var t = truth(p[0], p[1]);
      return { px: p[0], py: p[1], ra: t[0], dec: t[1], name: "s" + i };
   });
}

console.log("真値のある合成データ: 投影法 x 向き x 中心の天球座標 x 画角 x 星の配置");
var centers = [["中緯度", [200, 40]], ["RA の 0 をまたぐ", [0.05, -10]], ["天の北極の近く", [37, 86]], ["南天", [100, -62]]];
var scales = [0.005, 0.02, 0.08];   // 度/ピクセル（画角 約 4°、16°、64°）
var worstAll = 0, nCase = 0;
["TAN", "ZEA", "STG"].forEach(function (proj) {
   [0, 30, 135].forEach(function (rot) {
      centers.forEach(function (c) {
         scales.forEach(function (scale) {
            var truth = makeTruth(proj, c[1], scale, rot);
            Object.keys(LAYOUTS).forEach(function (name) {
               var r = new m.WCSFitter(starsFrom(truth, LAYOUTS[name]), W, H, proj).solve();
               var label = proj + " " + rot + "° " + c[0] + " " + scale + " " + name;
               if (!r.success) { check(false, label + ": 当てはめが失敗 (" + r.message + ")"); return; }
               var e = gridError(r, proj, truth);
               worstAll = Math.max(worstAll, e);
               nCase++;
               check(e < 1, label + ": 格子点の最大の差が 1\" 未満（実際 " + e.toFixed(2) + "\"）");
            });
         });
      });
   });
});
console.log("  " + nCase + " 通り、格子点の最大の差 " + worstAll.toFixed(4) + "\"");

console.log("解けない配置は、失敗として返す");
var t0 = makeTruth("TAN", [200, 40], 0.02, 0);
[
   ["中心を通る一直線", [[100, 75], [400, 300], [700, 525]]],
   ["中心を通らない水平の一直線", [[100, 80], [400, 80], [700, 80]]],
   ["中心を通らない斜めの一直線", [[100, 60], [300, 160], [500, 260], [700, 360]]],
   ["同じ点が 3 つ", [[300, 200], [300, 200], [300, 200]]]
].forEach(function (c) {
   var r = new m.WCSFitter(starsFrom(t0, c[1]), W, H, "TAN").solve();
   check(r.success === false, c[0] + ": success=false（実際 " + r.success + "）");
});

console.log("誤差を含むデータ: 結果が有限で、RMS が与えた誤差の程度に収まる");
var seed = 12345;
function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 - 0.5; }
Object.keys(LAYOUTS).forEach(function (name) {
   var truth = makeTruth("TAN", [200, 40], 0.02, 20);
   var st = starsFrom(truth, LAYOUTS[name]);
   st.forEach(function (s) { s.px += rnd() * 2; s.py += rnd() * 2; });   // 最大 1 px
   var r = new m.WCSFitter(st, W, H, "TAN").solve();
   // 1 px = 72"
   check(r.success && isFinite(r.rms_arcsec) && r.rms_arcsec < 72, name + ": RMS が 1 px 未満（実際 " + (r.success ? r.rms_arcsec.toFixed(1) : "失敗") + "\"）");
});

console.log("\n結果: " + passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
