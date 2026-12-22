<h1 align="center">NoteSomething</h1>

<p align="center"><strong>Turn an idea into a next step you can check off.</strong></p>
<p align="center">See how tasks fit together in a map, organize them in an outline, and move what matters today into Up next.</p>

<p align="center">
  <a href="./README.md" lang="zh-CN"><img src="./docs/images/language-zh-switch.png" width="108" height="34" alt="阅读简体中文版"></a>
  <a href="./README.en.md"><img src="./docs/images/language-en-selected.png" width="108" height="34" alt="English (current language)"></a>
</p>

<p align="center">
  <a href="https://www.notesomething.com"><img src="./docs/images/try-en.png" width="143" height="38" alt="Try NoteSomething online"></a>
</p>

<p align="center">
  <a href="#run-locally">Run locally</a>
  &nbsp;·&nbsp;
  <a href="#self-hosting">Self-hosting</a>
</p>

<p align="center">
  <a href="https://www.notesomething.com"><img src="./docs/images/overview-en.png" width="100%" alt="Open NoteSomething. The idea map and outline show the same site launch plan. The bookmarked Test on mobile task also appears in Up next."></a>
</p>

<details>
<summary><strong>Watch the demo · Expand a branch, pick a next step, and check it off</strong></summary>

<p align="center">
  <img src="./docs/images/workflow-en.gif" width="769" alt="Open a site launch branch, bookmark Test on mobile, then check it off from Up next.">
</p>

</details>

## Start with one idea

1. **Break it into steps.** Add a task, then use the plus button to add subtasks or paste an indented list. Before saving, you can change the nesting, drag drafts into order, and add notes.
2. **Organize the branch.** The idea map and outline share the same tasks. Click a number to expand a branch or a title to open its details. Drag the six-dot handle to move the whole branch, or drop it onto a task to make it a subtask.
3. **Pick what to do next.** Bookmark tasks to collect them in Up next. Incomplete tasks with deadlines also appear there, and weekly tasks return on the days you chose.

You can start right away and sign in to sync across devices. Open **Data** to export Markdown or JSON, or recover a deleted branch.

<details>
<summary><strong>Keyboard shortcuts and export formats</strong></summary>

- Press <kbd>N</kbd> to add a task or <kbd>/</kbd> to search titles.
- In the batch editor, press <kbd>Enter</kbd> for a new line and <kbd>Tab</kbd> or <kbd>Shift</kbd> + <kbd>Tab</kbd> to change the indentation.
- With a task's six-dot handle focused, use <kbd>↑</kbd> or <kbd>↓</kbd> to reorder it at the same level and <kbd>←</kbd> or <kbd>→</kbd> to change its nesting level.

Markdown preserves nesting, notes, completion status, and deadlines. JSON also includes internal IDs, timestamps, Up next markers, recurrence settings, and trashed items.

</details>

## Run locally

NoteSomething uses vanilla HTML, CSS, and JavaScript. Start a static server from the project directory. There are no frontend dependencies to install or assets to build.

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080). The first visit opens with three editable sample tasks. When signed out, tasks, the trash, and view settings are stored in the current browser for that address.

After sign-in, tasks, Up next, and the trash sync to Supabase PostgreSQL. View settings stay in the current browser. Open the account panel to import tasks saved locally at the current address. Each account can import once per browser, and the original records are preserved. Use **Switch account** in the same panel to choose a different Google account.

## Self-hosting

<details>
<summary><strong>Configure Supabase and Google sign-in</strong></summary>

1. Create a Supabase project. In the SQL Editor, run the pending [Supabase migrations](./supabase/migrations/) in filename order. They create the tables, the import function, and row-level access policies.
2. Set up Google Auth Platform in Google Cloud Console and create an OAuth client of type **Web application**. Copy the callback URL from Supabase **Authentication → Providers → Google** to Google's **Authorized redirect URIs**. If the app is in Testing, add your test accounts under Audience.
3. Enable the Google provider in Supabase. Enter the Google OAuth client ID and client secret there. Keep the client secret in the Supabase console.
4. In Supabase **Authentication → URL Configuration**, set the Site URL to your production domain. Add the production URL and the exact address used for local previews to Redirect URLs, for example `https://www.notesomething.com/` and `http://127.0.0.1:8080/`. Add `http://localhost:8080/` separately if you also use it.
5. Set the Supabase project URL and publishable key (`sb_publishable_…`) in [cloud-config.js](./cloud-config.js). This file ships with the webpage, so it should contain only the public key.
6. Sign in with Google and create a task with a note and a subtask. Sign into the same account in another browser to check sync, then use a second account to verify that workspaces are isolated.

[Supabase Google sign-in setup](https://supabase.com/docs/guides/auth/social-login/auth-google) · [Configure redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)

</details>

<details>
<summary><strong>Deploy to Cloudflare Pages</strong></summary>

Publish `index.html`, `styles.css`, `i18n.js`, `app.js`, `cloud.js`, and the configured `cloud-config.js` to a static host with HTTPS. For Cloudflare Pages Direct Upload, put these six files into a ZIP archive.

Attach your custom domain and configure DNS using your host's instructions. After HTTPS is active, verify Google sign-in and saving on the production URL. To import existing local tasks, open the original address where they were saved and use the account panel there.

This repository's [Deploy NoteSomething](./.github/workflows/deploy.yml) workflow uses Wrangler to publish to the `notesomething` Pages project when changes are pushed to `main`. You can also deploy `main` from **Actions → Deploy NoteSomething → Run workflow**.

Under **Settings → Secrets and variables → Actions** in the GitHub repository, add the variable `CLOUDFLARE_ACCOUNT_ID` and secret `CLOUDFLARE_API_TOKEN`. Create the token for the Cloudflare account hosting the project with **Account → Cloudflare Pages → Edit** permission, then store its value in the GitHub Actions secret.

</details>

<details>
<summary><strong>Data behavior</strong></summary>

Tasks with the same title are stored separately. Renaming or moving a task keeps its record. Deleting a task moves its entire branch to the trash. You can undo the deletion immediately or restore it later. If the parent was also deleted, restore it first.

The idea map opens with top-level tasks visible. Expand a branch and scroll horizontally to see items farther across. Completed tasks are listed after incomplete tasks at the same level. From Up next you can complete a task, remove its bookmark, or jump back to its branch. Completing a task removes its bookmark automatically.

Supabase records when a task first reaches the cloud (`created_at`) and when its title, notes, or completion status last changed (`updated_at`). Checking off a task sets `completed_at`. Reopening clears it, and completing it again records a new time. Older records and tasks completed before import may lack historical timestamps.

</details>

## Inspiration

The outline, nested tasks, and interface draw on [Mubu](https://mubu.com/home), [Workflowy](https://workflowy.com/), [Todoist](https://www.todoist.com/features), and [Linear](https://linear.app/).
