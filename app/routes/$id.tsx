import {
	type LoaderFunctionArgs,
	type ActionFunctionArgs,
} from "@remix-run/cloudflare";
import {
	useActionData,
	useLoaderData,
	useNavigation,
} from "@remix-run/react";
import {
	createTodoistTask,
	deleteTodoistTask,
	setTodoistTaskCompleted,
	syncTodoistTodos,
} from "~/lib/todoist.server";
import { TodoManager } from "~/to-do-manager";

export const loader = async ({ params, context }: LoaderFunctionArgs) => {
	const todoManager = new TodoManager(
		context.cloudflare.env.TO_DO_LIST,
		params.id,
	);
	const todos = await todoManager.list();
	return {
		todos,
		isTodoistList:
			!!context.cloudflare.env.TODOIST_SYNC_LIST_ID &&
			params.id === context.cloudflare.env.TODOIST_SYNC_LIST_ID,
	};
};

export async function action({ request, context, params }: ActionFunctionArgs) {
	const todoManager = new TodoManager(
		context.cloudflare.env.TO_DO_LIST,
		params.id,
	);
	const isTodoistList =
		!!context.cloudflare.env.TODOIST_SYNC_LIST_ID &&
		params.id === context.cloudflare.env.TODOIST_SYNC_LIST_ID;
	const formData = await request.formData();
	const intent = formData.get("intent");

	switch (intent) {
		case "create": {
			const text = formData.get("text");
			if (typeof text !== "string" || !text)
				return Response.json({ error: "Invalid text" }, { status: 400 });
			const todo = await todoManager.create(text);
			if (isTodoistList) {
				try {
					const taskId = await createTodoistTask(
						context.cloudflare.env.TODOIST_API_TOKEN,
						todo.text,
					);
					await todoManager.setTodoistTaskId(todo.id, taskId);
				} catch (error) {
					return todoistErrorResponse(error);
				}
			}
			return { success: true };
		}

		case "toggle": {
			const id = formData.get("id");
			if (typeof id !== "string")
				return Response.json({ error: "Invalid todo id" }, { status: 400 });
			const todo = await todoManager.toggle(id);
			if (isTodoistList) {
				try {
					let taskId = todo.todoistTaskId;
					const isNewTask = !taskId;
					if (!taskId) {
						taskId = await createTodoistTask(
							context.cloudflare.env.TODOIST_API_TOKEN,
							todo.text,
						);
						await todoManager.setTodoistTaskId(todo.id, taskId);
					}
					if (!isNewTask || todo.completed) {
						await setTodoistTaskCompleted(
							context.cloudflare.env.TODOIST_API_TOKEN,
							taskId,
							todo.completed,
						);
					}
				} catch (error) {
					return todoistErrorResponse(error);
				}
			}
			return { success: true };
		}

		case "delete": {
			const id = formData.get("id");
			if (typeof id !== "string")
				return Response.json({ error: "Invalid todo id" }, { status: 400 });
			const todo = await todoManager.get(id);
			if (todo?.todoistTaskId && isTodoistList) {
				try {
					await deleteTodoistTask(
						context.cloudflare.env.TODOIST_API_TOKEN,
						todo.todoistTaskId,
					);
				} catch (error) {
					return todoistErrorResponse(error);
				}
			}
			await todoManager.delete(id);
			return { success: true };
		}

		case "sync-existing": {
			if (!isTodoistList) {
				return Response.json(
					{ error: "Not a configured Todoist list" },
					{ status: 404 },
				);
			}
			try {
				const synced = await syncTodoistTodos(
					todoManager,
					context.cloudflare.env.TODOIST_API_TOKEN,
				);
				return { success: true, synced };
			} catch (error) {
				return todoistErrorResponse(error);
			}
		}

		default:
			return Response.json({ error: "Invalid intent" }, { status: 400 });
	}
}

function todoistErrorResponse(error: unknown) {
	const message = error instanceof Error ? error.message : "Todoist sync failed";
	console.error(message, error);
	return Response.json({ error: message }, { status: 502 });
}

export default function () {
	const { todos, isTodoistList } = useLoaderData<typeof loader>();
	const actionData = useActionData<typeof action>();
	const navigation = useNavigation();
	const actionError = getActionError(actionData);
	const syncedCount = getSyncedCount(actionData);

	return (
		<div className="min-h-screen bg-gray-100 dark:bg-gray-900 py-8 px-4">
			<div className="max-w-md mx-auto">
				<h1 className="text-3xl font-bold text-gray-800 dark:text-white mb-8">
					Todo List
				</h1>

				{actionError && (
					<p className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
						{actionError}
					</p>
				)}
				{syncedCount !== undefined && (
					<p className="mb-4 rounded-lg border border-green-200 bg-green-50 p-3 text-green-700 dark:border-green-800 dark:bg-green-950 dark:text-green-300">
						Synced {syncedCount} {syncedCount === 1 ? "todo" : "todos"} to
						Todoist.
					</p>
				)}

				{isTodoistList && (
					<form method="post" className="mb-6">
						<button
							type="submit"
							name="intent"
							value="sync-existing"
							disabled={navigation.state === "submitting"}
							className="rounded-lg bg-blue-500 px-4 py-2 text-white hover:bg-blue-600 disabled:opacity-60"
						>
							{navigation.state === "submitting"
								? "Syncing..."
								: "Sync existing todos"}
						</button>
					</form>
				)}

				<form method="post" className="mb-8 flex gap-2">
					<input
						type="text"
						name="text"
						className="flex-1 rounded-lg border-gray-300 dark:border-gray-700 dark:bg-gray-800 dark:text-white shadow-sm px-4 py-2"
						placeholder="Add a new todo..."
					/>
					<button
						type="submit"
						name="intent"
						value="create"
						className="bg-blue-500 text-white px-4 py-2 rounded-lg hover:bg-blue-600 transition"
					>
						Add
					</button>
				</form>

				<ul className="space-y-2">
					{todos.map((todo) => (
						<li
							key={todo.id}
							className="flex items-center gap-2 bg-white dark:bg-gray-800 p-4 rounded-lg shadow"
						>
							<form method="post" className="flex-1 flex items-center gap-2">
								<input type="hidden" name="id" value={todo.id} />
								<button
									type="submit"
									name="intent"
									value="toggle"
									className="text-gray-500 hover:text-blue-500"
								>
									<span
										className={
											todo.completed ? "line-through text-gray-400" : ""
										}
									>
										{todo.text}
									</span>
								</button>
							</form>

							<form method="post">
								<input type="hidden" name="id" value={todo.id} />
								<button
									type="submit"
									name="intent"
									value="delete"
									className="text-red-500 hover:text-red-700"
								>
									Delete
								</button>
							</form>
						</li>
					))}
				</ul>
			</div>
		</div>
	);
}

function getActionError(actionData: unknown): string | undefined {
	if (
		typeof actionData === "object" &&
		actionData !== null &&
		"error" in actionData &&
		typeof actionData.error === "string"
	) {
		return actionData.error;
	}
	return undefined;
}

function getSyncedCount(actionData: unknown): number | undefined {
	if (
		typeof actionData === "object" &&
		actionData !== null &&
		"synced" in actionData &&
		typeof actionData.synced === "number"
	) {
		return actionData.synced;
	}
	return undefined;
}
