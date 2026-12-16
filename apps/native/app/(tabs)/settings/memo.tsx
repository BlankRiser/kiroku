import { Ionicons } from "@expo/vector-icons";
import {
  TAG_COLORS,
  type TagColor,
  type TagColorMeta,
} from "@kiroku/shared/constants/tags";
import {
  LINK_PREVIEW_STYLES,
  type LinkPreviewStyle,
  MAP_STYLE_IDS,
  type MapStyleId,
  MEMO_DISPLAY_LENGTHS,
  MEMO_PREVIEW_LAYOUTS,
  type MemoDisplayLength,
  type MemoPreviewLayout,
  type TagItem,
} from "@kiroku/shared/schemas/memo";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Input, Spinner, useThemeColor, useToast } from "heroui-native";
import { useCallback, useState } from "react";
import { Pressable, Switch, Text, View } from "react-native";

import { Container } from "@/components/container";
import { TagBadge } from "@/components/memo/tag-badge";
import { useServer } from "@/contexts/server-context";
import type { ServerOrpc } from "@/utils/orpc";

const DISPLAY_LENGTH_LABELS: Record<MemoDisplayLength, string> = {
  cropped: "Cropped with expand toggle",
  full: "Full length",
};

const PREVIEW_LAYOUT_LABELS: Record<MemoPreviewLayout, string> = {
  inline: "Inline",
  bottom: "Bottom",
};

const LINK_STYLE_LABELS: Record<LinkPreviewStyle, string> = {
  card: "Rich card",
  compact: "Compact row",
  banner: "Editorial banner",
  "thumb-left": "Media left",
  minimal: "Minimal link",
  magazine: "Magazine split",
  pill: "Inline pill",
  commerce: "Commerce",
  "text-only": "Text only",
};

const MAP_STYLE_LABELS: Record<MapStyleId, string> = {
  versatiles: "VersaTiles",
  osm: "OpenStreetMap",
  liberty: "Liberty",
};

const MAX_FILE_SIZE_OPTIONS = [5, 10, 15, 25, 50, 100] as const;

function OptionCheckRow<T extends string>({
  value,
  label,
  isSelected,
  showDivider = false,
  onSelect,
}: {
  value: T;
  label: string;
  isSelected: boolean;
  showDivider?: boolean;
  onSelect: (value: T) => void;
}) {
  const accentColor = useThemeColor("accent");

  const handlePress = useCallback(() => {
    onSelect(value);
  }, [onSelect, value]);

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="radio"
      accessibilityState={{ selected: isSelected }}
      className={`min-h-12 flex-row items-center justify-between px-4 py-3 active:opacity-70 ${
        showDivider ? "border-border border-b" : ""
      }`}
      onPress={handlePress}
    >
      <Text className="text-base text-foreground">{label}</Text>
      {isSelected ? (
        <Ionicons color={accentColor} name="checkmark" size={19} />
      ) : null}
    </Pressable>
  );
}

function TagColorSwatch({
  color,
  isSelected,
  onSelect,
}: {
  color: TagColorMeta;
  isSelected: boolean;
  onSelect: (id: TagColor) => void;
}) {
  const handlePress = useCallback(() => {
    onSelect(color.id);
  }, [color.id, onSelect]);

  return (
    <Pressable
      accessibilityLabel={`${color.label} tag color`}
      accessibilityRole="radio"
      accessibilityState={{ selected: isSelected }}
      className="h-7 w-7 items-center justify-center rounded-full"
      hitSlop={10}
      onPress={handlePress}
      style={{
        backgroundColor: color.hex,
        borderWidth: isSelected ? 2 : 0,
        borderColor: "#fff",
      }}
    >
      {isSelected ? <Ionicons color="#fff" name="checkmark" size={13} /> : null}
    </Pressable>
  );
}

function TagManageRow({
  tag,
  dangerColor,
  showDivider,
  onDelete,
}: {
  tag: TagItem;
  dangerColor: string;
  showDivider: boolean;
  onDelete: (id: string) => void;
}) {
  const handleDelete = useCallback(() => {
    onDelete(tag.id);
  }, [onDelete, tag.id]);

  return (
    <View
      className={`flex-row items-center justify-between py-2 ${
        showDivider ? "border-border/60 border-b" : ""
      }`}
    >
      <TagBadge color={tag.color} name={tag.name} />
      <Pressable
        accessibilityLabel={`Delete ${tag.name}`}
        accessibilityRole="button"
        className="min-h-9 min-w-9 items-center justify-center p-1.5 active:opacity-60"
        hitSlop={10}
        onPress={handleDelete}
      >
        <Ionicons color={dangerColor} name="trash-outline" size={16} />
      </Pressable>
    </View>
  );
}

function MemoSettingsContent({ orpc }: { orpc: ServerOrpc }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const accentColor = useThemeColor("accent");
  const dangerColor = useThemeColor("danger");

  const [newTagName, setNewTagName] = useState("");
  const [newTagColor, setNewTagColor] = useState<TagColor>("sage");

  const defaultsQuery = useQuery(
    orpc.preferences.getMemoDefaults.queryOptions()
  );
  const tagsQuery = useQuery(orpc.tags.list.queryOptions());

  const updateMutation = useMutation({
    ...orpc.preferences.updateMemoDefaults.mutationOptions(),
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: orpc.preferences.getMemoDefaults.queryKey(),
      });
    },
    onError: (error) => {
      toast.show({
        variant: "danger",
        label:
          error instanceof Error
            ? error.message
            : "Could not save memo defaults",
      });
    },
  });

  const createTagMutation = useMutation({
    ...orpc.tags.create.mutationOptions(),
    onSuccess: () => {
      setNewTagName("");
      qc.invalidateQueries({ queryKey: orpc.tags.list.queryKey() });
      toast.show({ variant: "success", label: "Tag created" });
    },
    onError: (error) => {
      toast.show({
        variant: "danger",
        label: error instanceof Error ? error.message : "Could not create tag",
      });
    },
  });

  const deleteTagMutation = useMutation({
    ...orpc.tags.delete.mutationOptions(),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: orpc.tags.list.queryKey() });
    },
  });

  const defaults = defaultsQuery.data;
  const tags = tagsQuery.data ?? [];

  const updateField = useCallback(
    (patch: {
      defaultMemoPrivate?: boolean;
      defaultTagId?: string | null;
      linkPreviewStyle?: LinkPreviewStyle;
      mapStyle?: MapStyleId;
      maxUploadSizeMb?: number;
      memoDisplayLength?: MemoDisplayLength;
      memoPreviewLayout?: MemoPreviewLayout;
    }) => {
      if (!defaults) {
        return;
      }
      updateMutation.mutate({
        defaultMemoPrivate:
          patch.defaultMemoPrivate ?? defaults.defaultMemoPrivate,
        defaultTagId:
          patch.defaultTagId === undefined
            ? defaults.defaultTagId
            : patch.defaultTagId,
        memoPreviewLayout:
          patch.memoPreviewLayout ?? defaults.memoPreviewLayout,
        memoDisplayLength:
          patch.memoDisplayLength ?? defaults.memoDisplayLength,
        linkPreviewStyle: patch.linkPreviewStyle ?? defaults.linkPreviewStyle,
        mapStyle: patch.mapStyle ?? defaults.mapStyle,
        maxUploadSizeMb: patch.maxUploadSizeMb ?? defaults.maxUploadSizeMb,
      });
    },
    [defaults, updateMutation]
  );

  const handleTogglePrivate = useCallback(
    (value: boolean) => updateField({ defaultMemoPrivate: value }),
    [updateField]
  );

  const handleClearDefaultTag = useCallback(
    () => updateField({ defaultTagId: null }),
    [updateField]
  );

  const handleSelectDefaultTag = useCallback(
    (tagId: string) => updateField({ defaultTagId: tagId }),
    [updateField]
  );

  const handleSelectDisplayLength = useCallback(
    (memoDisplayLength: MemoDisplayLength) =>
      updateField({ memoDisplayLength }),
    [updateField]
  );

  const handleSelectPreviewLayout = useCallback(
    (memoPreviewLayout: MemoPreviewLayout) =>
      updateField({ memoPreviewLayout }),
    [updateField]
  );

  const handleSelectLinkStyle = useCallback(
    (linkPreviewStyle: LinkPreviewStyle) => updateField({ linkPreviewStyle }),
    [updateField]
  );

  const handleSelectMapStyle = useCallback(
    (mapStyle: MapStyleId) => updateField({ mapStyle }),
    [updateField]
  );

  const handleSelectMaxFileSize = useCallback(
    (sizeStr: string) => updateField({ maxUploadSizeMb: Number(sizeStr) }),
    [updateField]
  );

  const handleCreateTag = useCallback(() => {
    const trimmed = newTagName.trim();
    if (!trimmed) {
      return;
    }
    createTagMutation.mutate({ name: trimmed, color: newTagColor });
  }, [createTagMutation, newTagColor, newTagName]);

  const handleDeleteTag = useCallback(
    (id: string) => {
      deleteTagMutation.mutate({ id });
    },
    [deleteTagMutation]
  );

  if (defaultsQuery.status === "pending") {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Spinner color="default" size="md" />
      </View>
    );
  }

  if (!defaults) {
    return (
      <Container className="p-5">
        <View className="items-center rounded-2xl border border-border bg-surface p-6">
          <Ionicons name="alert-circle-outline" size={24} />
          <Text className="mt-2 font-medium text-foreground">
            Could not load memo defaults
          </Text>
        </View>
      </Container>
    );
  }

  return (
    <Container className="p-5" contentContainerStyle={{ paddingBottom: 112 }}>
      <Text className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider">
        Privacy
      </Text>
      <View className="mb-6 flex-row items-center justify-between rounded-2xl border border-border bg-surface p-4">
        <View className="flex-1 pr-3">
          <Text className="font-medium text-base text-foreground">
            Private by default
          </Text>
          <Text className="mt-0.5 text-muted text-xs">
            Automatically mark new memos as private (requires a 6-digit PIN)
          </Text>
        </View>
        <Switch
          onValueChange={handleTogglePrivate}
          trackColor={{ true: accentColor }}
          value={defaults.defaultMemoPrivate}
        />
      </View>

      <Text className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider">
        Default Tag
      </Text>
      <View className="mb-6 rounded-2xl border border-border bg-surface p-4">
        <View className="flex-row flex-wrap gap-2">
          <Pressable
            className={`rounded-full border px-3 py-1 ${
              defaults.defaultTagId === null
                ? "border-accent bg-accent"
                : "border-border bg-default/50"
            }`}
            onPress={handleClearDefaultTag}
          >
            <Text
              className={`font-medium text-xs ${
                defaults.defaultTagId === null
                  ? "text-accent-foreground"
                  : "text-foreground"
              }`}
            >
              None
            </Text>
          </Pressable>
          {tags.map((tag) => (
            <TagBadge
              color={tag.color}
              isSelected={defaults.defaultTagId === tag.id}
              key={tag.id}
              name={tag.name}
              onPressId={handleSelectDefaultTag}
              tagId={tag.id}
            />
          ))}
        </View>
      </View>

      <Text className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider">
        Manage Tags
      </Text>
      <View className="mb-6 rounded-2xl border border-border bg-surface p-4">
        <View className="mb-3 flex-row items-center gap-2">
          <View className="flex-1">
            <Input
              onChangeText={setNewTagName}
              onSubmitEditing={handleCreateTag}
              placeholder="New tag name"
              returnKeyType="done"
              value={newTagName}
            />
          </View>
          <Button
            isDisabled={createTagMutation.isPending || !newTagName.trim()}
            onPress={handleCreateTag}
            size="sm"
          >
            {createTagMutation.isPending ? (
              <Spinner color="default" size="sm" />
            ) : (
              <Button.Label>Add</Button.Label>
            )}
          </Button>
        </View>

        <View className="mb-3 flex-row items-center gap-2.5">
          {TAG_COLORS.map((color) => (
            <TagColorSwatch
              color={color}
              isSelected={newTagColor === color.id}
              key={color.id}
              onSelect={setNewTagColor}
            />
          ))}
        </View>

        {tags.length > 0 ? (
          <View className="border-border border-t pt-3">
            {tags.map((tag, index) => (
              <TagManageRow
                dangerColor={dangerColor}
                key={tag.id}
                onDelete={handleDeleteTag}
                showDivider={index < tags.length - 1}
                tag={tag}
              />
            ))}
          </View>
        ) : null}
      </View>

      <Text className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider">
        Memo Display Length
      </Text>
      <View className="mb-6 overflow-hidden rounded-2xl border border-border bg-surface">
        {MEMO_DISPLAY_LENGTHS.map((id, index) => (
          <OptionCheckRow
            isSelected={defaults.memoDisplayLength === id}
            key={id}
            label={DISPLAY_LENGTH_LABELS[id]}
            onSelect={handleSelectDisplayLength}
            showDivider={index < MEMO_DISPLAY_LENGTHS.length - 1}
            value={id}
          />
        ))}
      </View>

      <Text className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider">
        Preview Placement
      </Text>
      <View className="mb-6 overflow-hidden rounded-2xl border border-border bg-surface">
        {MEMO_PREVIEW_LAYOUTS.map((id, index) => (
          <OptionCheckRow
            isSelected={defaults.memoPreviewLayout === id}
            key={id}
            label={PREVIEW_LAYOUT_LABELS[id]}
            onSelect={handleSelectPreviewLayout}
            showDivider={index < MEMO_PREVIEW_LAYOUTS.length - 1}
            value={id}
          />
        ))}
      </View>

      <Text className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider">
        Link Preview Style
      </Text>
      <View className="mb-6 overflow-hidden rounded-2xl border border-border bg-surface">
        {LINK_PREVIEW_STYLES.map((id, index) => (
          <OptionCheckRow
            isSelected={defaults.linkPreviewStyle === id}
            key={id}
            label={LINK_STYLE_LABELS[id]}
            onSelect={handleSelectLinkStyle}
            showDivider={index < LINK_PREVIEW_STYLES.length - 1}
            value={id}
          />
        ))}
      </View>

      <Text className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider">
        Map Style
      </Text>
      <View className="mb-6 overflow-hidden rounded-2xl border border-border bg-surface">
        {MAP_STYLE_IDS.map((id, index) => (
          <OptionCheckRow
            isSelected={defaults.mapStyle === id}
            key={id}
            label={MAP_STYLE_LABELS[id]}
            onSelect={handleSelectMapStyle}
            showDivider={index < MAP_STYLE_IDS.length - 1}
            value={id}
          />
        ))}
      </View>

      <Text className="mb-2 px-1 font-medium text-muted text-xs uppercase tracking-wider">
        Max Upload File Size
      </Text>
      <View className="overflow-hidden rounded-2xl border border-border bg-surface">
        {MAX_FILE_SIZE_OPTIONS.map((sizeMb, index) => (
          <OptionCheckRow
            isSelected={(defaults.maxUploadSizeMb ?? 15) === sizeMb}
            key={sizeMb}
            label={`${sizeMb} MB${sizeMb === 15 ? " (Default)" : ""}`}
            onSelect={handleSelectMaxFileSize}
            showDivider={index < MAX_FILE_SIZE_OPTIONS.length - 1}
            value={String(sizeMb)}
          />
        ))}
      </View>
    </Container>
  );
}

export default function MemoSettingsScreen() {
  const { orpc } = useServer();

  if (!orpc) {
    return null;
  }

  return <MemoSettingsContent orpc={orpc} />;
}
