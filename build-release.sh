#!/bin/bash
#
# build-release.sh - PixInsight リポジトリ配布パッケージのビルドスクリプト
#
# 使い方: bash build-release.sh
#
# 生成物:
#   repository/StarPinWCS-{VERSION}.zip  - 配布パッケージ（V8版、1.9.4+）
#   repository/updates.xri               - リポジトリ情報 XML
#
# SpiderMonkey 版（〜1.9.3）は配信しない。ManualImageSolver の名前でも配信しない
# （PixInsight の ImageSolver と紛らわしい名前のため、StarPinWCS に改名した）
#

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
MAIN_SCRIPT="${SCRIPT_DIR}/javascript/StarPinWCS.js"
VERSION=$(grep '#define VERSION' "$MAIN_SCRIPT" | sed 's/.*"\(.*\)".*/\1/')
PACKAGE_NAME="StarPinWCS"
ZIP_NAME="${PACKAGE_NAME}-${VERSION}.zip"
REPO_DIR="${SCRIPT_DIR}/repository"
TMPDIR_BASE="${SCRIPT_DIR}/.build-tmp"

# Current package (PixInsight ≥1.9.4, V8 engine)
CURRENT_VERSION_RANGE="1.9.4:9.9.9"

echo "=== ${PACKAGE_NAME} v${VERSION} リリースビルド ==="

# 0. 署名の検査
# 署名は #include を展開したあとのコードにかかり、無効な #ifdef の中の #include も
# 解決される。PixInsight 同梱のファイル（../AdP/、<pjsr/...> など）を取り込むと、
# PixInsight の更新で署名が無効になる（SplitImageSolver 2.0.1 が 1.9.5 で
# "Invalid code signature" になった。pixinsight-handbook の lessons.md）
SIGNATURE="${SCRIPT_DIR}/javascript/StarPinWCS.xsgn"
# 署名の対象になるファイル（本体と、本体が #include するもの）
SIGNED_SOURCES=(
    "${MAIN_SCRIPT}"
    "${SCRIPT_DIR}/javascript/wcs_math.js"
    "${SCRIPT_DIR}/javascript/wcs_keywords.js"
    "${SCRIPT_DIR}/javascript/catalog_data.js"
    "${SCRIPT_DIR}/javascript/sesame_search.js"
)
# 許可するのは同じディレクトリのファイル名だけの #include。それ以外（"../"、絶対パス、
# <...>、サブディレクトリ経由）は PixInsight 同梱ファイルを取り込みうるので止める
if grep -nE '^[[:space:]]*#include' "${SIGNED_SOURCES[@]}" \
        | grep -vE ':[[:space:]]*#include[[:space:]]+"[A-Za-z0-9_]+\.(js|jsh)"'; then
    echo "ERROR: 同じディレクトリ以外のファイルを #include しています（上の行）。署名が PixInsight の版に縛られます" >&2
    exit 1
fi
# 本体が #include するのは上の 4 本だけであること（増えたら SIGNED_SOURCES に足す）
INCLUDED=$( (grep -hE '^[[:space:]]*#include' "${MAIN_SCRIPT}" || true) | sed -E 's/.*"([^"]+)".*/\1/' | sort | tr '\n' ' ')
if [ "${INCLUDED}" != "catalog_data.js sesame_search.js wcs_keywords.js wcs_math.js " ]; then
    echo "ERROR: 本体の #include が想定と違う: ${INCLUDED}（SIGNED_SOURCES を見直すこと）" >&2
    exit 1
fi
# include 先がさらに #include すると、そのファイルが新旧の判定から漏れるので止める
if grep -nE '^[[:space:]]*#include' "${SIGNED_SOURCES[@]:1}"; then
    echo "ERROR: include 先がさらに #include しています（上の行）。SIGNED_SOURCES に足してから検査を見直すこと" >&2
    exit 1
fi
if [ ! -f "${SIGNATURE}" ]; then
    echo "ERROR: ${SIGNATURE} がありません。先に署名してください" >&2
    exit 1
fi
for SRC in "${SIGNED_SOURCES[@]}"; do
    if [ "${SIGNATURE}" -ot "${SRC}" ]; then
        echo "ERROR: 署名が $(basename "${SRC}") より古い。署名し直してください" >&2
        exit 1
    fi
done
# mtime の比較は完全ではない（clone 直後など）。最後の砦は配信前の
# Security.getScriptSignature() による検証（pixinsight-handbook/docs/release.md）

# 1. repository/ ディレクトリ作成
mkdir -p "${REPO_DIR}"

# 2. 一時ディレクトリに PixInsight インストール構造を作成
rm -rf "${TMPDIR_BASE}"
mkdir -p "${TMPDIR_BASE}/src/scripts/${PACKAGE_NAME}"

# 3. JavaScript ファイルをコピー
cp "${SCRIPT_DIR}/javascript/StarPinWCS.js"          "${TMPDIR_BASE}/src/scripts/${PACKAGE_NAME}/"
cp "${SCRIPT_DIR}/javascript/StarPinWCS.xsgn"        "${TMPDIR_BASE}/src/scripts/${PACKAGE_NAME}/"
# 同梱ドキュメント（外部プログラム・通信先・書き込むファイル。CPD 規則 6.1）
cp "${SCRIPT_DIR}/javascript/README.txt"             "${TMPDIR_BASE}/src/scripts/${PACKAGE_NAME}/"
cp "${SCRIPT_DIR}/javascript/wcs_math.js"            "${TMPDIR_BASE}/src/scripts/${PACKAGE_NAME}/"
cp "${SCRIPT_DIR}/javascript/wcs_keywords.js"        "${TMPDIR_BASE}/src/scripts/${PACKAGE_NAME}/"
cp "${SCRIPT_DIR}/javascript/catalog_data.js"        "${TMPDIR_BASE}/src/scripts/${PACKAGE_NAME}/"
cp "${SCRIPT_DIR}/javascript/sesame_search.js"       "${TMPDIR_BASE}/src/scripts/${PACKAGE_NAME}/"

echo "ファイルをコピーしました:"
ls -la "${TMPDIR_BASE}/src/scripts/${PACKAGE_NAME}/"

# 4. 現バージョン zip を作成（同名ファイルのみ削除して再生成）
rm -f "${REPO_DIR}/${ZIP_NAME}"
cd "${TMPDIR_BASE}"
zip -r "${REPO_DIR}/${ZIP_NAME}" src/
cd "${SCRIPT_DIR}"

echo "zip を作成しました: repository/${ZIP_NAME}"

# 5. SHA1 計算
SHA1=$(shasum "${REPO_DIR}/${ZIP_NAME}" | awk '{print $1}')
echo "SHA1: ${SHA1}"

# 6. 現在日付
RELEASE_DATE=$(date +%Y%m%d)

# 7. updates.xri を生成
#
# <remove> は、更新のときに旧スクリプトのフォルダを消す（PixInsight の更新の仕組み。
# PIRepositoryReference の lbl_xri_package_remove）。パスは PixInsight のインストール先からの
# 相対で、カンマで区切る。無い項目は無視される（更新のログに警告が出る）。
# **誤ると PixInsight のインストールを壊しうる**ので、書き換えたらサンドボックスの
# 更新リポジトリで試すこと。消すのは、名前を改めた前の StarPinWCS と、廃止した Split だけ
REMOVE_ITEMS="src/scripts/ManualImageSolver,src/scripts/SplitImageSolver"
cat > "${REPO_DIR}/updates.xri" << XMLEOF
<?xml version="1.0" encoding="UTF-8"?>
<xri version="1.0">
   <description>
      <title>StarPinWCS</title>
      <brief_description>Manual star-pinning WCS solver for PixInsight</brief_description>
   </description>
   <platform os="all" arch="noarch" version="${CURRENT_VERSION_RANGE}">
      <package fileName="${ZIP_NAME}"
               sha1="${SHA1}"
               type="script"
               releaseDate="${RELEASE_DATE}">
         <title>StarPinWCS</title>
         <remove>${REMOVE_ITEMS}</remove>
         <description>
            <p>Pin stars to their sky coordinates by hand and compute a WCS solution (formerly ManualImageSolver).</p>
         </description>
      </package>
   </platform>
</xri>
XMLEOF

echo "updates.xri を生成しました"

# 8. 一時ディレクトリ削除
rm -rf "${TMPDIR_BASE}"

echo ""
echo "=== ビルド完了 ==="
echo "  ${REPO_DIR}/${ZIP_NAME} (current, ${CURRENT_VERSION_RANGE})"
echo "  ${REPO_DIR}/updates.xri"
echo "  SHA1 (current): ${SHA1}"
