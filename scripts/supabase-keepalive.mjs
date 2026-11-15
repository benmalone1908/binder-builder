// Free-tier Supabase projects pause after a week with no activity. This makes one
// small read against the project so a quiet stretch never looks like abandonment.
// Run on a schedule by .github/workflows/supabase-keepalive.yml.

import { readFile } from "node:fs/promises";

// The app's own client file is the single source for the project URL and the
// publishable key (the same values the browser bundle ships), so a key rotation
// only has to happen in one place.
const CLIENT_FILE = new URL("../src/integrations/supabase/client.ts", import.meta.url);

function readConstant(source, name) {
  const match = source.match(new RegExp(`const ${name}\\s*=\\s*["']([^"']+)["']`));
  if (!match) throw new Error(`Could not find ${name} in ${CLIENT_FILE.pathname}`);
  return match[1];
}

const source = await readFile(CLIENT_FILE, "utf8");
const url = readConstant(source, "SUPABASE_URL");
const key = readConstant(source, "SUPABASE_PUBLISHABLE_KEY");

// library_sets is readable by anyone, so this needs no sign-in and touches no user data.
const response = await fetch(`${url}/rest/v1/library_sets?select=id&limit=1`, {
  headers: { apikey: key, Authorization: `Bearer ${key}` },
});

if (!response.ok) {
  // A paused project answers with an error; failing here makes GitHub email the repo owner.
  console.error(`Keep-alive failed: ${response.status} ${response.statusText}`);
  console.error(await response.text());
  process.exit(1);
}

const rows = await response.json();
console.log(`Supabase answered ${response.status}; read ${rows.length} row(s). Project is awake.`);
