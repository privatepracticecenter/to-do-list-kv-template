export default function TodoistRoute() {
	return (
		<main className="min-h-screen bg-gray-100 px-4 py-8 dark:bg-gray-900">
			<div className="mx-auto max-w-xl rounded-lg bg-white p-6 shadow dark:bg-gray-800">
				<h1 className="mb-3 text-2xl font-bold text-gray-800 dark:text-white">
					Todoist sync
				</h1>
				<p className="text-gray-600 dark:text-gray-300">
					This is not a task list. Todoist sync is enabled only on the private
					list whose ID is configured in the Worker secret{" "}
					<code>TODOIST_SYNC_LIST_ID</code>.
				</p>
			</div>
		</main>
	);
}
