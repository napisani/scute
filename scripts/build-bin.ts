import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Effect } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

const build = Effect.gen(function* () {
	const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;

	const status = yield* spawner.exitCode(
		ChildProcess.make(
			"bun",
			["build", "./src/index.ts", "--compile", "--outfile", "dist/scute"],
			{
				stdout: "inherit",
				stderr: "inherit",
			},
		),
	);

	if (status !== 0) {
		return yield* Effect.fail(`bun build exited with status ${status}`);
	}
});

BunRuntime.runMain(build.pipe(Effect.provide(BunServices.layer)));
