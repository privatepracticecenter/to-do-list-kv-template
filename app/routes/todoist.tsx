import {
	type ActionFunctionArgs,
	type LoaderFunctionArgs,
} from "@remix-run/cloudflare";
import {
	Form,
	useActionData,
	useLoaderData,
	useNavigation,
} from "@remix-run/react";
import {
	getCachedTodoistTasks,
	syncTodoistTasks,
} from "~/lib/todoist.server";

export const loader = async ({ context }: LoaderFunctionArgs) => {
	const cache = await getCachedTodoistTasks(context.cloudflare.env.TO_DO_LIST);
	return { cache };
};

export async function action({ context }: ActionFunctionArgs) {
	try {
		const cache = await syncTodoistTasks(
			context.cloudflare.env.TO_DO_LIST,
			context.cloudflare.env.TODOIST_API_TOKEN,
		);
		return { cache, error: null };
	} catch (error) {
		console.error("Todoist sync failed", error);
		return {
			cache: await getCachedTodoistTasks(context.cloudflare.env.TO_DO_LIST),
			error: error instanceof Error ? error.message : "Todoist sync failed",
		};
	}
}

export default function Todoist() {
	const { cache } = useLoaderData<typeof loader>();
	const actionData = useActionData<typeof action>();
	const navigation = useNavigation();
	const displayedCache = actionData?.cache ?? cache;
	const syncError = actionData?.error;

	return (
		<main className="min-h-screen bg-gray-100 dark:bg-gray-900 py-8 px-4">
			<div className="max-w-2xl mx-auto">
				<h1 className="text-3xl font-bold text-gray-800 dark:text-white mb-6">
					Todoist
				</h1>
				<Form method="post" className="mb-6">
					<button
						type="submit"
						disabled={navigation.state === "submitting"}
						className="rounded-lg bg-blue-500 px-4 py-2 text-white hover:bg-blue-600 disabled:opacity-60"
					>
						{navigation.state === "submitting" ? "Syncing..." : "Sync now"}
					</button>
				</Form>
				{syncError && (
					<p className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
						{syncError}
					</p>
				)}
				{displayedCache ? (
					<>
						<p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
							Last synced:{" "}
							{new Date(displayedCache.fetchedAt).toLocaleString()}
						</p>
						<ul className="space-y-2">
							{displayedCache.tasks.map((task) => (
								<li
									key={task.id}
									className="rounded-lg bg-white p-4 shadow dark:bg-gray-800"
								>
									<a
										href={task.url}
										target="_blank"
										rel="noreferrer"
										className="font-medium text-gray-800 hover:text-blue-600 dark:text-white"
									>
										{task.content}
									</a>
									{task.due && (
										<p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
											Due {task.due.date}
										</p>
									)}
								</li>
							))}
						</ul>
					</>
				) : (
					<p className="text-gray-600 dark:text-gray-300">
						No Todoist tasks cached yet. Use Sync now.
					</p>
				)}
			</div>
		</main>
	);
}
