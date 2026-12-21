# NoteSomething

用图谱整理待办。首次打开只显示最上层的记录，点击右侧数字逐层展开。点击节点标题可查看完整标题和内容。节点上的 `+` 添加子项，复选框完成或恢复单条事项。分支伸出画布时可以横向滚动。也可以切换到大纲视图，两种视图使用同一份记录。

新建待办和添加子项都支持批量录入。按 Enter 加一行，按 Tab 缩进到上一条下面，按 Shift+Tab 提升一级。粘贴带缩进的多行文本也能建立层级。保存前也可以拖动左侧手柄，调整草稿和它的子项。显示在每行右侧的按钮可以添加正文、调整层级或移除草稿。点击保存后，一次写入这一组待办。

拖动待办左侧的六点手柄，可在图谱或大纲中移动整条分支。放到另一条待办的上方或下方调整顺序，放到中间设为它的子项。也可以聚焦手柄后使用上下方向键在同级移动，用左右方向键调整层级。已完成事项仍排在同级未完成事项之后。

点击待办旁的书签，事项就会出现在主页面顶部的「接下来做」。再点一次书签可移出，也可以从这里勾选完成或跳回原分支。完成事项时会自动清除书签。删除会把整条分支移到回收站，刚删掉时可以点击「撤销」，之后也可以从「数据」恢复。如果上一级也已删除，先恢复上一级。

通过「数据」下载 Markdown 或 JSON。Markdown 包含在用的待办、子项、正文和完成状态。JSON 还包含待办的内部 ID、已记录的时间、「接下来做」标记和回收站内容。

## 本地预览

在项目目录运行以下命令，然后打开 [http://localhost:8080](http://localhost:8080)。

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

未登录时，首次打开会显示三条可编辑的示例待办。待办、回收站和视图设置保存在当前浏览器和网址下。登录后，待办、「接下来做」和回收站保存在 Supabase PostgreSQL，视图设置保存在当前浏览器。登录后可以从右上角账号面板导入当前网址下已有的本地待办，每个账号在这个浏览器可导入一次，导入会保留原记录。

同名待办各自保存，改名和移动都会保留原记录。登录后可以在右上角账号面板点击「切换账号」，重新打开 Google 账号选择页。

## 配置数据库和 Google 登录

1. 创建 Supabase 项目。在 SQL Editor 中按文件名顺序运行 `supabase/migrations/` 下尚未应用的 SQL 文件。迁移会建立数据表、导入函数和行级权限，每个账号只能访问自己的记录。
2. 在 Google Cloud Console 配置 Google Auth Platform，并创建 **Web application** 类型的 OAuth 客户端。将 Supabase 的 **Authentication → Providers → Google** 页面显示的 Callback URL 填入 Google 的 **Authorized redirect URIs**，通常为 `https://<project-ref>.supabase.co/auth/v1/callback`。如果 Google 应用处于 Testing 状态，在 Audience 中添加实际登录的 Google 邮箱为测试用户。
3. 在 Supabase 的 Google provider 页面启用 Google，填写 Google OAuth Client ID 和 Client Secret。Client Secret 只填入 Supabase 控制台。
4. 在 Supabase 的 **Authentication → URL Configuration** 中将 Site URL 设为 `https://www.notesomething.com`，并在 Redirect URLs 添加 `https://www.notesomething.com/` 和 `http://localhost:8080/`。通过 `127.0.0.1` 预览时，另加 `http://127.0.0.1:8080/`。
5. 在 `cloud-config.js` 填写 Supabase 的 Project URL 和 Publishable key（`sb_publishable_…`）。网页使用公开密钥，访问权限由登录会话和数据库策略管理。请勿填入 Supabase Secret key、`service_role` key 或 Google Client Secret。
6. 用 Google 登录，在导图里创建一条带子项和内容的记录。换一个浏览器登录同一账号，检查两处都能读到记录。用第二个测试账号确认工作区是独立的。

[Supabase Google 登录设置](https://supabase.com/docs/guides/auth/social-login/auth-google) · [登录跳转地址配置](https://supabase.com/docs/guides/auth/redirect-urls)

### 待办时间记录

登录后，Supabase 记录每条待办和子项首次存入云端的时间（`created_at`，含本地导入），以及最近一次实际修改标题、正文或完成状态的时间（`updated_at`）。勾选完成会写入 `completed_at`，恢复为待完成时会清空，再次完成时会记录新的时间。旧记录及导入前已完成的事项可能缺少历史时间，这些字段保留为空。

## 上线

1. 将 `index.html`、`styles.css`、`i18n.js`、`app.js`、`cloud.js` 和填写好的 `cloud-config.js` 发布到支持 HTTPS 的静态网站托管服务，无需构建步骤。使用 Cloudflare Pages 的 Direct Upload 时，可以上传包含这六个文件的 ZIP。
2. 在托管服务中添加自定义域名 `www.notesomething.com`，然后按服务提供的目标值添加 `www` 的 DNS 记录。
3. 等托管服务签发证书后，通过 `https://www.notesomething.com` 验证真实 Google 登录和保存。首次导入要打开原来保存记录的网址，登录同一 Google 账号后从账号面板执行导入。

### GitHub Actions 自动部署

推送到 `main` 时，GitHub Actions 会用 Wrangler 把上述六个静态文件发布到现有的 `notesomething` Pages 项目。也可以在仓库的 **Actions → Deploy NoteSomething → Run workflow** 手动发布 `main`。

在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中设置变量 `CLOUDFLARE_ACCOUNT_ID`，并添加密钥 `CLOUDFLARE_API_TOKEN`。在 Cloudflare 为托管该项目的账号创建令牌，权限选 **Account → Cloudflare Pages → Edit**。令牌值只保存到 GitHub Actions 的密钥设置中。

## 产品参考

- 国内的幕布用树状大纲拆解想法，也提供思维导图。本站借鉴了缩进和层级组织方式。 [幕布官网](https://mubu.com/home)
- 国外的 Workflowy 把笔记和待办放进能逐层缩进的同一份列表。本站借鉴了大纲内直接添加子项的方式。 [Workflowy 官网](https://workflowy.com/)
- 国外的 Todoist 提供子任务、完成记录和过滤视图。本站采用独立勾选和待完成、已完成视图。 [Todoist 功能页](https://www.todoist.com/zh-CN/features)

界面借鉴 Linear 的细边框、圆角和清晰的主操作，使用浅底与深绿配色。 [Linear](https://linear.app/)
