import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { Spinner, useThemeColor } from "heroui-native";
import { Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Container } from "@/components/container";
import { useServer } from "@/contexts/server-context";
import { useResponsive } from "@/lib/use-responsive";
import type { ServerOrpc } from "@/utils/orpc";

function TasksTabContent({ orpc }: { orpc: ServerOrpc }) {
  const insets = useSafeAreaInsets();
  const { horizontalPadding } = useResponsive();
  const mutedColor = useThemeColor("muted");
  const accentColor = useThemeColor("accent");
  const dangerColor = useThemeColor("danger");

  const todosQuery = useQuery(orpc.todos.list.queryOptions());
  const todos = todosQuery.data ?? [];

  return (
    <Container
      className="bg-background"
      contentContainerStyle={{
        paddingTop: insets.top + 12,
        paddingHorizontal: horizontalPadding,
        paddingBottom: 112,
      }}
    >
      <View className="mb-5 flex-row items-end justify-between">
        <Text
          accessibilityRole="header"
          className="font-bold text-3xl text-foreground tracking-tight"
        >
          Tasks
        </Text>
        {todos.length > 0 ? (
          <Text className="text-muted text-sm">
            {todos.filter((t) => t.status !== "completed").length} remaining
          </Text>
        ) : null}
      </View>

      {todosQuery.status === "pending" ? (
        <View className="flex-1 items-center justify-center py-16">
          <Spinner color="default" size="md" />
        </View>
      ) : null}

      {todosQuery.status === "error" ? (
        <View className="items-center rounded-2xl border border-border bg-surface p-6">
          <Ionicons color={dangerColor} name="alert-circle-outline" size={26} />
          <Text className="mt-2 font-medium text-base text-foreground">
            Could not load tasks
          </Text>
        </View>
      ) : null}

      {todosQuery.status === "success" && todos.length === 0 ? (
        <View className="flex-1 items-center justify-center py-16">
          <View className="mb-3 h-12 w-12 items-center justify-center rounded-2xl bg-surface">
            <Ionicons
              color={mutedColor}
              name="checkmark-circle-outline"
              size={24}
            />
          </View>
          <Text className="font-medium text-base text-foreground">
            All caught up
          </Text>
          <Text className="mt-1 text-center text-muted text-sm">
            Your to-dos will appear here.
          </Text>
        </View>
      ) : null}

      {todos.length > 0 ? (
        <View className="overflow-hidden rounded-2xl border border-border bg-surface">
          {todos.map((todo, index) => {
            const isCompleted = todo.status === "completed";
            return (
              <View
                accessibilityLabel={`${todo.title}, ${isCompleted ? "completed" : "pending"}`}
                accessible
                className={`min-h-12 flex-row items-center gap-3 px-4 py-3.5 ${
                  index < todos.length - 1 ? "border-border border-b" : ""
                }`}
                key={todo.id}
              >
                <Ionicons
                  color={isCompleted ? accentColor : mutedColor}
                  name={isCompleted ? "checkmark-circle" : "ellipse-outline"}
                  size={22}
                />
                <Text
                  className={`flex-1 text-base ${
                    isCompleted ? "text-muted line-through" : "text-foreground"
                  }`}
                >
                  {todo.title}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
    </Container>
  );
}

export default function TasksTabScreen() {
  const { orpc } = useServer();

  if (!orpc) {
    return null;
  }

  return <TasksTabContent orpc={orpc} />;
}
