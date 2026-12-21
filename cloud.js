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

async function loadCloudItems(client, owner) {
  const rows = await cloudResult(client.rpc('read_ideas', { owner }));
  return buildCloudItems(rows);
}

function buildCloudItems(rows) {
  const items = new Map(rows.map(({ id, title, content, done }) => [id, { id, title, content, done, children: [] }]));
  const roots = [];
  for (const { id, parent_id } of rows) {
    const siblings = parent_id ? items.get(parent_id).children : roots;
    siblings.push(items.get(id));
  }
  return roots;
}
