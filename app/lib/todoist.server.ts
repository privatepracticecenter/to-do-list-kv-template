import type { TodoManager } from "~/to-do-manager";

const TODOIST_API_URL = "https://api.todoist.com/rest/v2/tasks";

function getAuthorization(token: string): HeadersInit {
	if (!token) {
		throw new Error("TODOIST_API_TOKEN is not configured");
	}
	return { Authorization: `Bearer ${token}` };
}

async function ensureSuccess(response: Response, operation: string) {
	if (!response.ok) {
		const body = await response.text();
		throw new Error(
			`Todoist ${operation} failed (${response.status}): ${body || response.statusText}`,
		);
	}
}

export async function createTodoistTask(
	token: string,
	text: string,
): Promise<string> {
	const response = await fetch(TODOIST_API_URL, {
		method: "POST",
		headers: {
			...getAuthorization(token),
			"Content-Type": "application/json",
		},
		body: JSON.stringify({ content: text }),
	});
	await ensureSuccess(response, "task creation");

	const task: unknown = await response.json();
	if (
		!task ||
		typeof task !== "object" ||
		!("id" in task) ||
		typeof task.id !== "string"
	) {
		throw new Error("Todoist task creation returned an invalid response");
	}
	return task.id;
}

export async function setTodoistTaskCompleted(
	token: string,
	taskId: string,
	completed: boolean,
): Promise<void> {
	const response = await fetch(
		`${TODOIST_API_URL}/${encodeURIComponent(taskId)}/${completed ? "close" : "reopen"}`,
		{
			method: "POST",
			headers: getAuthorization(token),
		},
	);
	await ensureSuccess(response, completed ? "task completion" : "task reopening");
}

export async function deleteTodoistTask(
	token: string,
	taskId: string,
): Promise<void> {
	const response = await fetch(
		`${TODOIST_API_URL}/${encodeURIComponent(taskId)}`,
		{
			method: "DELETE",
			headers: getAuthorization(token),
		},
	);
	if (response.status === 404) {
		return;
	}
	await ensureSuccess(response, "task deletion");
}

export async function syncTodoistTodos(
	todoManager: TodoManager,
	token: string,
): Promise<number> {
	let synced = 0;
	for (const todo of await todoManager.list()) {
		let taskId = todo.todoistTaskId;
		if (!taskId) {
			taskId = await createTodoistTask(token, todo.text);
			await todoManager.setTodoistTaskId(todo.id, taskId);
		}
		if (todo.completed) {
			await setTodoistTaskCompleted(token, taskId, true);
		}
		synced++;
	}
	return synced;
}
