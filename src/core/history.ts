import { Effect, FileSystem, Stream } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { getShellHistoryFilePath, Settings } from "../config";
import { logDebug } from "./logger";

const MAX_HISTORY_BYTES = 64n * 1024n;

function stripZshExtendedPrefix(line: string): string {
	return line.match(/^: \d+:\d+;(.*)$/)?.[1] ?? line;
}

export function parseHistoryFile(output: string): string[] {
	return output.split(/\r?\n/).flatMap((line) => {
		const command = stripZshExtendedPrefix(line.trim()).trim();

		return command ? [command] : [];
	});
}

export function parseHistoryOutput(output: string): string[] {
	return parseHistoryFile(output).flatMap((line) => {
		const command = line.replace(/^\d+\s+/, "").trim();

		return command ? [command] : [];
	});
}

const readHistoryTail = Effect.fn("readHistoryTail")(function* (
	filePath: string,
) {
	const fs = yield* FileSystem.FileSystem;
	const file = yield* fs.open(filePath, { flag: "r" });
	const { size } = yield* file.stat;
	const offset = size > MAX_HISTORY_BYTES ? size - MAX_HISTORY_BYTES : 0n;

	yield* file.seek(offset, "start");
	const data = yield* file.readAlloc(Number(size - offset));
	const content = new TextDecoder().decode(data.valueOrUndefined);
	const firstNewline = content.indexOf("\n");

	return offset > 0n && firstNewline >= 0
		? content.slice(firstNewline + 1)
		: content;
}, Effect.scoped);

const fetchHistoryFromCommand = Effect.fn("fetchHistoryFromCommand")(
	function* (command: string) {
		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

		const child = yield* spawner.spawn(
			ChildProcess.make(command, {
				shell: true,
				stderr: "ignore",
				forceKillAfter: "500 millis",
			}),
		);

		const output = yield* Stream.mkString(Stream.decodeText(child.stdout));
		const status = yield* child.exitCode;

		if (status !== 0) {
			yield* logDebug(`history: command exited with status ${status}`);
		}

		return parseHistoryOutput(output);
	},
	Effect.scoped,
	Effect.timeout("5 seconds"),
);

export const fetchShellHistory = Effect.fn("fetchShellHistory")(function* () {
	const settings = yield* Settings;
	const command = settings.config.historyCommand;

	if (command?.trim()) {
		return yield* fetchHistoryFromCommand(command).pipe(
			Effect.catch(() => Effect.as(logDebug("history: command failed"), [])),
		);
	}

	const file = getShellHistoryFilePath(settings);

	if (!file) {
		return [];
	}

	return yield* readHistoryTail(file).pipe(
		Effect.map(parseHistoryFile),
		Effect.catch(() =>
			Effect.as(logDebug("history: could not read history file"), []),
		),
	);
});
