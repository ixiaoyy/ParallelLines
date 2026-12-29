"""圈子后端应用。包导入不创建连接或注册路由。"""

import os

# 整体圈子与旧空间候选共用一个连接名额，不运行两套入口。
PROJECT_MODE = os.getenv("PROJECT_ROUTES") == "v1"
SOCKET_PATH = ("/run/parallellines-projects/community/run/api.sock"
               if PROJECT_MODE else "/run/parallellines-community-api/api.sock")
REVISION_HEADER = "X-Community-Revision"
