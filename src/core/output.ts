import { Effect, FileSystem, Stdio, Stream } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { Settings } from "../config";
import { logDebug } from "./logger";

const clipboardCandidates = [
	{ platform: "darwin", binary: "pbcopy", command: "pbcopy" },
	{ platform: "linux", binary: "xclip", command: "xclip -selection clipboard" },
	{ platform: "linux", binary: "xsel", command: "xsel --clipboard --input" },
	{ platform: "linux", binary: "wl-copy", command: "wl-copy" },
];

export const resolveClipboardCommand = Effect.fn("resolveClipboardCommand")(
	function* (configured?: string) {
		if (!configured) {
			return null;
		}

		if (configured !== "auto") {
			return configured;
		}

		const platform = yield* Effect.sync(() => process.platform);
		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

		for (const candidate of clipboardCandidates) {
			if (candidate.platform !== platform) {
				continue;
			}

			const found = yield* spawner
				.exitCode(
					ChildProcess.make("which", [candidate.binary], {
						stdout: "ignore",
						stderr: "ignore",
					}),
				)
				.pipe(
					Effect.timeout("2 seconds"),
					Effect.map((status) => status === 0),
					Effect.orElseSucceed(() => false),
				);

			if (found) {
				return candidate.command;
			}
		}

		return null;
	},
);

export const emitOutput = Effect.fn("emitOutput")(function* (text: string) {
	const settings = yield* Settings;
	const stdio = yield* Stdio.Stdio;
	const output = text.endsWith("\n") ? text : `${text}\n`;
	const outputFile = settings.environment.SCUTE_OUTPUT_FILE;

	if (outputFile) {
		const fs = yield* FileSystem.FileSystem;
		yield* fs.writeFileString(outputFile, output, { mode: 0o600 });
	} else {
		yield* Stream.run(Stream.succeed(output), stdio.stdout());
		yield* Stream.run(Stream.succeed(output), stdio.stderr());
	}

	const command = yield* resolveClipboardCommand(
		settings.config.clipboardCommand,
	);

	if (!command) {
		return;
	}

	const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

	const result = yield* spawner
		.exitCode(
			ChildProcess.make(command, {
				shell: true,
				stdin: Stream.succeed(new TextEncoder().encode(text)),
				stdout: "ignore",
				stderr: "ignore",
				forceKillAfter: "500 millis",
			}),
		)
		.pipe(Effect.timeout("5 seconds"), Effect.option);

	if (result.valueOrUndefined === 0) {
		yield* Stream.run(
			Stream.succeed("(Copied to clipboard!)\n"),
			stdio.stderr(),
		);
	} else {
		yield* logDebug("Clipboard command failed; output was already delivered");
	}
});
