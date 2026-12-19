const GROUP_ID = 200765830;
const UNIVERSE_ID = 10216143651;
const DATASTORE_NAME = "PlayerPointsStore_v1";
const API_KEY = process.env.ROBLOX_API_KEY;

// Rank name in your group for each point threshold (edit to match your group's role names)
const RANK_TIERS = [
  { points: 400, roleName: "Head Barista" },
  { points: 300, roleName: "Senior Barista" },
  { points: 200, roleName: "Barista" },
  { points: 100, roleName: "Junior Barista" },
];

async function api(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { "x-api-key": API_KEY, "Content-Type": "application/json", ...(options.headers || {}) },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status} from ${url}: ${body}`);
  }
  return res.json();
}

async function main() {
  // 1. Get all group members
  const rolesRes = await api(`https://groups.roblox.com/v1/groups/${GROUP_ID}/roles`);
  const roles = rolesRes.roles;

  // 2. Loop members page by page
  let cursor = "";
  const members = [];
  do {
    const data = await api(`https://groups.roblox.com/v1/groups/${GROUP_ID}/users?limit=100${cursor ? `&cursor=${cursor}` : ""}`);
    members.push(...data.data);
    cursor = data.nextPageCursor || "";
  } while (cursor);

  for (const member of members) {
    try {
      // 3. Read their points from the DataStore
      const entry = await api(
        `https://apis.roblox.com/datastores/v1/universes/${UNIVERSE_ID}/datastores/${DATASTORE_NAME}/entries/${member.user.userId}`
      ).catch(() => null);
      if (!entry) continue; // no points saved

      const points = typeof entry === "object" ? entry.Points ?? entry.points ?? entry : entry;
      const tier = RANK_TIERS.find((t) => points >= t.points);
      if (!tier) continue;

      const targetRole = roles.find((r) => r.name === tier.roleName);
      if (!targetRole || targetRole.id === member.role.id) continue;

      // 4. Promote
      await api(`https://groups.roblox.com/v1/groups/${GROUP_ID}/users/${member.user.userId}`, {
        method: "PATCH",
        body: JSON.stringify({ roleId: targetRole.id }),
      });
      console.log(`Promoted ${member.user.username} to ${tier.roleName} (${points} points)`);
    } catch (err) {
      console.error(`Failed for ${member.user.username}:`, err.message);
    }
  }
}

main().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
