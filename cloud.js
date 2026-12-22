'use strict';

async function connectCloud({ url, publishableKey }) {
  if (!url || !publishableKey) return null;
  const script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/dist/umd/supabase.js';
  script.integrity = 'sha384-sLWJsCmP+Z4Qn+HgF7Hi64Djta4fZMu0fcgi3uUL3GFV/ubx2G86LPOuMf7+ZIyX';
  script.crossOrigin = 'anonymous';
  await new Promise((resolve, reject) => {
    script.onload = resolve;
    script.onerror = () => reject(new Error('Could not load the sign-in service'));
    document.head.append(script);
  });
  return window.supabase.createClient(url, publishableKey, { auth: { flowType: 'pkce' } });
}

async function cloudResult(request) {
  const { data, error } = await request;
  if (error) throw error;
  return data;
}

async function loadCloudWorkspace(client, owner) {
  const rows = await cloudResult(client.rpc('read_idea_rows', { owner, include_deleted: true }));
  return buildCloudWorkspace(rows);
}

function buildCloudItems(rows) {
  const items = new Map(rows.map(({ id, title, content, done, created_at, updated_at, completed_at, next_at, deadline, repeat_days, repeat_last_on }) => [
    id, {
      id, title, content, done, createdAt: created_at, updatedAt: updated_at, completedAt: completed_at,
      nextAt: next_at, deadline: deadline ?? null, repeatDays: repeat_days ?? [], repeatLastOn: repeat_last_on ?? null, children: [],
    },
  ]));
  const roots = [];
  for (const { id, parent_id } of rows) {
    const siblings = parent_id ? items.get(parent_id).children : roots;
    siblings.push(items.get(id));
  }
  return roots;
}

function buildCloudWorkspace(rows) {
  const deleted = new Map(rows.filter((row) => row.deleted_at).map((row) => [row.id, row.deleted_at]));
  const trash = [];

  function separate(items, parentId = null) {
    return items.filter((item, index) => {
      item.children = separate(item.children, item.id);
      if (!deleted.has(item.id)) return true;
      trash.push({ item, parentId, index, deletedAt: deleted.get(item.id) });
      return false;
    });
  }

  return { items: separate(buildCloudItems(rows)), trash };
}
