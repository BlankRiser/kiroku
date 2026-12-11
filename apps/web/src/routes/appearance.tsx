import { Button } from "@kiroku/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@kiroku/ui/components/card";
import { Checkbox } from "@kiroku/ui/components/checkbox";
import { Input } from "@kiroku/ui/components/input";
import { Label } from "@kiroku/ui/components/label";
import { createFileRoute } from "@tanstack/react-router";
import { type ChangeEvent, useCallback, useState } from "react";
import { toast } from "sonner";

import { AppearanceSelector } from "@/components/appearance-selector";

export const Route = createFileRoute("/appearance")({
  component: AppearancePage,
});

function AppearancePage() {
  const [sampleChecked, setSampleChecked] = useState(true);
  const [sampleText, setSampleText] = useState("Field notes");

  const handlePreviewToast = useCallback(() => {
    toast.success("Theme tokens applied");
  }, []);

  const handleSampleTextChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      setSampleText(event.target.value);
    },
    []
  );

  const handleSampleCheckedChange = useCallback((checked: boolean) => {
    setSampleChecked(checked);
  }, []);

  return (
    <main className="mx-auto w-full max-w-5xl space-y-8 px-4 py-8">
      <AppearanceSelector />

      <Card>
        <CardHeader>
          <CardTitle>Semantic Token Preview</CardTitle>
          <CardDescription>
            Verify surface contrast, borders, muted labels, chart tones, and
            interactive states across the active theme.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-wrap items-center gap-2.5">
            <Button onClick={handlePreviewToast}>Primary action</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="destructive">Destructive</Button>
            <Button disabled>Disabled</Button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="appearance-preview-input">Sample input</Label>
              <Input
                id="appearance-preview-input"
                onChange={handleSampleTextChange}
                placeholder="Type to inspect focus ring..."
                value={sampleText}
              />
              <p className="text-muted-foreground text-xs">
                Uses input fill, border, muted placeholder, and focus ring
                tokens.
              </p>
            </div>

            <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-muted/50 p-3.5">
              <div className="flex items-center gap-2.5">
                <Checkbox
                  checked={sampleChecked}
                  id="appearance-preview-checkbox"
                  onCheckedChange={handleSampleCheckedChange}
                />
                <Label
                  className="cursor-pointer"
                  htmlFor="appearance-preview-checkbox"
                >
                  Selected &amp; checked state
                </Label>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-muted-foreground text-xs">Charts:</span>
                <span className="h-3 flex-1 rounded-full bg-chart-1" />
                <span className="h-3 flex-1 rounded-full bg-chart-2" />
                <span className="h-3 flex-1 rounded-full bg-chart-3" />
                <span className="h-3 flex-1 rounded-full bg-chart-4" />
                <span className="h-3 flex-1 rounded-full bg-chart-5" />
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
