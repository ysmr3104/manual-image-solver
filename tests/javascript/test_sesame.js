//============================================================================
// test_sesame.js - CDS Sesame の URL・https の検査・応答の検査の Node.js 単体テスト
//
// 実行方法: node tests/javascript/test_sesame.js
//
// 本体が使う wcs_math.js の関数をそのまま読み込む（コピーしない）。
// 応答の例は、実際の Sesame（-oI）が返したものから起こした。
//============================================================================

var path = require("path");
var m = require(path.join(__dirname, "../../javascript/wcs_math.js"));

var passed = 0, failed = 0;
function check(cond, msg) {
   if (cond) { passed++; } else { failed++; console.log("  FAIL: " + msg); }
}
function eq(a, b, msg) {
   check(JSON.stringify(a) === JSON.stringify(b), msg + "  期待=" + JSON.stringify(b) + " 実際=" + JSON.stringify(a));
}

// --- 実際の応答 ---
var M31 = "# M31\t#Q1433427\n#=Sca=Simbad (CfA, via client/server):    1     0ms (from cache)\n%@ @1575544\n%C.0 AGN\n" +
          "%J 10.68470833 +41.26875000 = 00 42 44.330  +41 16 07.50 \n%J.E [~ ~ ] C 2006AJ....131.1163S\n#B 13836\n";
var SIRIUS = "# Sirius\t#Q1\n%J 101.28715533 -16.71611586 = 06 45 08.917  -16 42 58.02 \n";
var UNKNOWN = "# zzzz not an object\t#Q2\n#!Sca=Simbad (CfA, via client/server): ***  The catalogue name is unknown: zzzz not an object\n#!Va=VizieR (auto): No table found for: zzzz not an object\n";
var REDIRECT_HTML = "<!DOCTYPE HTML PUBLIC \"-//W3C//DTD HTML 4.01//EN\">\n<html><head><title>302 Found</title></head><body>%J 10.0 +41.0</body></html>";

console.log("parseSesameResponse");
eq(m.parseSesameResponse(M31), { ra: 10.68470833, dec: 41.26875 }, "M31");
eq(m.parseSesameResponse(SIRIUS), { ra: 101.28715533, dec: -16.71611586 }, "Sirius（赤緯が負）");
eq(m.parseSesameResponse(UNKNOWN), null, "未知の名前（%J 行なし）");
eq(m.parseSesameResponse(REDIRECT_HTML), null, "HTML（302 の本文。%J を含んでいても弾く）");
eq(m.parseSesameResponse(""), null, "空");
eq(m.parseSesameResponse(null), null, "null");
eq(m.parseSesameResponse("%J 360.0 +10.0\n"), null, "RA = 360 は範囲外");
eq(m.parseSesameResponse("%J -1.0 +10.0\n"), null, "RA が負");
eq(m.parseSesameResponse("%J 10.0 +90.5\n"), null, "Dec が範囲外");
eq(m.parseSesameResponse("%J 10.0 -90.0\n"), { ra: 10, dec: -90 }, "Dec = -90 は範囲内");
eq(m.parseSesameResponse("%J abc +10.0\n"), null, "数値でない");
eq(m.parseSesameResponse("%J 10.0abc +10.0\n"), null, "数値の後ろに文字（parseFloat なら通ってしまう形）");
eq(m.parseSesameResponse("%J 10.0\n"), null, "Dec がない");
eq(m.parseSesameResponse(new Array(70000).join("x") + "\n%J 10.0 +10.0\n"), null, "大きすぎる応答");

console.log("buildSesameUrls");
var base0 = m.SESAME_BASE_URLS[0];
var base1 = m.SESAME_BASE_URLS[1];
eq(m.buildSesameUrls("M 31"), [base0 + "M%2031", base1 + "M%2031"], "空白は %20、全部のミラー分");
eq(m.buildSesameUrls("  NGC 7000 ")[0], base0 + "NGC%207000", "前後の空白を落とす");
eq(m.buildSesameUrls("a+b&c=d")[0], base0 + "a%2Bb%26c%3Dd", "+ & = を符号化する");
eq(m.buildSesameUrls("../x?y#z")[0], base0 + "..%2Fx%3Fy%23z", "/ ? # を符号化する");
eq(m.buildSesameUrls(""), null, "空");
eq(m.buildSesameUrls("   "), null, "空白だけ");
eq(m.buildSesameUrls("a\nb"), null, "制御文字");
eq(m.buildSesameUrls(new Array(102).join("a")), null, "長すぎる名前");
eq(m.buildSesameUrls(42), null, "文字列でない");

console.log("isSecureSesameUrl / SESAME_BASE_URLS");
check(m.SESAME_BASE_URLS.length >= 1, "基点が 1 つ以上ある");
for (var i = 0; i < m.SESAME_BASE_URLS.length; i++) {
   check(m.isSecureSesameUrl(m.SESAME_BASE_URLS[i] + "x"), "基点 " + i + " は https として通る");
}
var urls = m.buildSesameUrls("Sirius");
for (var j = 0; j < urls.length; j++) check(m.isSecureSesameUrl(urls[j]), "組み立てた URL " + j + " は https");
eq(m.isSecureSesameUrl("http://cds.unistra.fr/cgi-bin/nph-sesame/-oI/A?M31"), false, "http は通さない");
eq(m.isSecureSesameUrl("HTTP://example.org/x"), false, "大文字の HTTP も通さない");
eq(m.isSecureSesameUrl("ftp://example.org/x"), false, "ftp は通さない");
eq(m.isSecureSesameUrl("//example.org/x"), false, "スキームなしは通さない");
eq(m.isSecureSesameUrl(" https://example.org/x"), false, "先頭の空白つきは通さない");
eq(m.isSecureSesameUrl("https://example.org"), false, "パスなしは通さない（基点は必ずパスを持つ）");
eq(m.isSecureSesameUrl(null), false, "null");

console.log("\n結果: " + passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
