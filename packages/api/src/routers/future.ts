import type { NoteItem, TaskItem } from "@kiroku/shared/schemas/memo";

import { workspaceProcedure } from "../index";

// Future section API stubs so TanStack DB collections for Notes and Tasks can bind cleanly.
export const notesRouter = {
  list: workspaceProcedure.handler((): NoteItem[] => []),
};

export const tasksRouter = {
  list: workspaceProcedure.handler((): TaskItem[] => []),
};
