const GROUP_ID = "200765830";
const UNIVERSE_ID = "10216143651";
const DATASTORE_NAME = "PlayerPointsStore_v1";
const API_KEY = process.env.ROBLOX_API_KEY;

const RANK_TIERS = [
  { points: 400, roleName: "Head Barista" },
  { points: 300, roleName: "Senior Barista" },
  { points: 200, roleName: "Barista" },
  { points: 100, roleName: "Junior Barista" },
];

// Public call - NO API key (these endpoints don't accept it)
async function publicApi(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} from ${url}: ${await res.text()}`);
  return res.json();
}

// Authorized call - API key required
async function authApi(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { "x-api-key": API_KEY, "Content-Type": "application/json", ...(options.headers || {}) },
  });
  if (!res.ok) throw new Error(`${res.status} from ${url}: ${await res.text()}`);
  return res.json();
}

async function main() {
  const rolesRes = await publicApi(`https://groups.roblox.com/v1/groups/${GROUP_ID}/roles`);
  const roles = rolesRes.roles;

  let cursor = "";
  const members = [];
  do {
    const data = await publicApi(
      `https://groups.roblox.com/v1/groups/${GROUP_ID}/users?limit=100${cursor ? `&cursor=${cursor}` : ""}`
    );
    members.push(...data.data);
    cursor = data.nextPageCursor || "";
  } while (cursor);

  console.log(`Found ${members.length} group members.`);

  let datastoreOk = true;
  for (const member of members) {
    try {
      const entry = await authApi(
        `https://apis.roblox.com/datastores/v1/universes/${UNIVERSE_ID}/datastores/${DATASTORE_NAME}/entries/${member.user.userId}`
      ).catch((err) => {
        if (err.message.startsWith("403")) {
          if (datastoreOk) {
            console.error("DATASTORE ACCESS DENIED: your API key needs the DataStore scope for universe " + UNIVERSE_ID + " (Read access).");
            datastoreOk = false;
          }
          return null;
        }
        throw err;
      });
      if (!entry) continue;

      const points = typeof entry === "object" ? (entry.Points ?? entry.points ?? entry) : entry;
      const tier = RANK_TIERS.find((t) => points >= t.points);
      if (!tier) continue;

      const targetRole = roles.find((r) => r.name === tier.roleName);
      if (!targetRole) { console.error(`Role "${tier.roleName}" not found in group - check spelling in RANK_TIERS`); continue; }
      if (targetRole.id === member.role.id) continue;

      await authApi(`https://groups.roblox.com/v1/groups/${GROUP_ID}/users/${member.user.userId}`, {
        method: "PATCH",
        body: JSON.stringify({ roleId: targetRole.id }),
      });
      console.log(`Promoted ${member.user.username} to ${tier.roleName} (${points} points)`);
    } catch (err) {
      console.error(`Failed for ${member.user.username}: ${err.message}`);
    }
  }
  console.log("Done.");
}

main().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
