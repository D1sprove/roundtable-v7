# 七人同行 · 九环终战（Railway 多人版）
将本包根目录的全部文件和 saga 目录放在原 GitHub 仓库根目录并提交；Railway 使用仓库中的 Dockerfile 构建。保留原服务、域名和 /data 挂载卷，ROOM_DB 使用 /data/rooms.sqlite。原有房间沿用原模式；创建新房时选择「七人同行 · 九环终战（75幕）」。
模型使用服务变量 ROOM_AI_KEY、ROOM_AI_BASE_URL、ROOM_AI_MODEL。API 密钥仅在服务端设置。登录后创建房间并分享邀请链接，其他玩家登录加入。每次连续生成最多五幕，每幕分别存档；保持发起生成的页面打开。群聊和反馈会提供给下一幕，角色档案和正文对同房间玩家同步。运行单实例以使用同一份 SQLite 存档。
