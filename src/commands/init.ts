import { Effect, Schema, Stdio, Stream } from "effect";
import { getShellKeybindings, Settings } from "../config";
import { initScripts } from "../core/shells";
import { ShellName, supportedShells } from "../core/shells/common";

export class UnsupportedShell extends Schema.TaggedError<UnsupportedShell>()(
	"UnsupportedShell",
	{
		message: Schema.String,
	},
) {}

export const init = Effect.fn("init")(function* (name: string) {
	const shell = yield* Schema.decodeUnknownEffect(ShellName)(name).pipe(
		Effect.mapError(
			() =>
				new UnsupportedShell({
					message: `Error: Unsupported shell '${name}'. Supported shells: ${supportedShells.join(", ")}.`,
				}),
		),
	);

	const settings = yield* Settings;
	const stdio = yield* Stdio.Stdio;
	const script = initScripts[shell](getShellKeybindings(settings.config));
	const output = script.endsWith("\n") ? script : `${script}\n`;

	// The shell evals this stream; clipboard and diagnostics must stay off it.
	yield* Stream.run(Stream.succeed(output), stdio.stdout());
});
