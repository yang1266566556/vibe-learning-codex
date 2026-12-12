# Vibe Learning · Windows / Codex

用一个本地网页，把问题交给 Codex，再把解释和图放在一起。这个仓库是 [Vibe Learning](https://github.com/Tasihi89/vibe-learning) 的**非官方 Windows 优先适配**，不是 Codex 官方组件，也不是上游的 Codex 版本。

## 快速开始

在 Windows PowerShell 中确认 `node --version` 和 `codex --version` 可用。运行 `codex login status` 查看登录状态；尚未登录时，用 `codex login` 完成现有账号登录。上面的步骤不需要在学习页输入 API Key。

从这个仓库根目录启动：

```powershell
node .\app\serve.mjs
```

如果没有自动打开浏览器，访问 [127.0.0.1:4178](http://127.0.0.1:4178/)。用 `node .\app\serve.mjs stop` 停止服务，不会删除学习记录。

### 可选：作为 Codex Skill 使用

在仓库根目录运行 `powershell -NoProfile -File .\install-skill.ps1`，然后在新 Codex 会话里输入 `$vibe-learning`。安装脚本不会覆盖已有同名技能，只复制 Skill 和运行文件。也可完全跳过安装，直接用上面的 Node 命令。

## 它怎么工作

浏览器学习页 → 本机 Node 服务 → 已登录的 Codex CLI → Markdown 解释和经清理的 SVG → 回到浏览器。

- 网页仅监听本机回环地址。Codex 问答仍需要能连到 Codex 服务，并消耗登录账号的可用额度。
- 这版不启用本地命令执行和项目文件读写工具。问题与必要的对话上下文会交给 Codex 处理，网页服务会把学习记录存到本机。
- 默认数据目录是用户主目录下的 `.vibe-learning-codex`；旧版学习数据不自动迁移。
- 如 4178 端口已占用，可在 PowerShell 中设置 `$env:VIBE_LEARNING_PORT='4180'` 再启动，停止时用相同的端口环境变量。
- 若 Codex 提示用量不足，等额度恢复后再试。无需更换账号设置。网页能打开不代表模型调用已成功。
- 首页直接回答第一问，不同时启动另一轮开题生成；CLI 给出完整消息时就会展示，不再等 CLI 退出。不同账号和问题的实际等待时间不同。
- 分步说明在图外，翻页只保留当前说明。自测卡片在答案末尾，展开可看参考答案与解析，不是自动判分。

## 验证与来源

`node .\app\compat-test.mjs` 检查输出、额度错误和取消逻辑。它使用模拟输入，不能代替真实 Codex 问答。Windows 环境的一次隔离浏览器实测：Codex 返回了二分查找讲解和 SVG 分步图，图解约 29 秒出现，约 33 秒完成并验证刷新后仍可查看。该样本用于确认端到端可用，不代表典型耗时。

保留原项目的 [MIT 许可证](LICENSE)。上游基线见 [UPSTREAM-COMMIT.txt](app/UPSTREAM-COMMIT.txt)，第三方前端依赖及许可证见 [vendor 说明](app/vendor/README.md)。适配保留上游学习界面，替换模型调用并提供 Windows 启动方式。
