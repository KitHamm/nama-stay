// Every login belongs to a demo session created from /sign-in (demo-auth), so there are no users to seed.
// The studio template lives in code (lib/studio/template.ts) and is copied into each demo session when it is created.
async function main() {
	console.log("Nothing to seed yet.");
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
