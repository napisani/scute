import { BunRuntime, BunServices } from "@effect/platform-bun";
import { Command, CommanderError } from "commander";
import {
	Effect,
	Layer,
	Predicate,
	Result,
	Schema,
	Stdio,
	Stream,
} from "effect";
import { FetchHttpClient } from "effect/http";
import { build } from "./commands/build";
import { configDebug } from "./commands/config-debug";
import { init } from "./commands/init";
import { loadSettings, Settings } from "./config";
import { Manuals } from "./core/llm-context";
import { SCUTE_VERSION } from "./version";

const Invocation = Schema.Union([
	Schema.Struct({ kind: Schema.Literal("init"), shell: Schema.String }),
	Schema.Struct({
		kind: Schema.Literal("build"),
		input: Schema.Array(Schema.String),
	}),
	Schema.Struct({ kind: Schema.Literal("config-debug") }),
]);

const Options = Schema.Struct({
	config: Schema.optional(Schema.Union([Schema.Boolean, Schema.String])),
});

class CliError extends Schema.TaggedError<CliError>()("CliError", {
	exitCode: Schema.Int,
}) {}

const parseInvocation = Effect.fn("parseInvocation")(function* (
	args: readonly string[],
) {
	const program = new Command();
	let invocation: typeof Invocation.Encoded | undefined;

	program
		.name("scute")
		.description("AI-powered shell assistant")
		.version(SCUTE_VERSION, "--version", "Output the current version")
		.option("-c, --config [file]", "Path to config YAML file")
		.exitOverride();

	program
		.command("init <shell>")
		.description('Prints the shell integration script (e.g., "bash")')
		.action((shell: string) => {
			invocation = { kind: "init", shell };
		});
	program
		.command("build")
		.argument("[input...]", "Input to tokenize")
		.action((input: string[]) => {
			invocation = { kind: "build", input };
		});
	program
		.command("config-debug")
		.description(
			"Print the resolved configuration and related environment values",
		)
		.action(() => {
			invocation = { kind: "config-debug" };
		});

	const parse = yield* Effect.result(
		Effect.try({
			try: () => program.parse([...args], { from: "user" }),
			catch: (error) => {
				if (!(error instanceof CommanderError)) {
					throw error;
				}

				return new CliError({ exitCode: error.exitCode });
			},
		}),
	);

	if (Result.isFailure(parse)) {
		return parse.failure.exitCode === 0 ? null : yield* parse.failure;
	}

	const command = yield* Schema.decodeUnknownEffect(Invocation)(invocation);
	const { config } = yield* Schema.decodeUnknownEffect(Options)(program.opts());

	return {
		command,
		configPath: Predicate.isString(config) ? config : undefined,
	};
});

const program = Effect.gen(function* () {
	const stdio = yield* Stdio.Stdio;
	const args = yield* stdio.args;
	const invocation = yield* parseInvocation(args);

	if (!invocation) {
		return;
	}

	const settings = yield* loadSettings(invocation.configPath);
	const { command } = invocation;

	switch (command.kind) {
		case "init":
			return yield* init(command.shell).pipe(
				Effect.provideService(Settings, settings),
			);
		case "config-debug":
			return yield* configDebug().pipe(
				Effect.provideService(Settings, settings),
			);
		case "build":
			return yield* build(command.input).pipe(
				Effect.provide(Manuals.layer),
				Effect.provideService(Settings, settings),
			);
	}
}).pipe(
	Effect.tapError((error) =>
		Effect.gen(function* () {
			if (error instanceof CliError) {
				return;
			}

			const stdio = yield* Stdio.Stdio;
			yield* Stream.run(
				Stream.succeed(`${error.message}\n`),
				stdio.stderr(),
			).pipe(Effect.ignore);
		}),
	),
	Effect.provide(Layer.merge(BunServices.layer, FetchHttpClient.layer)),
);

BunRuntime.runMain(program, { disableErrorReporting: true });
