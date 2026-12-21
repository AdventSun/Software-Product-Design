#!/bin/bash
set -euo pipefail
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
repo="AdventSun/Software-Product-Design"

if ! command -v gh >/dev/null; then
  echo "请先安装 GitHub CLI（brew install gh），再执行 gh auth login。"
  exit 1
fi

echo "准备发布 $repo 的远程 main 分支。未推送或仅在 dev 的修改不会发布。"
if ! url=$(gh variable get HOTEL_URL --repo "$repo" --json value --jq '.value'); then
  echo "请检查 gh auth login 登录状态、仓库权限和仓库变量 HOTEL_URL。"
  exit 1
fi
url=${url%/}
if [[ ! "$url" =~ ^https?://[a-zA-Z0-9.-]+(:[0-9]+)?$ ]]; then
  echo "HOTEL_URL 应为网站根地址，例如 https://hotel.example.com 或 http://服务器IP:8080"
  exit 1
fi

# 只跟踪这一次手动触发返回的运行 ID，避免同时发布时跟错任务。
run_id=$(gh api --method POST "repos/$repo/actions/workflows/deploy-hotel.yml/dispatches" \
  -H "X-GitHub-Api-Version: 2026-03-10" -f ref=main --jq '.workflow_run_id')
if [[ ! "$run_id" =~ ^[0-9]+$ ]]; then
  echo "未获得运行编号，请先查看 https://github.com/$repo/actions"
  exit 1
fi
echo "本次发布记录 https://github.com/$repo/actions/runs/$run_id"
if ! gh run watch "$run_id" --repo "$repo" --exit-status; then
  echo "未确认发布成功，请查看上面的发布记录。"
  exit 1
fi

echo "管理端 $url/admin/"
echo "客人端 $url/guest/"
open "$url/admin/" "$url/guest/"
