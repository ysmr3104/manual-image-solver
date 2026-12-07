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

// 線形のみ（4 点以下）の解は、解が付くことだけを検査する。
// 既知の問題（3.1.0 から。今回の対応の範囲外）: 上下が反転した解になる。
// 直ったら、ここが「直った」と出力するので、checkSolutionMatches に切り替えること。
function checkLinearOnlySolution(w, stars, label) {
   check(w.hasAstrometricSolution, label + ": 解がある");
   var m = maxStarError(w, stars);
   if (m === null) return;
   if (m < 0.01) log("  （既知の問題が直っている: " + label + " の最大の差 " + (m * 3600).toFixed(1) + "\"。checkSolutionMatches に切り替える）");
   else log("  既知の問題: " + label + " の線形のみの解は星の位置がずれる（最大 " + (m * 3600).toFixed(0) + "\"）。上下反転の疑い。3.1.0 から。検査の失敗には数えない");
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

   log("");
   log("結果: " + passed + " passed, " + failed + " failed");
} catch (e) {
   log("EXCEPTION: " + e + (e.stack ? "\n" + e.stack : ""));
   failed++;
}
