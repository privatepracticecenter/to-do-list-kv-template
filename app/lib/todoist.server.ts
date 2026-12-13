interface TodoistTask {
	id: string;
	content: string;
	description?: string;
	completed: boolean;
	due?: {
		date: string;
		datetime?: string;
		string?: string;
	};
	priority: number;
	project_id: string;
	section_id?: string;
	parent_id?: string;
	order: number;
	labels: string[];
	url: string;
}

export interface TodoistCache {
	tasks: TodoistTask[];
	fetchedAt: string;
}

const CACHE_KEY = "todoist:tasks";
const TODOIST_TASKS_URL = "https://api.todoist.com/rest/v2/tasks";

export async function syncTodoistTasks(
	kv: KVNamespace,
	token: string,
): Promise<TodoistCache> {
	if (!token) {
		throw new Error("TODOIST_API_TOKEN is not configured");
	}

	const response = await fetch(TODOIST_TASKS_URL, {
		headers: {
			Authorization: `Bearer ${token}`,
		},
	});

	if (!response.ok) {
		const body = await response.text();
		throw new Error(
			`Todoist sync failed (${response.status}): ${body || response.statusText}`,
		);
	}

	const tasks = (await response.json()) as TodoistTask[];
	const cache: TodoistCache = {
		tasks,
		fetchedAt: new Date().toISOString(),
	};

	await kv.put(CACHE_KEY, JSON.stringify(cache));
	return cache;
}

export async function getCachedTodoistTasks(
	kv: KVNamespace,
): Promise<TodoistCache | null> {
	return await kv.get<TodoistCache>(CACHE_KEY, "json");
}
