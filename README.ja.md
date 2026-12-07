[English](README.md)

# StarPinWCS v3.1.3

> **改名しました。** StarPinWCS は 2.0.1 まで「Manual Image Solver」（ManualImageSolver）という名前でした。PixInsight の ImageSolver と紛らわしいため改名しました。メニューは **Script > ysmrastro > StarPinWCS** です。古い版が入っている場合は、[旧 ManualImageSolver の消し方](#旧-manualimagesolver-の消し方)を見てください。GitHub のリポジトリ名も、2026-12-07 に `manual-image-solver` から `star-pin-wcs` に改めました（旧 URL は転送されます）。

手動プレートソルブツール。画像上の星をユーザーが手動で同定し、天頂投影法（TAN / ZEA / STG）から選択した WCS（World Coordinate System）を算出して画像に適用します。魚眼レンズにも対応。

## 概要

astrometry.net や PixInsight の ImageSolver による自動プレートソルブが失敗する画像に対し、手動で星を同定して WCS を取得するためのツールです。

![メインダイアログ - 星登録済み](docs/images/05_stars_registered.jpg)

## 主な機能

- **組み込みカタログブラウザ**: ナビゲーション星（50明るい星）、メシエ天体（M1〜M110）、88星座の星座線構成星リスト — 画像クリック後にカタログからダブルクリックで素早くペアリング
- **日本語星座名表示**: カテゴリドロップダウンに日本語の星座名を併記
- **ギリシャ文字凡例**: バイエル符号のギリシャ文字対応表を星テーブル上部に表示
- **直感的な操作**: クリックで星選択、ドラッグでパン（モード切替不要）
- **ストレッチ切替**: None / Linked / Unlinked の 3 モードをワンクリックで切替
- **19 段階ズーム**: マウスホイール（マウス位置中心）、Fit / 1:1 ボタン、+/- ボタン
- **表示回転**: 縦構図画像向けに 90°/180°/270° の表示回転（座標は正しく処理される）
- **ソート可能な星テーブル**: RA と DEC を別列に分離、ヘッダクリックでソート — 誤同定の発見が容易に
- **天の極対応**: CRVAL 推定に 3D 単位ベクトル平均を使用し、天の極を含む画像に正しく対応（定数項つきの当てはめなので、星が画像の片側に寄っていても収束する）
- **魚眼・広角レンズ対応**: **Projection** ComboBox で TAN（gnomonic）、ZEA（等面積）、STG（ステレオ）の3投影法から選択可能
- **Smoothness 調整**: SplineWorldTransformation の平滑化係数を 0〜0.05 で調整可能。デフォルト 0.01 でリセットボタン付き
- **AnnotateImage 対応改善**: 制御点を星点のみで生成（旧版 ManualImageSolver 方式）し、星座線のずれを解消
- **セッション復元**: 前回の星ペアデータを自動保存し、次回起動時に復元可能
- **Export / Import**: 星ペアデータを JSON ファイルに書き出し・読み込み
- **Sesame 検索**: 天体名から CDS Sesame データベースで RA/DEC を自動取得
- **セントロイド計算**: クリック位置から輝度重心法で星の中心に自動スナップ
- **候補星サジェスト**: Solve 後、カタログ星の予測位置をオレンジ色のマーカーで画像上に表示 — マーカー付近をクリックするとカタログリストで自動ハイライトされ、素早くペアリング可能

## インストール

### リポジトリからインストール（推奨）

1. PixInsight のメニューから **Resources > Updates > Manage Repositories** を開く
2. **Add** をクリックし、以下の URL を入力:
   ```
   https://ysmrastro.github.io/pixinsight-scripts/
   ```
3. **OK** で閉じ、**Resources > Updates > Check for Updates** を実行
4. PixInsight を再起動

### 手動インストール

1. このリポジトリを clone またはダウンロード
2. PixInsight で **Script > Feature Scripts...** を開く
3. **Add** → `star-pin-wcs/javascript/` ディレクトリを選択
4. **Done** で閉じる → **Script > ysmrastro > StarPinWCS** がメニューに追加される

Python や外部パッケージのインストールは不要です。
外部プログラムは起動しません。**Search** は PixInsight 自身の通信機能で、天体名を CDS Sesame に HTTPS のみで問い合わせます。パッケージに同梱の `README.txt` に、通信先と書き込むファイルをすべて書いてあります。

### 旧 ManualImageSolver の消し方

更新リポジトリは ManualImageSolver を配信しなくなりました。StarPinWCS 3.1.1 以降を更新で入れると、入っている ManualImageSolver（と SplitImageSolver）は自動で消えます。更新以外で入れた場合は、PixInsight のインストール先の `src/scripts/ManualImageSolver` フォルダ（macOS では通常 `/Applications/PixInsight/src/scripts/ManualImageSolver`）を削除し、PixInsight を再起動してください。保存してあった作業は引き継がれます（StarPinWCS は新しい設定キーが空のあいだ、古い設定キーを読みます）。

## 使い方

### 1. スクリプトを起動する

PixInsight で対象画像を開き、**Script > ysmrastro > StarPinWCS** を実行します。

ダイアログが開き、ストレッチ済みの画像プレビューと右側のカタログブラウザパネルが表示されます。

![メインダイアログ - 初期状態](docs/images/01_gui_initial.jpg)

前回のセッションデータが残っている場合は、復元するかどうかの確認ダイアログが表示されます。

<img src="docs/images/07_restore_dialog.jpg" alt="セッション復元ダイアログ" width="480">

### 2. 星を登録する

画像上の星を**クリック**すると、セントロイド計算で星の中心に自動スナップします。ステータスバーにカタログからの選択を促すメッセージが表示されます。

**カタログから選択**: **Category** ドロップダウンで星座やカテゴリを選び、リスト内の天体を**ダブルクリック**するとペアリングされます。

<img src="docs/images/03_catalog_selection.jpg" alt="カタログ選択ワークフロー" width="640">

Category ドロップダウンには日本語の星座名が併記されているので、星座の特定が容易です。

<img src="docs/images/02_catalog_dropdown.jpg" alt="日本語星座名付きドロップダウン" width="420">

**手動入力**: **Manual...** ボタンをクリックすると座標入力ダイアログが開きます。**天体名**を入力して **Search** をクリックすると CDS Sesame データベースから RA/DEC が自動入力されます。RA/DEC を直接入力することもできます。

<img src="docs/images/04_star_dialog.jpg" alt="星座標入力ダイアログ" width="640">

#### 座標入力フォーマット

| 項目 | フォーマット例 |
|---|---|
| RA（HMS） | `05 14 32.27` / `05:14:32.27` |
| RA（度数） | `78.634` |
| DEC（DMS） | `+07 24 25.4` / `-08:12:05.9` |
| DEC（度数） | `7.407` / `-8.202` |

### 3. Solve を実行する

3 星以上を登録したら **Solve** ボタンをクリックします。WCS フィッティングが実行され、各星の残差が表示されます（4 星以上で残差値が表示されます）。

![星登録済みの状態](docs/images/05_stars_registered.jpg)

### 4. WCS を適用する

**Apply to Image** をクリックすると、WCS がアクティブ画像に直接適用されます。

Process Console にはフィット結果の詳細（各星の残差、画像四隅の座標、FOV、回転角度など）が表示されます。

![Process Console 出力](docs/images/06_process_console.jpg)

### 5. 結果を確認する

WCS 適用後、PixInsight の **AnnotateImage** で星座や天体のアノテーションを重ねて確認できます。

### 操作ヒント

- **星選択**: 画像上をクリック（セントロイドで自動スナップ）
- **カタログペアリング**: 星クリック後、カタログの天体をダブルクリックでペアリング
- **手動入力**: カタログにない天体（NGC 天体など）は **Manual...** ボタンから Sesame 検索で入力
- **パン**: 左ボタンドラッグ、または中ボタンドラッグ
- **ズーム**: マウスホイール（マウスカーソル位置を中心にズーム）
- **ズームボタン**: Fit（ウィンドウにフィット）、1:1（等倍）、+（拡大）、-（縮小）
- **回転**: ↺ / ↻ ボタンで表示回転（縦構図画像に便利）
- **ストレッチ切替**: ツールバーの STF: None / Linked / Unlinked ボタン（選択中のモードに ▶ マーカー表示）
- **星の編集**: テーブル行をダブルクリック、または選択して **Edit...** ボタン
- **星の削除**: 選択して **Remove** ボタン
- **Export / Import**: 星ペアデータを JSON ファイルに保存・読み込み
- **ギリシャ文字**: 星テーブル上部に凡例を表示（α:Alp β:Bet γ:Gam ...）
- **Smoothness**: ダイアログ右下の NumericControl（0〜0.05）で SplineWT の平滑化係数を調整。右端のリセットボタンでデフォルト値（0.01）に戻せる

## 投影法の選択

| コード | 名称 | PixInsight PCL | 推奨用途 |
|---|---|---|---|
| **TAN** | Gnomonic（心射方位） | ✅ | 標準・望遠レンズ（FOV 90° 未満） |
| **ZEA** | Zenithal Equal-Area（等面積） | ✅ | 等面積・等距離型の魚眼レンズ |
| **STG** | Stereographic（ステレオ） | ✅ | ステレオ型の魚眼レンズ |
| ~~ARC~~ | ~~Zenithal Equidistant（等距離）~~ | ❌ 未サポート | — |

**ARC が選択肢にない理由**: PixInsight PCL の `ProjectionFactory` に `ZenithalEquidistant` 識別子の実装が存在しません。ARC を選択すると `regenerateAstrometricSolution()` が致命的エラーをスローします。`wcs_math.js` 側の数学実装は存在しますが、PixInsight のネイティブライブラリ（コンパイル済み C++）を PJSR から拡張する手段がないため、UI から除外しています。等距離型魚眼レンズには **ZEA** を代替として使用してください。

### ZEA と AnnotateImage の注意事項

正方形センサーで撮影した全天円周魚眼画像に ZEA を適用する場合、AnnotateImage を実行する前に**魚眼円に合わせた円形マスクを適用**してください。

```
問題の原因:
  正方形フレームのコーナーは魚眼円の外（黒い領域）であり、
  天球上に対応する位置が存在しません。
  PixInsight の内部 ZEA 実装はそのコーナーを変換しようとすると
  例外をスローし、AnnotateImage が以下のエラーで終了します:
  "AstrometricMetadata::Verify(): Failed to perform ImageToCelestial()
   coordinate transformation, step 2."

解決策:
  AnnotateImage を実行する前に魚眼円の境界に合わせた
  円形マスクを画像に適用する。
```

魚眼画像での精度向上のためのヒント:
- 画像全体（地平線付近を含む）に均等に星を登録する
- 全天カバーには 20〜30 点の制御点が目安
- レンズ仕様書で射影方式（等面積 → ZEA、ステレオ → STG）を確認して正しい投影法を選択する

## 技術詳細

詳細は [docs/specs.md](docs/specs.md) を参照してください。

## 謝辞

本プロジェクトにおける星点のみを制御点とする手法は、Andrés del Pozo 氏（Copyright 2013–2020）によるオリジナルの ManualImageSolver スクリプトの方式に倣っています。

## 支援について

このスクリプトは無料で公開しており、今後も無料のままです。役に立った、開発を続けてほしいと思っていただけたら、GitHub Sponsors から支援いただけます。

[![Sponsor](https://img.shields.io/badge/Sponsor-ysmr3104-ea4aaa?logo=githubsponsors)](https://github.com/sponsors/ysmr3104)

支援は任意です。バグ報告や機能要望も同じくらいありがたいです。

## ライセンス

本プロジェクトは [MIT License](LICENSE) のもとで公開されています。
