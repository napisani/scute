import { describe, expect, it } from "bun:test";
import { tokenizeInput } from "../src/core/shells";
import { applyTokenDelete, applyTokenEdit } from "../src/pages/commandEdit";

describe("command editing", () => {
	it("splices edited tokens into the command", () => {
		const initialCommand = "ls -altr /var/log";

		const prev = {
			tokens: tokenizeInput(initialCommand),
			originalCommand: initialCommand,
		};

		const result = applyTokenEdit(
			prev,
			0,
			'cat /var/log/syslog && echo "done" && ls',
		);

		const updated = result.command;

		const expectedCommand =
			'cat /var/log/syslog && echo "done" && ls -altr /var/log';

		expect(updated.originalCommand).toBe(expectedCommand);
		expect(updated.tokens).toEqual(tokenizeInput(expectedCommand));
	});

	it("replaces the targeted token when editing", () => {
		const initialCommand = "npm run build";

		const prev = {
			tokens: tokenizeInput(initialCommand),
			originalCommand: initialCommand,
		};

		const { command: updated } = applyTokenEdit(prev, 2, "test");
		const expectedCommand = "npm run test";
		expect(updated.originalCommand).toBe(expectedCommand);
		expect(updated.tokens).toEqual(tokenizeInput(expectedCommand));
	});
});

describe("command deletion", () => {
	it("removes the targeted token from the command", () => {
		const initialCommand = "ls -altr /var/log";

		const prev = {
			tokens: tokenizeInput(initialCommand),
			originalCommand: initialCommand,
		};

		const updated = applyTokenDelete(prev, 1, false);
		const expectedCommand = "ls /var/log";
		expect(updated.originalCommand).toBe(expectedCommand);
		expect(updated.tokens).toEqual(tokenizeInput(expectedCommand));
	});

	it("removes the first token", () => {
		const initialCommand = "npm run build";

		const prev = {
			tokens: tokenizeInput(initialCommand),
			originalCommand: initialCommand,
		};

		const updated = applyTokenDelete(prev, 0, false);
		const expectedCommand = "run build";
		expect(updated.originalCommand).toBe(expectedCommand);
		expect(updated.tokens).toEqual(tokenizeInput(expectedCommand));
	});

	it("removes the last token", () => {
		const initialCommand = "npm run build";

		const prev = {
			tokens: tokenizeInput(initialCommand),
			originalCommand: initialCommand,
		};

		const updated = applyTokenDelete(prev, 2, false);
		const expectedCommand = "npm run";
		expect(updated.originalCommand).toBe(expectedCommand);
		expect(updated.tokens).toEqual(tokenizeInput(expectedCommand));
	});

	it("returns empty command when deleting the only token", () => {
		const initialCommand = "ls";

		const prev = {
			tokens: tokenizeInput(initialCommand),
			originalCommand: initialCommand,
		};

		const updated = applyTokenDelete(prev, 0, false);
		expect(updated.originalCommand).toBe("");
		expect(updated.tokens).toEqual([]);
	});

	it("deletes the current token and all tokens after it", () => {
		const initialCommand = "echo hello world";

		const prev = {
			tokens: tokenizeInput(initialCommand),
			originalCommand: initialCommand,
		};

		const updated = applyTokenDelete(prev, 1, true);
		const expectedCommand = "echo";
		expect(updated.originalCommand).toBe(expectedCommand);
		expect(updated.tokens).toEqual(tokenizeInput(expectedCommand));
	});
});
