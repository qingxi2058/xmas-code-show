#!/bin/bash
# 双击运行：启动本地服务并打开浏览器
cd "$(dirname "$0")"
PORT=8848
echo "🎄 圣诞树已启动： http://localhost:$PORT  （关闭此窗口即停止）"
(sleep 1; open -a "Google Chrome" "http://localhost:$PORT" 2>/dev/null || open "http://localhost:$PORT") &
python3 -m http.server $PORT
