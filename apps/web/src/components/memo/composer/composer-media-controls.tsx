import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Button } from "@kiroku/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@kiroku/ui/components/tooltip";
import { cn } from "@kiroku/ui/lib/utils";
import {
  FileText,
  GripVertical,
  Loader2,
  Mic,
  Paperclip,
  Square,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { getServerUrl } from "@/lib/runtime-env";

export interface ComposerAttachment {
  filename: string;
  id: string;
  kind: "image" | "audio" | "file";
  mimeType: string;
  url: string;
}

export async function uploadComposerFile(
  file: File
): Promise<ComposerAttachment> {
  const formData = new FormData();
  formData.append("file", file);

  const response = await globalThis.fetch(`${getServerUrl()}/api/uploads`, {
    method: "POST",
    body: formData,
    credentials: "include",
  });

  if (!response.ok) {
    const errorData = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new Error(errorData?.error ?? "Upload failed");
  }

  const data = (await response.json()) as {
    filename: string;
    mimeType: string;
    url: string;
  };

  let kind: ComposerAttachment["kind"] = "file";
  if (data.mimeType.startsWith("image/")) {
    kind = "image";
  } else if (data.mimeType.startsWith("audio/")) {
    kind = "audio";
  }

  return {
    id: crypto.randomUUID(),
    url: data.url,
    filename: data.filename,
    mimeType: data.mimeType,
    kind,
  };
}

function renderAttachmentThumb(attachment: ComposerAttachment) {
  if (attachment.kind === "image") {
    return (
      <img
        alt={attachment.filename}
        className="size-6 shrink-0 rounded object-cover"
        height={24}
        src={attachment.url}
        width={24}
      />
    );
  }
  if (attachment.kind === "audio") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded bg-primary/10 text-primary">
        <Mic className="size-3.5" />
      </span>
    );
  }
  return (
    <span className="flex size-6 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
      <FileText className="size-3.5" />
    </span>
  );
}

function SortableAttachmentChip({
  attachment,
  onRemove,
}: {
  attachment: ComposerAttachment;
  onRemove: (id: string) => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: attachment.id });

  const handleRemoveClick = useCallback(() => {
    onRemove(attachment.id);
  }, [attachment.id, onRemove]);

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      className={cn(
        "group/chip flex items-center gap-1.5 rounded-lg border border-border/80 bg-background/85 py-1 pr-1 pl-1.5 text-xs shadow-2xs transition-colors",
        isDragging && "z-10 border-primary/50 bg-card shadow-sm"
      )}
      ref={setNodeRef}
      style={style}
    >
      <button
        aria-label={`Reorder ${attachment.filename}`}
        className="cursor-grab touch-none text-muted-foreground/70 hover:text-foreground active:cursor-grabbing"
        type="button"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-3" />
      </button>

      {renderAttachmentThumb(attachment)}

      <span className="max-w-32 truncate font-medium text-[11.5px] text-foreground">
        {attachment.filename}
      </span>

      <button
        aria-label={`Remove ${attachment.filename}`}
        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        onClick={handleRemoveClick}
        type="button"
      >
        <X className="size-3" />
      </button>
    </div>
  );
}

export function ComposerAttachmentTray({
  attachments,
  isUploading,
  onReorder,
  onRemove,
}: {
  attachments: readonly ComposerAttachment[];
  isUploading: boolean;
  onRemove: (id: string) => void;
  onReorder: (next: ComposerAttachment[]) => void;
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 4 },
    })
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      if (!over || active.id === over.id) {
        return;
      }
      const oldIndex = attachments.findIndex((item) => item.id === active.id);
      const newIndex = attachments.findIndex((item) => item.id === over.id);
      if (oldIndex !== -1 && newIndex !== -1) {
        onReorder(arrayMove([...attachments], oldIndex, newIndex));
      }
    },
    [attachments, onReorder]
  );

  if (attachments.length === 0 && !isUploading) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5 px-3.5 pb-2">
      <DndContext
        collisionDetection={closestCenter}
        onDragEnd={handleDragEnd}
        sensors={sensors}
      >
        <SortableContext
          items={attachments.map((item) => item.id)}
          strategy={horizontalListSortingStrategy}
        >
          {attachments.map((attachment) => (
            <SortableAttachmentChip
              attachment={attachment}
              key={attachment.id}
              onRemove={onRemove}
            />
          ))}
        </SortableContext>
      </DndContext>

      {isUploading ? (
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-border/70 border-dashed px-2.5 py-1 text-[11.5px] text-muted-foreground">
          <Loader2 className="size-3 animate-spin" />
          <span>Uploading...</span>
        </span>
      ) : null}
    </div>
  );
}

function pickSupportedAudioMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") {
    return undefined;
  }
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg",
  ];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return undefined;
}

function getAudioExtensionForMime(mimeType: string): string {
  if (mimeType.includes("mp4") || mimeType.includes("aac")) {
    return "m4a";
  }
  if (mimeType.includes("ogg")) {
    return "ogg";
  }
  return "webm";
}

export function ComposerMediaToolbarButtons({
  isUploading,
  onFilesSelected,
  onVoiceUploaded,
}: {
  isUploading: boolean;
  onFilesSelected: (files: FileList | File[]) => void;
  onVoiceUploaded: (attachment: ComposerAttachment) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!isRecording) {
      setElapsedSeconds(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [isRecording]);

  const handleToggleRecording = useCallback(async () => {
    if (isRecording && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecording(false);
      return;
    }

    if (typeof window !== "undefined" && !window.isSecureContext) {
      toast.error("Voice recording requires HTTPS or localhost");
      return;
    }

    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      toast.error("Voice recording is not supported in this browser");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = pickSupportedAudioMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        for (const track of stream.getTracks()) {
          track.stop();
        }
        const resolvedMime = recorder.mimeType || preferredMime || "audio/webm";
        const blob = new Blob(chunksRef.current, { type: resolvedMime });
        if (blob.size === 0) {
          toast.error("No audio captured. Check your microphone input.");
          return;
        }
        const ext = getAudioExtensionForMime(resolvedMime);
        const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
        const voiceFile = new File([blob], `voice-${timestamp}.${ext}`, {
          type: resolvedMime,
        });
        try {
          const uploaded = await uploadComposerFile(voiceFile);
          onVoiceUploaded({ ...uploaded, kind: "audio" });
          toast.success("Voice memo attached");
        } catch (err) {
          toast.error(
            err instanceof Error ? err.message : "Could not upload voice memo"
          );
        }
      };

      recorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Microphone permission denied or unavailable"
      );
    }
  }, [isRecording, onVoiceUploaded]);

  const handleFileInputChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      if (event.target.files && event.target.files.length > 0) {
        onFilesSelected(event.target.files);
        event.target.value = "";
      }
    },
    [onFilesSelected]
  );

  const handleAttachClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleRecordButtonClick = useCallback(() => {
    handleToggleRecording().catch(() => undefined);
  }, [handleToggleRecording]);

  const formattedTime = `${Math.floor(elapsedSeconds / 60)}:${String(
    elapsedSeconds % 60
  ).padStart(2, "0")}`;

  return (
    <>
      <input
        className="hidden"
        multiple
        onChange={handleFileInputChange}
        ref={fileInputRef}
        type="file"
      />

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label="Attach image or file"
              className="text-muted-foreground hover:text-foreground"
              disabled={isUploading}
              onClick={handleAttachClick}
              size="icon-xs"
              type="button"
              variant="ghost"
            />
          }
        >
          <Paperclip className="size-3.5" />
        </TooltipTrigger>
        <TooltipContent side="bottom">
          Attach image or file (or drop / paste)
        </TooltipContent>
      </Tooltip>

      <Tooltip>
        <TooltipTrigger
          render={
            <Button
              aria-label={isRecording ? "Stop recording" : "Record voice memo"}
              aria-pressed={isRecording}
              className={cn(
                isRecording
                  ? "gap-1 bg-destructive/15 px-2 text-destructive hover:bg-destructive/20 hover:text-destructive"
                  : "text-muted-foreground hover:text-foreground"
              )}
              onClick={handleRecordButtonClick}
              size={isRecording ? "xs" : "icon-xs"}
              type="button"
              variant="ghost"
            />
          }
        >
          {isRecording ? (
            <>
              <Square className="size-3 fill-current" />
              <span className="font-mono text-[11px] tabular-nums">
                {formattedTime}
              </span>
            </>
          ) : (
            <Mic className="size-3.5" />
          )}
        </TooltipTrigger>
        <TooltipContent side="bottom">
          {isRecording ? "Stop and attach voice memo" : "Record voice memo"}
        </TooltipContent>
      </Tooltip>
    </>
  );
}
