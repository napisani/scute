import { createHash } from "node:crypto";
import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Effect, FileSystem, Path, Schema, Stdio } from "effect";

const packageSegment = /@[^/]+\/[^/]+|[^/]+/g;
const packageName = /^(@[\w-][\w.-]*\/)?[\w-][\w.-]*$/;

const Lock = Schema.Struct({
	packages: Schema.Record(
		Schema.String.check(
			Schema.makeFilter((key) => {
				const names = key.match(packageSegment);

				return Boolean(
					names &&
						names.join("/") === key &&
						names.every((name) => packageName.test(name)),
				);
			}),
		),
		Schema.Tuple([
			Schema.String.check(
				Schema.isPattern(/^(?:@[\w.-]+\/)?[\w.-]+@[\w.+-]+$/),
			),
			Schema.Literal(""),
			Schema.Struct({
				os: Schema.optional(Schema.String),
				cpu: Schema.optional(Schema.String),
			}),
			Schema.String.check(Schema.isPattern(/^sha512-[a-zA-Z0-9+/]+={0,2}$/)),
		]),
	),
});

class LockError extends Schema.TaggedError<LockError>()("LockError", {
	message: Schema.String,
}) {}

const generate = Effect.gen(function* () {
	const fs = yield* FileSystem.FileSystem;
	const path = yield* Path.Path;
	const stdio = yield* Stdio.Stdio;
	const args = yield* stdio.args;
	const project = path.resolve(import.meta.dir, "..");
	const text = yield* fs.readFileString(path.join(project, "bun.lock"));

	const value = yield* Effect.try({
		try: () => Bun.JSONC.parse(text),
		catch: () => new LockError({ message: "Invalid Bun JSONC lockfile" }),
	});

	const lock = yield* Schema.decodeUnknownEffect(Lock)(value);

	const packages = Object.fromEntries(
		Object.entries(lock.packages).map(([key, entry]) => {
			const [resolved, , metadata, hash] = entry;
			const at = resolved.lastIndexOf("@");
			const name = resolved.slice(0, at);
			const version = resolved.slice(at + 1);

			return [
				(key.match(packageSegment) ?? []).join("/node_modules/"),
				{
					url: `https://registry.npmjs.org/${name}/-/${path.basename(name)}-${version}.tgz`,
					hash,
					os: metadata.os,
					cpu: metadata.cpu,
				},
			];
		}),
	);

	const output = `${JSON.stringify({ lockHash: createHash("sha256").update(text).digest("hex"), packages }, null, 2)}\n`;
	const target = path.join(project, "nix-deps.json");

	if (args.includes("--check")) {
		const previous = yield* fs
			.readFileString(target)
			.pipe(Effect.orElseSucceed(() => ""));

		if (previous !== output) {
			return yield* new LockError({
				message: "Nix dependency manifest is stale; run bun run nix:deps.",
			});
		}
	} else {
		yield* fs.writeFileString(target, output);
	}
});

BunRuntime.runMain(generate.pipe(Effect.provide(BunServices.layer)));
