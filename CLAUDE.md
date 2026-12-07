# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## プロジェクト概要

StarPinWCS（旧 Manual Image Solver、2.0.1 まで）は手動プレートソルブツール。名前は PixInsight の ImageSolver と紛らわしいため 3.0.0 で改名した（CPD ルール 7.4）。GitHub のリポジトリ名も 2026-12-07 に `manual-image-solver` から `star-pin-wcs` に改めた（旧 URL は GitHub が転送する。ローカルは `~/private/pixinsight/star-pin-wcs`）。Python 不要、PixInsight の PJSR ネイティブ Dialog 内で全操作が完結する純粋 JavaScript 実装:

1. **StarPinWCS.js** (PJSR): メインスクリプト。画像表示、星クリック選択、セントロイド計算、WCS フィッティング、WCS 適用を全て PJSR Dialog 内で実行
2. **wcs_math.js**: TAN投影、WCSFitter、セントロイド計算の数学ライブラリ（PJSR + Node.js 両対応）

```
PixInsight（PJSR ネイティブ、外部プロセス不要）
┌─────────────────────────────────────────────┐
│ 1. 画像を開く                                │
│ 2. Script > ysmrastro > StarPinWCS            │
│ 3. Dialog 内で画像表示 + 星クリック + 座標入力  │
│ 4. Solve（WCS フィッティング）                │
│ 5. Apply to Image（WCS キーワード適用）       │
│ 6. 完了                                      │
└─────────────────────────────────────────────┘
```

## コマンド

```bash
# Node.js 単体テスト実行（WCS 数学関数）
node tests/javascript/test_wcs_math.js

# Node.js 単体テスト実行（座標パース + MTF）
node tests/javascript/test_parse_coords.js

# Node.js 単体テスト実行（WCSFitter の当てはめ。真値のある合成データ）
node tests/javascript/test_wcs_fit.js

# Node.js 単体テスト実行（Sesame の URL・https の検査・応答の検査）
node tests/javascript/test_sesame.js

# PJSR 統合テスト実行（PixInsight 1.9.4+、V8 エンジン）
/Applications/PixInsight/PixInsight.app/Contents/MacOS/PixInsight \
  -n --automation-mode --no-splash \
  -r="$(pwd)/tests/javascript/ManualSolverTest.js" \
  --force-exit && cat "${TMPDIR}ManualSolverTest.log"
```

## アーキテクチャ

### PJSR ネイティブ構成（JavaScript のみ）

- **`javascript/wcs_math.js`**: WCS 数学ライブラリ。`#include` で StarPinWCS.js に取り込み。**PJSR と Node.js の両方**で動作する純粋 JavaScript。`var` 宣言・ES5 スタイルが必須（PJSR は `let`/`const`/アロー関数を未サポート）。コード内の変数名・関数名・コメント・コンソール出力（`console.writeln`）は全て英語で記述する。
- **`javascript/wcs_keywords.js`**: FITS WCS キーワードユーティリティ（`isWCSKeyword`, `makeFITSKeyword`）。StarPinWCS.js から `#include` で共有。PJSR 専用。
- **`javascript/StarPinWCS.js`**: メインスクリプト。全 UI を PJSR Dialog で構築。
  - `ImagePreviewControl` (ScrollBox): スクロール状態を手動管理（scrollX/scrollY）、ズーム/パン/クリック/表示回転
  - `StarEditDialog` (Dialog): 天体名入力 + Sesame 検索 + RA/DEC 入力
  - `ManualSolverDialog` (Dialog): メイン UI（ツールバー + 画像 + 星テーブル + ボタン）

### 主要機能

- **ストレッチモード切替**: None / Linked / Unlinked の3モードを PushButton で切替。median + MAD ベースの STF → MTF で Bitmap 生成
- **表示回転**: 0°/90°/180°/270° の表示回転。元の Bitmap（`bitmap`）とは別に回転済み `displayBitmap` を保持。クリック座標は `displayToImage()` で逆回転して元画像座標に変換。マーカーは `imageToDisplay()` で回転表示。座標変換は連続座標系（ピクセル中心ではなく画像領域の端を基準）で計算
- **ソート可能な星テーブル**: RA と DEC を独立した列で表示（7列構成）、`headerSorting = true` でヘッダクリックソート対応。ソート後も `#` 列のゼロパディング番号から元インデックスを解決
- **セッション保存・復元**: Settings API（キー: `StarPinWCS/sessionData`。改名前の `ManualImageSolver/sessionData` は、新しいキーが空のあいだ読む）で星ペアデータ・ストレッチモード・回転角度を自動保存。再起動時に復元提案
- **Export / Import**: 星ペアデータを JSON ファイルに書き出し・読み込み。他画像や作業引き継ぎに利用可能
- **クリック＝星選択、ドラッグ＝パン**: モード切替不要。4px の DRAG_THRESHOLD でクリックとドラッグを自動判別
- **ズーム**: 1:1 ズームボタン、19段階の細かいズームレベル（1/16x ～ 8x）、画面中心基準ズーム、マウスホイールはカーソル位置基準ズーム

### WCS フィッティングの数学

- **TAN（gnomonic）投影**: `tanProject()` / `tanDeproject()` で天球座標 ↔ 標準座標を変換
- **CD行列フィット**: 2つの独立した2変数線形回帰をクレーメルの公式で直接解く
- **CRVAL 決定**: 星の天球座標の 3D 単位ベクトル平均を初期値（天の極を含む画像に対応）とし、**定数項つき**の当てはめで、定数項の分だけ CRVAL を移して反復する（最大 50 回、< 0.0001 arcsec）。3.1.2 までの「定数項なしで当てはめ、残差の平均で動かす」方式は、星が片側に寄ると収束せず、数度ずれた。検査は `tests/javascript/test_wcs_fit.js`
- **座標系**: ピクセル座標は 0-based（PixInsight: y=0 が画像上端）、FITS は 1-based（y=1 が画像下端）。フィット時に X は `px + 1`、Y は `height - py` で変換
- 詳細は `docs/specs.md` 参照

### 実装上の重要な注意点

- **ピクセル→FITS 座標変換**: PixInsight のピクセル座標は 0-based で y=0 が画像上端。標準 FITS 座標系は 1-based で y=1 が画像下端。`WCSFitter` 内で `u = (px + 1) - CRPIX1`、`v = (height - py) - CRPIX2` として変換。X は +1 のみ、Y は上下反転が必要。
- **ScrollBox の手動スクロール管理**: PJSR の ScrollBox は `setScrollPosition()` がビューポートリサイズ後に正しく動作しないため、`scrollX` / `scrollY` でスクロール状態を手動管理。`autoScrolls` は無効化し、`onPaint` で描画オフセットを直接制御。
- **クリック vs ドラッグ判定**: `mouseDown` で開始座標を記録、`mouseMove` で 4px（`DRAG_THRESHOLD`）を超えたらドラッグモードに遷移。超えなければ `mouseUp` でクリック（星選択）として処理。
- **CRVAL の 3D ベクトル平均**: 天球上の 3D 単位ベクトル（cos(DEC)cos(RA), cos(DEC)sin(RA), sin(DEC)）の平均から CRVAL を決定。従来の「RA の 2D ベクトル平均 + DEC 算術平均」では天の極を含む画像（RA が 360° に渡る）で CRVAL が大幅にずれていた。
- **オートストレッチ**: median + MAD ベースの STF パラメータ → MTF（中間調転送関数）で Bitmap 生成。大画像は MAX_BITMAP_EDGE (2048px) に縮小。
- **座標パース**: `parseRAInput()` は HMS (スペース/コロン区切り) と度数の両方を受け付け。`parseDECInput()` は ±DMS と度数の両方。
- **解の識別（3.1.1、CPD ルールへの追加条件）**: `applyWCSToImage()` は書き込む前に `removeSolutionProperties()` で、`AstrometricSolution:*` と `PCL:AstrometricSolution:*`（と `Transformation_ImageToProjection`）をすべて消す。PixInsight 1.9.6 は新形式のブロック（`AstrometricSolution:*`）を旧名（`PCL:AstrometricSolution:*`）より優先し、来歴（CreatorModule・Catalog）もそこから読むので、ImageSolver の解が残ると StarPinWCS の解が ImageSolver のものに見える。書き込みは従来どおり旧名で行い、`regenerateAstrometricSolution()` が新形式に変換する（そのとき旧名の来歴は消える）。**変換後に `AstrometricSolution:CreatorModule` が `"StarPinWCS " + VERSION` かを `ensureSolutionCreator()` で確かめ、違えば書く。** 「適用」の一連の流れは `applySolutionToWindow()` にまとめてあり、ダイアログと `tests/javascript/SolutionPropertiesTest.js` が同じ関数を使う（テストは `STARPINWCS_NO_MAIN` を定義してから本体を `#include` する）
- **`regenerateAstrometricSolution()` が読むのは `PCL:AstrometricSolution:*` のプロパティで、FITS キーワードではない**（1.9.6 で実測。キーワードだけを変えても解は変わらない）。**そのプロパティは、PixInsight の画像座標（0 始まり、y が上から下）で読まれる。** `ReferenceImageCoordinates` の y は `height - CRPIX2`、`LinearTransformationMatrix` は CD 行列の第 2 列の符号を反転したもの。3.1.1 までは FITS の値（y が下から上）をそのまま書いていて、**星 4 点以下（線形のみ）の解が上下反転していた**（最大約 2°）。5 点以上は、スプラインの制御点（y が上から下）が上書きするので、気づかれなかった。3.1.2 で直した。`SolutionPropertiesTest.js` が、投影法 3 × 向き 3 × 星の数 3 の合成データで、星と別の 35 点の位置が真値と 5″ 以内に合うことを検査する
- **当てはめの検査は、星の残差ではなく、星と別の点の位置を真値と比べる。星の配置は、中心を挟むものと片側に寄るものの両方を使う。** 3.1.2 の検査は星を中心の周りに散らしていたので、収束しない不具合を通してしまった（3 点の 60″ を「3 点では解けない」と誤って記録していた）
- **SplineWorldTransformation（星点のみ方式）**: SIP 多項式・歪みベクトルを廃止し、星点のみを TPS（Thin Plate Spline）制御点として書き込む（旧版 Andrés del Pozo 版と同方式）。スプライン設定プロパティ（RBFType, SplineOrder 等）6つ + 制御点プロパティ2つの計8プロパティを全て書き込む必要がある。**重要**: `ControlPoints:Weights` は PixInsight の SplineWorldTransformation に存在しない非標準プロパティであり、書き込むとバリデーションエラーになる。Smoothness は UI の NumericControl（0.0000〜0.0500、デフォルト 0.01）で設定。

## テスト方針

- **Node.js 単体テスト**: WCS 数学関数の精度検証（`test_wcs_math.js`）、座標パース・MTF（`test_parse_coords.js`）
- **PJSR 統合テスト**: WCS キーワード適用、セントロイド計算、Sesame 検索（PixInsight コンソールで実行）
- **E2E テスト（手動）**: 実画像での座標精度確認

## 配布物と CPD ルール

PixInsight 開発チームの Certified PixInsight Developer Program Rules に合わせる。**配布物に外部プログラム・通信・書き込みを足したら、`javascript/README.txt`（zip に同梱）を同時に直す**（規則 6.1）。

- **外部プログラムは起動しない**（規則 5.3）。3.0.0 までは天体名検索で curl を使っていたが、3.1.0 で PixInsight の `NetworkTransfer` に替えた。通信は CDS Sesame への HTTPS のみで、応答は使う前に検査する（規則 6.3）
- **`NetworkTransfer` は http を拒否しない**（`setSSL(…, forceSSL=true, …)` でも通る）。https の確認は `isSecureSesameUrl()` で自前で行う。リダイレクトは追わない。証明書は既定で検証し、期限切れ・自己署名・ホスト名不一致・信頼されないルートを実測で拒否した
- **PJSR のプリプロセッサは、正規表現リテラルの中の `//` をコメントの開始と読み、行の残りを落とす**（`/…\//` のような形）。Node では通るので単体テストでは見えない。正規表現は `new RegExp("…")` で文字列から作る
- ファイルを足したら、`build-release.sh` の `SIGNED_SOURCES`・`#include` の期待値・zip へのコピーも直す
- 名前は PixInsight のツールと紛らわしくしない（規則 7.4）。メニューは `ysmrastro > StarPinWCS` のみ
- 署名は署名機の上で `PI_SIGN_HOST=local tools/sign.sh` を Claude が実行できる（pixinsight-handbook の `docs/release.md`）

## 外部依存

- PixInsight 1.8.9+（PJSR スクリプト用）
- Node.js（テスト実行用、オプション）
