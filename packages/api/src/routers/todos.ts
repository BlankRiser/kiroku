import {
  clearCompletedTodos,
  createTodo,
  createTodoList,
  deleteTodo,
  deleteTodoList,
  listTodoLists,
  listTodos,
  updateTodo,
  updateTodoList,
} from "@kiroku/db/todos";
import {
  createTodoInputSchema,
  createTodoListInputSchema,
  updateTodoInputSchema,
  updateTodoListInputSchema,
} from "@kiroku/shared/schemas/todo";
import { ORPCError } from "@orpc/server";
import z from "zod";

import { workspaceProcedure } from "../index";

export const todosRouter = {
  list: workspaceProcedure.handler(async ({ context }) =>
    listTodos(context.db, context.workspaceUserId)
  ),

  create: workspaceProcedure
    .input(createTodoInputSchema)
    .handler(async ({ context, input }) =>
      createTodo(context.db, context.workspaceUserId, input)
    ),

  update: workspaceProcedure
    .input(updateTodoInputSchema)
    .handler(async ({ context, input }) => {
      const updated = await updateTodo(
        context.db,
        context.workspaceUserId,
        input
      );
      if (!updated) {
        throw new ORPCError("NOT_FOUND", { message: "To-do not found" });
      }
      return updated;
    }),

  delete: workspaceProcedure
    .input(z.object({ id: z.string().min(1) }))
    .handler(async ({ context, input }) => {
      const deleted = await deleteTodo(
        context.db,
        context.workspaceUserId,
        input.id
      );
      return { deleted, id: input.id };
    }),

  clearCompleted: workspaceProcedure.handler(async ({ context }) => {
    const count = await clearCompletedTodos(
      context.db,
      context.workspaceUserId
    );
    return { count };
  }),

  lists: {
    list: workspaceProcedure.handler(async ({ context }) =>
      listTodoLists(context.db, context.workspaceUserId)
    ),

    create: workspaceProcedure
      .input(createTodoListInputSchema)
      .handler(async ({ context, input }) =>
        createTodoList(context.db, context.workspaceUserId, input)
      ),

    update: workspaceProcedure
      .input(updateTodoListInputSchema)
      .handler(async ({ context, input }) => {
        const updated = await updateTodoList(
          context.db,
          context.workspaceUserId,
          input
        );
        if (!updated) {
          throw new ORPCError("NOT_FOUND", { message: "List not found" });
        }
        return updated;
      }),

    delete: workspaceProcedure
      .input(z.object({ id: z.string().min(1) }))
      .handler(async ({ context, input }) => {
        const deleted = await deleteTodoList(
          context.db,
          context.workspaceUserId,
          input.id
        );
        return { deleted, id: input.id };
      }),
  },
};
