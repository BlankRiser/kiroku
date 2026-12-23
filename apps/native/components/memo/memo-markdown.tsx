import { Ionicons } from "@expo/vector-icons";
import {
  getCachedHighlightedCode,
  type HighlightedCodeResult,
  highlightCodeToTokens,
} from "@kiroku/shared/utils/shiki";
import { openBrowserAsync } from "expo-web-browser";
import { useThemeColor } from "heroui-native";
import { Fragment, useCallback, useEffect, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  Share,
  Text,
  type TextStyle,
  View,
} from "react-native";

import { useAppTheme } from "@/stores/theme-store";

const HEADING_REGEX = /^(#{1,3})\s+(.*)$/;
const CHECKBOX_REGEX = /^(\s*[-*+]\s+)\[([ xX])\]\s+(.*)$/;
const BULLET_REGEX = /^(\s*)[-*+]\s+(.*)$/;
const ORDERED_REGEX = /^(\s*)(\d+)\.\s+(.*)$/;
const BLOCKQUOTE_REGEX = /^>\s?(.*)$/;
const URL_SCHEME_REGEX = /^[a-zA-Z][a-zA-Z\d+\-.]*:/;
const INLINE_TOKEN_REGEX =
  /(\*\*[^*]+\*\*|`[^`]+`|\[([^\]]+)\]\(([^)\s]+)\)|https?:\/\/[^\s<>()]+)/g;

function normalizeLinkUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || URL_SCHEME_REGEX.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

function InlineLink({
  url,
  label,
  accentColor,
}: {
  url: string;
  label: string;
  accentColor: string;
}) {
  const handlePress = useCallback(async () => {
    const targetUrl = normalizeLinkUrl(url);
    if (!targetUrl) {
      return;
    }
    try {
      await openBrowserAsync(targetUrl);
    } catch {
      try {
        await Linking.openURL(targetUrl);
      } catch {
        // Ignore open URL failures
      }
    }
  }, [url]);

  return (
    <Text
      accessibilityRole="link"
      className="underline"
      onPress={handlePress}
      style={{ color: accentColor }}
    >
      {label}
    </Text>
  );
}

function InlineText({ text }: { text: string }) {
  const accentColor = useThemeColor("accent");
  const nodes: React.ReactNode[] = [];
  let lastIndex = 0;

  INLINE_TOKEN_REGEX.lastIndex = 0;
  let match = INLINE_TOKEN_REGEX.exec(text);
  let keyCounter = 0;

  while (match !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const [full] = match;
    keyCounter += 1;

    if (full.startsWith("**") && full.endsWith("**")) {
      nodes.push(
        <Text className="font-semibold text-foreground" key={keyCounter}>
          {full.slice(2, -2)}
        </Text>
      );
    } else if (full.startsWith("`") && full.endsWith("`")) {
      nodes.push(
        <Text
          className="rounded bg-default px-1 font-mono text-foreground text-xs"
          key={keyCounter}
        >
          {full.slice(1, -1)}
        </Text>
      );
    } else if (match[2] && match[3]) {
      nodes.push(
        <InlineLink
          accentColor={accentColor}
          key={keyCounter}
          label={match[2]}
          url={match[3]}
        />
      );
    } else if (full.startsWith("http")) {
      nodes.push(
        <InlineLink
          accentColor={accentColor}
          key={keyCounter}
          label={full}
          url={full}
        />
      );
    } else {
      nodes.push(full);
    }

    lastIndex = match.index + full.length;
    match = INLINE_TOKEN_REGEX.exec(text);
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return <Text className="text-[15px] text-foreground leading-6">{nodes}</Text>;
}

function CheckboxLine({
  checkboxIndex,
  checked,
  label,
  onToggle,
}: {
  checkboxIndex: number;
  checked: boolean;
  label: string;
  onToggle?: (index: number) => void;
}) {
  const accentColor = useThemeColor("accent");
  const mutedColor = useThemeColor("muted");

  const handlePress = useCallback(() => {
    onToggle?.(checkboxIndex);
  }, [checkboxIndex, onToggle]);

  return (
    <Pressable
      className="flex-row items-start gap-2.5 py-0.5 active:opacity-70"
      onPress={onToggle ? handlePress : undefined}
    >
      <View className="mt-0.5">
        <Ionicons
          color={checked ? accentColor : mutedColor}
          name={checked ? "checkbox" : "square-outline"}
          size={18}
        />
      </View>
      <Text
        className={`flex-1 text-[15px] leading-6 ${
          checked ? "text-muted line-through" : "text-foreground"
        }`}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function renderMarkdownLine(
  line: string,
  index: number,
  checkboxIndex: number,
  onToggleCheckbox?: (checkboxIdx: number) => void
): React.ReactNode {
  const trimmed = line.trim();
  const rowKey = `line-${index}-${trimmed.slice(0, 16)}`;

  if (!trimmed) {
    return <View className="h-1.5" key={rowKey} />;
  }

  const headingMatch = line.match(HEADING_REGEX);
  if (headingMatch) {
    const level = headingMatch[1]?.length ?? 1;
    const headingText = headingMatch[2] ?? "";
    let sizeClass = "font-semibold text-base text-foreground";
    if (level === 1) {
      sizeClass = "font-bold text-lg text-foreground";
    } else if (level === 2) {
      sizeClass = "font-semibold text-[16px] text-foreground";
    }
    return (
      <Text className={sizeClass} key={rowKey}>
        {headingText}
      </Text>
    );
  }

  const checkboxMatch = line.match(CHECKBOX_REGEX);
  if (checkboxMatch) {
    return (
      <CheckboxLine
        checkboxIndex={checkboxIndex}
        checked={checkboxMatch[2]?.toLowerCase() === "x"}
        key={rowKey}
        label={checkboxMatch[3] ?? ""}
        onToggle={onToggleCheckbox}
      />
    );
  }

  const bulletMatch = line.match(BULLET_REGEX);
  if (bulletMatch) {
    return (
      <View className="flex-row items-start gap-2 pl-1" key={rowKey}>
        <Text className="text-[15px] text-muted leading-6">•</Text>
        <View className="flex-1">
          <InlineText text={bulletMatch[2] ?? ""} />
        </View>
      </View>
    );
  }

  const orderedMatch = line.match(ORDERED_REGEX);
  if (orderedMatch) {
    return (
      <View className="flex-row items-start gap-2 pl-1" key={rowKey}>
        <Text className="font-medium text-[15px] text-muted leading-6">
          {orderedMatch[2]}.
        </Text>
        <View className="flex-1">
          <InlineText text={orderedMatch[3] ?? ""} />
        </View>
      </View>
    );
  }

  const quoteMatch = line.match(BLOCKQUOTE_REGEX);
  if (quoteMatch) {
    return (
      <View className="rounded-r-lg bg-default/70 px-3 py-1.5" key={rowKey}>
        <Text className="text-[14px] text-muted italic leading-6">
          {quoteMatch[1] ?? ""}
        </Text>
      </View>
    );
  }

  return <InlineText key={rowKey} text={line} />;
}

function NativeCodeBlock({
  code,
  language,
}: {
  code: string;
  language: string;
}) {
  const { resolvedMode } = useAppTheme();
  const mutedColor = useThemeColor("muted");
  const accentColor = useThemeColor("accent");
  const [copied, setCopied] = useState(false);
  const [highlighted, setHighlighted] = useState<HighlightedCodeResult | null>(
    () => getCachedHighlightedCode(code, language, resolvedMode)
  );

  useEffect(() => {
    const cached = getCachedHighlightedCode(code, language, resolvedMode);
    if (cached) {
      setHighlighted(cached);
      return;
    }

    let cancelled = false;
    highlightCodeToTokens(code, language, resolvedMode)
      .then((result) => {
        if (!cancelled) {
          setHighlighted(result);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [code, language, resolvedMode]);

  const handleCopy = useCallback(async () => {
    try {
      const clipboard = await import("expo-clipboard");
      await clipboard.setStringAsync(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      try {
        await Share.share({ message: code });
      } catch {
        // Ignore share/clipboard failures
      }
    }
  }, [code]);

  return (
    <View className="my-1.5 overflow-hidden rounded-xl border border-border bg-surface">
      <View className="flex-row items-center justify-between border-border/70 border-b bg-default/70 px-3 py-1.5">
        <Text className="font-mono text-[11px] text-muted uppercase tracking-wider">
          {language || "code"}
        </Text>
        <Pressable
          accessibilityLabel="Copy code block"
          accessibilityRole="button"
          className="flex-row items-center gap-1 rounded-md px-1.5 py-0.5 active:opacity-70"
          hitSlop={8}
          onPress={handleCopy}
        >
          <Ionicons
            color={copied ? accentColor : mutedColor}
            name={copied ? "checkmark" : "copy-outline"}
            size={13}
          />
          <Text
            className="text-[11px]"
            style={{ color: copied ? accentColor : mutedColor }}
          >
            {copied ? "Copied" : "Copy"}
          </Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 12 }}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        <Text
          className="font-mono text-foreground text-xs leading-5"
          selectable
        >
          {highlighted ? (
            highlighted.lines.map((line, lineIndex) => {
              const lineKey = `l-${lineIndex}`;
              return (
                <Fragment key={lineKey}>
                  {lineIndex > 0 ? "\n" : null}
                  {line.map((token, tokenIndex) => {
                    const tokenKey = `t-${lineIndex}-${tokenIndex}`;
                    const style: TextStyle = {};
                    if (token.color) {
                      style.color = token.color;
                    }
                    if (token.italic) {
                      style.fontStyle = "italic";
                    }
                    if (token.bold) {
                      style.fontWeight = "600";
                    }
                    if (token.underline) {
                      style.textDecorationLine = "underline";
                    }
                    return (
                      <Text key={tokenKey} style={style}>
                        {token.content}
                      </Text>
                    );
                  })}
                </Fragment>
              );
            })
          ) : (
            <Text>{code}</Text>
          )}
        </Text>
      </ScrollView>
    </View>
  );
}

export function MemoMarkdown({
  content,
  checkboxOffset = 0,
  onToggleCheckbox,
}: {
  content: string;
  checkboxOffset?: number;
  onToggleCheckbox?: (checkboxIndex: number) => void;
}) {
  const lines = content.split("\n");

  let inCodeBlock = false;
  let codeLanguage = "";
  let codeLines: string[] = [];
  let codeStartIndex = 0;
  let currentCheckboxIndex = checkboxOffset;
  const renderedBlocks: React.ReactNode[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (trimmed.startsWith("```")) {
      if (inCodeBlock) {
        renderedBlocks.push(
          <NativeCodeBlock
            code={codeLines.join("\n")}
            key={`code-${codeStartIndex}-${codeLanguage}`}
            language={codeLanguage}
          />
        );
        inCodeBlock = false;
        codeLanguage = "";
        codeLines = [];
      } else {
        inCodeBlock = true;
        codeLanguage = trimmed.slice(3).trim();
        codeLines = [];
        codeStartIndex = i;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(line);
      continue;
    }

    const isCheckbox = CHECKBOX_REGEX.test(line);
    renderedBlocks.push(
      renderMarkdownLine(line, i, currentCheckboxIndex, onToggleCheckbox)
    );
    if (isCheckbox) {
      currentCheckboxIndex += 1;
    }
  }

  if (inCodeBlock && codeLines.length > 0) {
    renderedBlocks.push(
      <NativeCodeBlock
        code={codeLines.join("\n")}
        key={`code-${codeStartIndex}-${codeLanguage}`}
        language={codeLanguage}
      />
    );
  }

  return <View className="gap-1">{renderedBlocks}</View>;
}
