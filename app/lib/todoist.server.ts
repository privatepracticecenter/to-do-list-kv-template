const TODOIST_TASKS_URL = "https://api.todoist.com/rest/v2/tasks";

async function todoistRequest(
	token: string,
	url: string,
	method: "POST" | "DELETE",
	body?: unknown,
): Promise<Response> {
	if (!token) {
		throw new Error("TODOIST_API_TOKEN is not configured");
	}

	const response = await fetch(url, {
		method,
		headers: {
			Authorization: `Bearer ${token}`,
			...(body ? { "Content-Type": "application/json" } : {}),
		},
		...(body ? { body: JSON.stringify(body) } : {}),
	});

	if (!response.ok) {
		const detail = await response.text();
		throw new Error(
			`Todoist request failed (${response.status}): ${detail || response.statusText}`,
		);
	}
	return response;
}

export async function createTodoistTask(
	token: string,
	content: string,
): Promise<{ id: string }> {
	const response = await todoistRequest(token, TODOIST_TASKS_URL, "POST", {
		content,
	});
	return (await response.json()) as { id: string };
}

export async function setTodoistTaskCompleted(
	token: string,
	taskId: string,
	completed: boolean,
): Promise<void> {
	await todoistRequest(
		token,
		`${TODOIST_TASKS_URL}/${encodeURIComponent(taskId)}/${completed ? "close" : "reopen"}`,
		"POST",
	);
}

export async function deleteTodoistTask(
	token: string,
	taskId: string,
): Promise<void> {
	await todoistRequest(
		token,
		`${TODOIST_TASKS_URL}/${encodeURIComponent(taskId)}`,
		"DELETE",
	);
}
