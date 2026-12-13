import {
	type LoaderFunctionArgs,
	type ActionFunctionArgs,
} from "@remix-run/cloudflare";
import { useActionData, useLoaderData } from "@remix-run/react";
import { TodoManager } from "~/to-do-manager";
import {
	createTodoistTask,
	deleteTodoistTask,
	setTodoistTaskCompleted,
} from "~/lib/todoist.server";

export const loader = async ({ params, context }: LoaderFunctionArgs) => {
	const todoManager = new TodoManager(
		context.cloudflare.env.TO_DO_LIST,
		params.id,
	);
	const todos = await todoManager.list();
	return {
		todos,
		todoistEnabled:
			params.id === context.cloudflare.env.TODOIST_SYNC_LIST_ID &&
			Boolean(context.cloudflare.env.TODOIST_API_TOKEN),
	};
};

export async function action({ request, context, params }: ActionFunctionArgs) {
	const todoManager = new TodoManager(
		context.cloudflare.env.TO_DO_LIST,
		params.id,
	);
	const formData = await request.formData();
	const intent = formData.get("intent");
	const env = context.cloudflare.env;
	const todoistEnabled =
		params.id === env.TODOIST_SYNC_LIST_ID && Boolean(env.TODOIST_API_TOKEN);

	if (intent === "sync" && !todoistEnabled) {
		return Response.json(
			{ error: "Todoist sync is not enabled for this list." },
			{ status: 403 },
		);
	}

	switch (intent) {
		case "create": {
			const text = formData.get("text");
			if (typeof text !== "string" || !text)
				return Response.json({ error: "Invalid text" }, { status: 400 });
			const todo = await todoManager.create(text);
			if (todoistEnabled) {
				try {
					const task = await createTodoistTask(env.TODOIST_API_TOKEN, text);
					await todoManager.setTodoistTaskId(todo.id, task.id);
				} catch (error) {
					console.error("Todoist task creation failed", error);
					return Response.json(
						{
							error: `Saved in this list, but Todoist sync failed: ${error instanceof Error ? error.message : "unknown error"}`,
						},
						{ status: 502 },
					);
				}
			}
			return { success: true };
		}

		case "toggle": {
			const id = formData.get("id") as string;
			const todo = (await todoManager.list()).find((item) => item.id === id);
			if (!todo) {
				return Response.json({ error: "Todo not found" }, { status: 404 });
			}
			if (todoistEnabled && todo.todoistTaskId) {
				try {
					await setTodoistTaskCompleted(
						env.TODOIST_API_TOKEN,
						todo.todoistTaskId,
						!todo.completed,
					);
				} catch (error) {
					console.error("Todoist task update failed", error);
					return Response.json(
						{
							error: `Todoist sync failed; the todo was not changed: ${error instanceof Error ? error.message : "unknown error"}`,
						},
						{ status: 502 },
					);
				}
			}
			await todoManager.toggle(id);
			return { success: true };
		}

		case "delete": {
			const id = formData.get("id") as string;
			const todo = (await todoManager.list()).find((item) => item.id === id);
			if (todoistEnabled && todo?.todoistTaskId) {
				try {
					await deleteTodoistTask(env.TODOIST_API_TOKEN, todo.todoistTaskId);
				} catch (error) {
					console.error("Todoist task deletion failed", error);
					return Response.json(
						{
							error: `Todoist sync failed; the todo was not deleted: ${error instanceof Error ? error.message : "unknown error"}`,
						},
						{ status: 502 },
					);
				}
			}
			await todoManager.delete(id);
			return { success: true };
		}

		case "sync": {
			for (const todo of await todoManager.list()) {
				try {
					let taskId = todo.todoistTaskId;
					let todoistCompleted = todo.todoistCompleted;
					if (!taskId) {
						const task = await createTodoistTask(
							env.TODOIST_API_TOKEN,
							todo.text,
						);
						await todoManager.setTodoistTaskId(todo.id, task.id);
						taskId = task.id;
						todoistCompleted = false;
					}
					if (todoistCompleted !== todo.completed) {
						await setTodoistTaskCompleted(
							env.TODOIST_API_TOKEN,
							taskId,
							todo.completed,
						);
						await todoManager.setTodoistCompleted(todo.id, todo.completed);
					}
				} catch (error) {
					console.error("Todoist backfill failed", error);
					return Response.json(
						{
							error: `Some todos may still need syncing: ${error instanceof Error ? error.message : "unknown error"}`,
						},
						{ status: 502 },
					);
				}
			}
			return { success: true };
		}

		default:
			return Response.json({ error: "Invalid intent" }, { status: 400 });
	}
}

export default function () {
	const { todos, todoistEnabled } = useLoaderData<typeof loader>();
	const actionData = useActionData<typeof action>();
	const actionError =
		actionData &&
		typeof actionData === "object" &&
		"error" in actionData &&
		typeof actionData.error === "string"
			? actionData.error
			: null;

	return (
		<div className="min-h-screen bg-gray-100 dark:bg-gray-900 py-8 px-4">
			<div className="max-w-md mx-auto">
				<h1 className="text-3xl font-bold text-gray-800 dark:text-white mb-8">
					Todo List
				</h1>

				{todoistEnabled && (
					<div className="mb-6 flex items-center justify-between rounded-lg bg-white p-4 shadow dark:bg-gray-800">
						<span className="text-sm text-gray-700 dark:text-gray-200">
							Connected to Todoist
						</span>
						<form method="post">
							<button
								type="submit"
								name="intent"
								value="sync"
								className="rounded-lg bg-blue-500 px-3 py-2 text-sm text-white hover:bg-blue-600"
							>
								Sync existing todos
							</button>
						</form>
					</div>
				)}
				{actionError && (
					<p className="mb-4 rounded-lg bg-red-50 p-3 text-red-700 dark:bg-red-950 dark:text-red-300">
						{actionError}
					</p>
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
