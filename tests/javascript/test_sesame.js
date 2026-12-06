//============================================================================
// test_sesame.js - CDS Sesame の URL・curl 引数・応答の検査の Node.js 単体テスト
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

console.log("buildSesameUrl");
eq(m.buildSesameUrl("M 31"), m.SESAME_BASE_URL + "M%2031", "空白は %20");
eq(m.buildSesameUrl("  NGC 7000 "), m.SESAME_BASE_URL + "NGC%207000", "前後の空白を落とす");
eq(m.buildSesameUrl("a+b&c=d"), m.SESAME_BASE_URL + "a%2Bb%26c%3Dd", "+ & = を符号化する");
eq(m.buildSesameUrl("../x?y#z"), m.SESAME_BASE_URL + "..%2Fx%3Fy%23z", "/ ? # を符号化する");
eq(m.buildSesameUrl(""), null, "空");
eq(m.buildSesameUrl("   "), null, "空白だけ");
eq(m.buildSesameUrl("a\nb"), null, "制御文字");
eq(m.buildSesameUrl(new Array(102).join("a")), null, "長すぎる名前");
eq(m.buildSesameUrl(42), null, "文字列でない");
check(m.SESAME_BASE_URL.indexOf("https://") === 0, "基点の URL は https");

console.log("sesameCurlArgs");
var args = m.sesameCurlArgs("https://example.org/x", "/tmp/out.txt");
check(args.indexOf("--proto") >= 0 && args[args.indexOf("--proto") + 1] === "=https", "--proto =https");
check(args.indexOf("--proto-redir") >= 0 && args[args.indexOf("--proto-redir") + 1] === "=https", "--proto-redir =https（リダイレクトも https だけ）");
check(args.indexOf("--fail") >= 0, "--fail（HTTP エラーを成功扱いにしない）");
check(args.indexOf("--max-filesize") >= 0, "--max-filesize");
check(args[args.length - 1] === "https://example.org/x", "URL は最後");
check(args[args.indexOf("--output") + 1] === "/tmp/out.txt", "出力先");
check(args.indexOf("-k") < 0 && args.indexOf("--insecure") < 0, "証明書の検証を切らない");

console.log("\n結果: " + passed + " passed, " + failed + " failed");
process.exit(failed === 0 ? 0 : 1);
