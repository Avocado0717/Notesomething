<h1 align="center">NoteSomething</h1>

<p align="center"><strong>把一个想法，拆成可以勾掉的下一步。</strong></p>
<p align="center">用图谱看清任务的层级，用大纲快速整理，把今天要做的事放到「接下来做」。</p>

<p align="center">
  <a href="./README.md"><img src="./docs/images/language-zh-selected.png" width="108" height="34" alt="简体中文（当前语言）"></a>
  <a href="./README.en.md" lang="en"><img src="./docs/images/language-en-switch.png" width="108" height="34" alt="Read in English"></a>
</p>

<p align="center">
  <a href="https://www.notesomething.com"><img src="./docs/images/try-zh.png" width="143" height="38" alt="在线体验 NoteSomething"></a>
</p>

<p align="center">
  <a href="#本地运行">本地运行</a>
  &nbsp;·&nbsp;
  <a href="#自托管">自托管</a>
</p>

<p align="center">
  <a href="https://www.notesomething.com"><img src="./docs/images/overview-zh.png" width="100%" alt="打开 NoteSomething。图谱和大纲展示同一个网站上线计划，已标记的「检查移动端」同时出现在「接下来做」。"></a>
</p>

<details>
<summary><strong>看动图 · 展开分支、标记下一步、勾选完成</strong></summary>

<p align="center">
  <img src="./docs/images/workflow-zh.gif" width="769" alt="展开网站上线计划，给「检查移动端」加书签，再从「接下来做」里勾选完成。">
</p>

</details>

## 从一个想法开始

1. **拆成几步。** 新建待办后，点「+」添加子项，或一次粘贴带缩进的多行文字。保存前可以调整层级、拖动草稿和补充正文。
2. **整理分支。** 图谱和大纲共享同一组待办。点数字展开，点标题看详情。拖着六点手柄可以移动整条分支，放在另一项中间就成为它的子项。
3. **挑出下一步。** 给想先做的事加书签，顶部的「接下来做」就会集中显示这些事项。带截止日期的未完成事项也会出现在这里，每周循环的待办会在指定日期重新加入。

打开网页即可开始，登录后可跨设备同步。「数据」里可以导出 Markdown 或 JSON，也可以找回误删的分支。

<details>
<summary><strong>键盘操作与导出格式</strong></summary>

- 按 <kbd>N</kbd> 新建待办，按 <kbd>/</kbd> 搜索标题。
- 批量录入时按 <kbd>Enter</kbd> 新增一行，按 <kbd>Tab</kbd> 或 <kbd>Shift</kbd> + <kbd>Tab</kbd> 调整缩进。
- 聚焦待办的六点手柄后，按 <kbd>↑</kbd> 或 <kbd>↓</kbd> 在同级移动，按 <kbd>←</kbd> 或 <kbd>→</kbd> 调整层级。

Markdown 保留层级、正文、完成状态和截止日期。JSON 还保留内部 ID、时间记录、「接下来做」标记、循环设置和回收站内容。

</details>

## 本地运行

NoteSomething 使用原生 HTML、CSS 和 JavaScript。进入项目目录后启动静态服务器，无需安装前端依赖或构建。

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

打开 [http://127.0.0.1:8080](http://127.0.0.1:8080)。首次访问有三条可编辑的示例待办。未登录时，待办、回收站和视图设置保存在当前浏览器和网址下。

登录后，待办、「接下来做」和回收站同步到 Supabase PostgreSQL，视图设置仍保存在当前浏览器。可通过右上角账号面板导入当前网址下的本地待办，每个账号在当前浏览器可导入一次，原记录会保留。需要更换 Google 账号时，在同一面板点击「切换账号」。

## 自托管

<details>
<summary><strong>配置 Supabase 和 Google 登录</strong></summary>

1. 创建 Supabase 项目，在 SQL Editor 中按文件名顺序运行 [supabase/migrations](./supabase/migrations/) 下尚未应用的迁移。迁移会建立数据表、导入函数和行级权限。
2. 在 Google Cloud Console 配置 Google Auth Platform，创建 **Web application** 类型的 OAuth 客户端。把 Supabase **Authentication → Providers → Google** 中的 Callback URL 添加到 Google 的 **Authorized redirect URIs**。如果 Google 应用处于 Testing 状态，在 Audience 中添加测试账号。
3. 在 Supabase 中启用 Google provider，填写 Google OAuth Client ID 和 Client Secret。Client Secret 仅填入 Supabase 控制台。
4. 在 Supabase **Authentication → URL Configuration** 中把 Site URL 设为上线域名。把线上网址和实际使用的本地预览网址加入 Redirect URLs，例如 `https://www.notesomething.com/` 和 `http://127.0.0.1:8080/`。如果也使用 `http://localhost:8080/`，请单独添加。
5. 在 [cloud-config.js](./cloud-config.js) 中填写 Supabase Project URL 和 Publishable key（`sb_publishable_…`）。该文件会随网页发布，只填入公开密钥。
6. 用 Google 登录，创建带子项和正文的待办。换一个浏览器登录同一账号，确认能看到记录，再用第二个账号验证工作区隔离。

[Supabase Google 登录设置](https://supabase.com/docs/guides/auth/social-login/auth-google) · [配置登录跳转地址](https://supabase.com/docs/guides/auth/redirect-urls)

</details>

<details>
<summary><strong>发布到 Cloudflare Pages</strong></summary>

将 `index.html`、`styles.css`、`i18n.js`、`app.js`、`cloud.js` 和填写好的 `cloud-config.js` 发布到支持 HTTPS 的静态托管服务。使用 Cloudflare Pages Direct Upload 时，可以把这六个文件打包成 ZIP 上传。

绑定自定义域名并按托管服务指引配置 DNS。HTTPS 可用后，用线上网址验证 Google 登录和保存。首次导入本地待办时，要回到原来保存记录的网址，在账号面板发起导入。

此仓库的 [Deploy NoteSomething](./.github/workflows/deploy.yml) 工作流在推送到 `main` 时，使用 Wrangler 发布到 `notesomething` Pages 项目。也可以在 **Actions → Deploy NoteSomething → Run workflow** 手动发布 `main`。

在 GitHub 仓库的 **Settings → Secrets and variables → Actions** 中设置变量 `CLOUDFLARE_ACCOUNT_ID` 和密钥 `CLOUDFLARE_API_TOKEN`。为托管该项目的 Cloudflare 账号创建权限为 **Account → Cloudflare Pages → Edit** 的令牌，并将令牌值存入 GitHub Actions 密钥。

</details>

<details>
<summary><strong>数据记录细节</strong></summary>

同名待办各自保存，改名和移动都会保留原记录。删除一项会把整条分支移入回收站，可立即撤销或稍后恢复。如果上一级也已删除，请先恢复上一级。

图谱默认只显示最上层待办，展开后可以横向滚动查看较长分支。已完成事项排在同级未完成事项之后。在「接下来做」中可完成事项、取消书签或跳回原分支。完成事项会自动清除书签。

Supabase 记录待办首次写入云端的时间（`created_at`），以及最近一次实际修改标题、正文或完成状态的时间（`updated_at`）。勾选时写入 `completed_at`，取消勾选时清空，再次完成时重新记录。旧记录和导入前已完成的事项可能缺少历史时间。

</details>

## 产品参考

大纲、层级任务和界面设计参考了 [幕布](https://mubu.com/home)、[Workflowy](https://workflowy.com/)、[Todoist](https://www.todoist.com/zh-CN/features) 和 [Linear](https://linear.app/)。
