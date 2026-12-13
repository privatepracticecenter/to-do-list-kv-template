import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { env } from "cloudflare:test";
import { TodoManager } from "../app/to-do-manager";
import {
	createTodoistTask,
	setTodoistTaskCompleted,
	syncTodoistTodos,
} from "../app/lib/todoist.server";

describe("Todoist sync", () => {
	const key = "todoist-sync-test";
	const kv = env.TO_DO_LIST;
	const manager = new TodoManager(kv, key);

	beforeEach(async () => {
		await kv.delete(key);
	});

	afterEach(async () => {
		vi.unstubAllGlobals();
		await kv.delete(key);
	});

	it("creates Todoist tasks with the configured token", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ id: "remote-task-1" }), { status: 200 }),
		);
		vi.stubGlobal("fetch", fetchMock);

		await expect(createTodoistTask("secret-token", "Write tests")).resolves.toBe(
			"remote-task-1",
		);
		expect(fetchMock).toHaveBeenCalledWith(
			"https://api.todoist.com/rest/v2/tasks",
			expect.objectContaining({
				method: "POST",
				headers: expect.objectContaining({
					Authorization: "Bearer secret-token",
				}),
				body: JSON.stringify({ content: "Write tests" }),
			}),
		);
	});

	it("syncs existing todos, stores task IDs, and completes completed todos", async () => {
		const pending = await manager.create("Pending task");
		const completed = await manager.create("Completed task");
		await manager.toggle(completed.id);
		expect(await manager.get(completed.id)).toMatchObject({ completed: true });

		let createdTask = 0;
		const fetchMock = vi.fn((input: RequestInfo | URL) => {
			if (String(input).endsWith("/close")) {
				return Promise.resolve(new Response(null, { status: 204 }));
			}
			createdTask++;
			return Promise.resolve(
				new Response(JSON.stringify({ id: `remote-${createdTask}` }), {
					status: 200,
				}),
			);
		});
		vi.stubGlobal("fetch", fetchMock);

		await expect(syncTodoistTodos(manager, "secret-token")).resolves.toBe(2);

		const storedTodos = await manager.list();
		expect(storedTodos.find((todo) => todo.id === pending.id)?.todoistTaskId).toBe(
			"remote-2",
		);
		expect(
			storedTodos.find((todo) => todo.id === completed.id)?.todoistTaskId,
		).toBe("remote-1");
		expect(fetchMock).toHaveBeenCalledWith(
			"https://api.todoist.com/rest/v2/tasks/remote-1/close",
			expect.objectContaining({ method: "POST" }),
		);
	});

	it("uses Todoist close and reopen endpoints for completion changes", async () => {
		const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
		vi.stubGlobal("fetch", fetchMock);

		await setTodoistTaskCompleted("secret-token", "task/1", true);
		await setTodoistTaskCompleted("secret-token", "task/1", false);

		expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
			"https://api.todoist.com/rest/v2/tasks/task%2F1/close",
			"https://api.todoist.com/rest/v2/tasks/task%2F1/reopen",
		]);
	});
});
