// Every login belongs to a demo session created from /sign-in (demo-auth), so there are no users to seed.
// studio-schema adds the template timetable here.
async function main() {
	console.log("Nothing to seed yet.");
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});
