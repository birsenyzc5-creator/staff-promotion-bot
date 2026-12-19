const API_KEY = process.env.ROBLOX_API_KEY;
const GROUP_ID = 200765830;
const UNIVERSE_ID = 10216143651;
const DATASTORE = "PlayerPointsStore_v1";

const RANKS = [
	{ points: 100, role: "Junior Barista" },
	{ points: 200, role: "Barista" },
	{ points: 300, role: "Senior Barista" },
	{ points: 400, role: "Head Barista" },
];

const headers = { "x-api-key": API_KEY, "Content-Type": "application/json" };
const api = "https://apis.roblox.com/cloud/v2";

async function getJson(url, options) {
	const res = await fetch(url, options);
	if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
	return res.json();
}

async function listRoles() {
	const roles = {};
	let page = "";
	do {
		const data = await getJson(`${api}/groups/${GROUP_ID}/roles?maxPageSize=20${page}`);
		for (const role of data.groupRoles || []) roles[role.displayName] = role.id;
		page = data.nextPageToken ? `&pageToken=${data.nextPageToken}` : "";
	} while (page);
	return roles;
}

async function listMembers() {
	const members = [];
	let page = "";
	do {
		const data = await getJson(`${api}/groups/${GROUP_ID}/memberships?maxPageSize=100${page}`);
		for (const m of data.groupMemberships || []) {
			members.push({
				userId: m.user.split("/")[1],
				currentRole: (m.role || "").split("/").pop(),
			});
		}
		page = data.nextPageToken ? `&pageToken=${data.nextPageToken}` : "";
	} while (page);
	return members;
}

async function getPoints(userId) {
	try {
		const data = await getJson(
			`${api}/universes/${UNIVERSE_ID}/data-stores/${DATASTORE}/entries/Player_${userId}`,
			{ headers }
		);
		return typeof data.value === "number" ? data.value : 0;
	} catch {
		return 0;
	}
}

async function run() {
	console.log("=== DEBUG INFO ===");
	console.log("Key length:", (API_KEY || "").length);
	console.log("Key starts with:", (API_KEY || "").substring(0, 4));
	console.log("Key ends with:", (API_KEY || "").slice(-4));
	console.log("=================");

	const roles = await listRoles();
	for (const rank of RANKS) {
		if (!roles[rank.role]) throw new Error(`Group role not found: "${rank.role}"`);
	}
	const members = await listMembers();
	console.log(`Checking ${members.length} members...`);
	for (const member of members) {
		const points = await getPoints(member.userId);
		let roleName = null;
		for (const r of RANKS) if (points >= r.points) roleName = r.role;
		const targetRoleId = roleName ? roles[roleName] : null;
		if (!targetRoleId || targetRoleId === member.currentRole) continue;
		const res = await fetch(`${api}/groups/${GROUP_ID}/memberships/${member.userId}:assignRole`, {
			method: "POST",
			headers,
			body: JSON.stringify({ role: `groups/${GROUP_ID}/roles/${targetRoleId}` }),
		});
		if (res.ok) console.log(`Ranked user ${member.userId} (points: ${points})`);
		else console.error(`Failed for ${member.userId}: ${await res.text()}`);
	}
}

run().catch((err) => {
	console.error(err);
	process.exit(1);
});
