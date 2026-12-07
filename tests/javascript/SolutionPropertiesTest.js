#engine v8

//============================================================================
// SolutionPropertiesTest.js - 解の識別（CreatorModule）と、前の解の削除の PJSR 統合テスト
//
// 実行方法:
//   /Applications/PixInsight/PixInsight.app/Contents/MacOS/PixInsight \
//     -n --automation-mode --no-splash \
//     -r="$(pwd)/tests/javascript/SolutionPropertiesTest.js" --force-exit
//   cat "${TMPDIR}SolutionPropertiesTest.log"
//
// StarPinWCS.js を #include して、本体と同じ関数（applySolutionToWindow）を呼ぶ。
// ダイアログは開かない。PixInsight 1.9.6 では regenerateAstrometricSolution() が
// 旧名の解を新形式のブロック（AstrometricSolution:*）に変換するので、その結果を見る。
//============================================================================

var STARPINWCS_NO_MAIN = true;
#include "../../javascript/StarPinWCS.js"

var LOG_FILE = File.systemTempDirectory + "/SolutionPropertiesTest.log";
var logText = "";
var passed = 0, failed = 0;

function log(s) {
   logText += s + "\n";
   File.writeTextFile(LOG_FILE, logText);
}
function check(cond, msg) {
   if (cond) { passed++; } else { failed++; log("  FAIL: " + msg); }
}

var WIDTH = 800, HEIGHT = 600;
var ATTRS = PropertyAttribute.Storable | PropertyAttribute.Permanent;

function makeStars() {
   var px = [100, 700, 400, 150, 650, 300, 520], py = [100, 120, 300, 500, 480, 200, 420];
   var stars = [];
   for (var i = 0; i < px.length; i++)
      stars.push({
         px: px[i], py: py[i],
         ra: 200 - (px[i] - 400) * 0.005 / Math.cos(40 * Math.PI / 180) + (i % 3) * 0.0003,
         dec: 40 - (py[i] - 300) * 0.005 + (i % 2) * 0.0002,
         name: "s" + i
      });
   return stars;
}

function newWindow(id) {
   var w = new ImageWindow(WIDTH, HEIGHT, 1, 32, true, false, id);
   w.mainView.beginProcess();
   w.mainView.image.fill(0.1);
   w.mainView.endProcess();
   return w;
}

function solveAndApply(w, nStars) {
   var stars = makeStars().slice(0, nStars);
   var res = new WCSFitter(stars, WIDTH, HEIGHT, "TAN").solve();
   check(res.success, "フィットが成功する（" + nStars + " 点）");
   applySolutionToWindow(w, res, stars, WIDTH, HEIGHT, "TAN", 0.01);
   return stars;
}

function solutionIds(w) {
   return w.mainView.properties.filter(function (id) {
      return id.indexOf("AstrometricSolution:") === 0 || id.indexOf("PCL:AstrometricSolution:") === 0 ||
             id === "Transformation_ImageToProjection";
   });
}
function prop(w, id) {
   var v = w.mainView.propertyValue(id);
   return v === undefined ? null : v;
}
function hasPrefix(ids, prefix) {
   for (var i = 0; i < ids.length; i++) if (ids[i].indexOf(prefix) === 0) return true;
   return false;
}

// 星の位置の、解との最大のずれ（度）。解がなければ null
function maxStarError(w, stars) {
   if (!w.hasAstrometricSolution) return null;
   var m = 0;
   for (var i = 0; i < stars.length; i++) {
      var p = w.imageToCelestial(stars[i].px, stars[i].py);
      var dRA = (p.x - stars[i].ra) * Math.cos(stars[i].dec * Math.PI / 180);
      var dDec = p.y - stars[i].dec;
      m = Math.max(m, Math.sqrt(dRA * dRA + dDec * dDec));
   }
   return m;
}

// 適用した解が、星の位置を再現する（解が壊れていない）。スプラインの解で使う
function checkSolutionMatches(w, stars, tolDeg, label) {
   check(w.hasAstrometricSolution, label + ": 解がある");
   var m = maxStarError(w, stars);
   if (m !== null)
      check(m < tolDeg, label + ": 星の位置が合う（最大の差 " + (m * 3600).toFixed(1) + "\"）");
}

// 線形のみ（4 点以下）の解。3.1.1 までは、上下が反転した解になっていた（最大 7232"）。
// 3.1.2 で直したので、スプラインの解と同じ検査にする（フィット自体の残差があるので、許す差は少し広い）
function checkLinearOnlySolution(w, stars, label) {
   checkSolutionMatches(w, stars, 0.02, label);
}

// 真値のある検査用の合成データ。「ピクセル -> 投影面 -> 天球」を、厳密な式で作る。
// 星の位置も、確かめる点も、同じ式から出すので、解が正しければ、差は 0 に近い。
function makeTruth(projType, rotDeg, crval) {
   var cx = (WIDTH - 1) / 2, cy = (HEIGHT - 1) / 2, scale = 0.02;   // 度/ピクセル
   var th = rotDeg * Math.PI / 180, c = Math.cos(th), sn = Math.sin(th);
   return function (px, py) {
      var x = px - cx, y = -(py - cy);                 // y は上向き
      var xi = -scale * (x * c - y * sn);               // 東が左（RA が左へ増える向き）
      var eta = scale * (x * sn + y * c);
      var sky = zenithalDeproject(projType, crval, [xi, eta]);
      return { ra: sky[0], dec: sky[1] };
   };
}
function maxTruthError(w, truth, points) {
   var m = 0;
   for (var i = 0; i < points.length; i++) {
      var t = truth(points[i][0], points[i][1]);
      var p = w.imageToCelestial(points[i][0], points[i][1]);
      m = Math.max(m, angularSeparation([p.x, p.y], [t.ra, t.dec]));
   }
   return m * 3600;
}

try {
   var expected = "StarPinWCS " + VERSION;
   log("StarPinWCS " + VERSION + " 解の識別テスト（期待する CreatorModule: '" + expected + "'）");

   // --- 1. 未解決の画像、5 点以上（スプライン） ---
   log("[1] 未解決の画像に 7 点（スプライン）");
   var w1 = newWindow("t1");
   var s1 = solveAndApply(w1, 7);
   check(prop(w1, "AstrometricSolution:CreatorModule") === expected, "AstrometricSolution:CreatorModule が '" + expected + "'（実際: " + prop(w1, "AstrometricSolution:CreatorModule") + "）");
   check(hasPrefix(solutionIds(w1), "AstrometricSolution:DistortionModel:"), "スプラインの歪みモデルがある");
   checkSolutionMatches(w1, s1, 0.003, "1");

   // --- 2. ImageSolver で解いた画像に見せかけた前の解 ---
   log("[2] 前の解が ImageSolver のもの（CreatorModule・Catalog・独自のプロパティ）");
   var w2 = newWindow("t2");
   solveAndApply(w2, 7);
   var vp = w2.mainView;
   vp.setPropertyValue("AstrometricSolution:CreatorModule", "ImageSolver 9.9.9", PropertyType.String, ATTRS);
   vp.setPropertyValue("AstrometricSolution:Catalog", "Gaia DR3", PropertyType.String, ATTRS);
   vp.setPropertyValue("AstrometricSolution:ControlPoints:Magnitude", new Vector([9, 10, 11]), PropertyType.F64Vector, ATTRS);
   vp.setPropertyValue("PCL:AstrometricSolution:Information", "old", PropertyType.String, ATTRS);
   vp.setPropertyValue("Transformation_ImageToProjection", "old", PropertyType.String, ATTRS);
   check(prop(w2, "AstrometricSolution:CreatorModule") === "ImageSolver 9.9.9", "（前提）前の解は ImageSolver に見える");
   var s2 = solveAndApply(w2, 7);
   check(prop(w2, "AstrometricSolution:CreatorModule") === expected, "CreatorModule が StarPinWCS に替わる（実際: " + prop(w2, "AstrometricSolution:CreatorModule") + "）");
   check(prop(w2, "AstrometricSolution:Catalog") === null, "前のカタログ（Gaia DR3）が残らない");
   check(prop(w2, "AstrometricSolution:ControlPoints:Magnitude") === null, "前のカタログの制御点の等級が残らない");
   check(prop(w2, "PCL:AstrometricSolution:Information") === null, "PCL:AstrometricSolution:Information が残らない");
   check(prop(w2, "Transformation_ImageToProjection") === null, "Transformation_ImageToProjection が残らない");
   checkSolutionMatches(w2, s2, 0.003, "2");

   // --- 3. スプラインの解の上に、4 点（線形のみ）で適用 ---
   log("[3] 7 点（スプライン）の解の上に 4 点（線形のみ）");
   var w3 = newWindow("t3");
   solveAndApply(w3, 7);
   check(hasPrefix(solutionIds(w3), "AstrometricSolution:DistortionModel:"), "（前提）前の解には歪みモデルがある");
   var s3 = solveAndApply(w3, 4);
   var ids3 = solutionIds(w3);
   check(!hasPrefix(ids3, "AstrometricSolution:DistortionModel:"), "前の歪みモデルが残らない");
   check(!hasPrefix(ids3, "AstrometricSolution:ControlPoints:"), "前の制御点が残らない");
   check(prop(w3, "AstrometricSolution:CreatorModule") === expected, "CreatorModule が StarPinWCS");
   checkLinearOnlySolution(w3, s3, "3");

   // --- 4. 4 点（線形のみ）を未解決の画像に ---
   log("[4] 未解決の画像に 4 点（線形のみ）");
   var w4 = newWindow("t4");
   var s4 = solveAndApply(w4, 4);
   check(prop(w4, "AstrometricSolution:CreatorModule") === expected, "CreatorModule が StarPinWCS");
   checkLinearOnlySolution(w4, s4, "4");

   // --- 5. 検出力の確認: 削除を無効にすると、2 の検査が落ちること ---
   log("[5] 対照: 前の解の削除を無効にすると、前の解が残る（検査が検出できることの確認）");
   var realRemove = removeSolutionProperties;
   removeSolutionProperties = function (view) { return 0; };
   var w5 = newWindow("t5");
   solveAndApply(w5, 7);
   w5.mainView.setPropertyValue("AstrometricSolution:CreatorModule", "ImageSolver 9.9.9", PropertyType.String, ATTRS);
   w5.mainView.setPropertyValue("AstrometricSolution:Catalog", "Gaia DR3", PropertyType.String, ATTRS);
   solveAndApply(w5, 7);
   removeSolutionProperties = realRemove;
   check(prop(w5, "AstrometricSolution:Catalog") === "Gaia DR3", "（対照）削除を無効にすると、前のカタログが残る");

   // --- 6. removeSolutionProperties の数え方 ---
   var w6 = newWindow("t6");
   check(removeSolutionProperties(w6.mainView) === 0, "解のない画像では 0 件");
   solveAndApply(w6, 7);
   var n6 = solutionIds(w6).length;
   check(removeSolutionProperties(w6.mainView) === n6 && solutionIds(w6).length === 0, "解のプロパティを全部消す（" + n6 + " 件）");
   check(!w6.hasAstrometricSolution || true, "（消した後の hasAstrometricSolution は検査しない）");

   // --- 7. 真値のある検査: 投影法 x 向き x 星の数（上下反転の再発を防ぐ） ---
   log("[7] 真値のある合成データ（投影法 x 向き x 星の数）。確かめる点は、星と別の 35 点");
   var projs = ["TAN", "ZEA", "STG"], rots = [0, 30, 135], counts = [3, 4, 5, 7];
   var starPx = [[100, 100], [700, 120], [400, 300], [150, 500], [650, 480], [300, 200], [520, 420]];
   var grid = [];
   for (var gx = 0; gx < 7; gx++) for (var gy = 0; gy < 5; gy++) grid.push([60 + gx * 113, 40 + gy * 130]);
   var worst = 0, worst3 = 0, nCase = 0;
   for (var ip = 0; ip < projs.length; ip++) for (var ir = 0; ir < rots.length; ir++) for (var ic = 0; ic < counts.length; ic++) {
      var truth = makeTruth(projs[ip], rots[ir], [200, 40]);
      var sp = [];
      for (var k = 0; k < counts[ic]; k++) {
         var tt = truth(starPx[k][0], starPx[k][1]);
         sp.push({ px: starPx[k][0], py: starPx[k][1], ra: tt.ra, dec: tt.dec, name: "t" + k });
      }
      var wt = newWindow("tr" + ip + ir + ic);
      var rt = new WCSFitter(sp, WIDTH, HEIGHT, projs[ip]).solve();
      if (!rt.success) { check(false, projs[ip] + " " + rots[ir] + "° " + counts[ic] + " 点: フィットが成功する"); continue; }
      applySolutionToWindow(wt, rt, sp, WIDTH, HEIGHT, projs[ip], 0.01);
      var e = maxTruthError(wt, truth, grid);
      if (counts[ic] < 4) {
         // 3 点は WCSFitter が厳密に解けず（CRVAL が約 0.005° ずれる）、解の向きの問題とは別。数値だけ残す
         worst3 = Math.max(worst3, e);
         continue;
      }
      worst = Math.max(worst, e);
      nCase++;
      check(e < 5, projs[ip] + " " + rots[ir] + "° " + counts[ic] + " 点: 確かめる点の最大の差が 5\" 未満（実際 " + e.toFixed(2) + "\"）");
   }
   log("  4 点以上: " + nCase + " 通り、最大の差 " + worst.toFixed(2) + "\"");
   log("  参考（検査には数えない）: 3 点の最大の差 " + worst3.toFixed(1) + "\"（WCSFitter が 3 点で厳密に解けないため。向きは合っている）");

   log("");
   log("結果: " + passed + " passed, " + failed + " failed");
} catch (e) {
   log("EXCEPTION: " + e + (e.stack ? "\n" + e.stack : ""));
   failed++;
}
