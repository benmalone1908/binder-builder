// Supabase pauses a free-tier project that shows low database activity over a week.
// Its docs put the bar at "a few user requests to the database each day"; a single
// request twice a week was tried first and the project was paused anyway. Each run
// makes several small reads, and the workflow runs it several times a day.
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

// Reads the app itself makes: the library tables are readable without signing in, so
// these touch no user data. Each one is a separate query against the database.
const READS = [
  "library_sets?select=id&limit=1",
  "library_sets?select=id,name,year&order=year.desc&limit=5",
  "library_checklist_items?select=id&limit=1",
  "library_checklist_items?select=id,card_number&order=id.desc&limit=5",
];

let failed = false;
for (const read of READS) {
  let response;
  try {
    response = await fetch(`${url}/rest/v1/${read}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
  } catch (error) {
    // A paused project stops answering at its address altogether, so the request never connects.
    console.error(`Keep-alive could not reach the project (it may be paused): ${error.cause?.code ?? error.message}`);
    process.exit(1);
  }
  if (!response.ok) {
    console.error(`Keep-alive read failed: ${read} -> ${response.status} ${response.statusText}`);
    // A project that is still starting answers with a whole error page; the first line is enough.
    const body = (await response.text()).replace(/\s+/g, " ").trim();
    console.error(body.length > 200 ? `${body.slice(0, 200)}…` : body);
    failed = true;
    continue;
  }
  const rows = await response.json();
  console.log(`${read} -> ${response.status}, ${rows.length} row(s)`);
}

// Failing the run makes GitHub email the repo owner.
if (failed) process.exit(1);
console.log(`Made ${READS.length} reads. Project is awake.`);
