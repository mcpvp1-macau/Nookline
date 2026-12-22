# Security · 安全与隐私

Please use [private vulnerability reporting](https://github.com/mcpvp1-macau/Nookline/security/advisories/new) for security issues. Include the affected revision, deployment mode, expected behavior and a minimal synthetic example. Do not send credentials or personal data. Fixes target the latest main branch.

发现安全问题请使用 [GitHub 私密漏洞报告](https://github.com/mcpvp1-macau/Nookline/security/advisories/new)。只附脱敏复现方式、版本和受影响范围。不要在公开 Issue 中提供令牌、截图、家庭成员信息、体重记录或日志原件。

- 默认服务仅供可信本机使用。能访问本地服务的进程能读取全部已接入指标。这里没有多用户角色或逐设备权限。
- 只读挂载不会隐藏文件内容。隔离 HA 数据目录，避免挂载家目录。API 模式使用独立低权限用户，定期轮换令牌。
- 远程身份校验依赖 Tailscale Serve 提供的可信身份头。不要将面板直接暴露到公网，或信任任意来源传来的请求头。
- 体重 CSV 是明文文件。限制目录权限，加密备份。Scriptable 缓存最近一次环境读数，设备桌面可能显示敏感内容。
- 如果误发密钥，先撤销或轮换凭据，再清理历史与缓存。仅删除当前分支的文件无法消除已有副本。
