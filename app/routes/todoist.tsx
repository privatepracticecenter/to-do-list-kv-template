export default function TodoistSetup() {
	return (
		<main className="min-h-screen bg-gray-100 px-4 py-8 dark:bg-gray-900">
			<div className="mx-auto max-w-2xl">
				<h1 className="mb-6 text-3xl font-bold text-gray-800 dark:text-white">
					Todoist sync setup
				</h1>
				<p className="mb-4 text-gray-700 dark:text-gray-300">
					This app can mirror one private to-do list to Todoist. Set both Worker
					secrets:
				</p>
				<ul className="mb-6 list-disc space-y-2 pl-6 text-gray-700 dark:text-gray-300">
					<li>
						<code>TODOIST_API_TOKEN</code>: your Todoist API token.
					</li>
					<li>
						<code>TODOIST_SYNC_LIST_ID</code>: a long, random value reserved
						for this private list. Keep it secret.
					</li>
				</ul>
				<p className="text-gray-700 dark:text-gray-300">
					Open <code>/&lt;TODOIST_SYNC_LIST_ID&gt;</code> to use the connected
					list. Changes to its todos are mirrored to Todoist. Use{" "}
					<strong>Sync existing todos</strong> to send todos already in that
					list. Other random lists in the public app are not synced. The{" "}
					<code>/todoist</code> path is reserved for this setup guide and does
					not create a todo list.
				</p>
			</div>
		</main>
	);
}
