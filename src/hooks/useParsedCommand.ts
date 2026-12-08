import { useState } from "react";
import { buildParsedCommand } from "../core/shells";
import type { ParsedCommand } from "../core/shells/common";

export interface UseParsedCommandOptions {
	command: string;
}

export function useParsedCommand({ command }: UseParsedCommandOptions) {
	const [parsedCommand, setParsedCommand] = useState<ParsedCommand>(() => {
		return buildParsedCommand(command);
	});

	const [previousCommand, setPreviousCommand] = useState(command);
	if (previousCommand !== command) {
		setPreviousCommand(command);
		setParsedCommand(buildParsedCommand(command));
	}

	return {
		parsedCommand,
		setParsedCommand,
	};
}
