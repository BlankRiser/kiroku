import { useEffect } from "react";
import { EmbeddedTweet, TweetSkeleton, useTweet } from "react-tweet";

import { ENV } from "@/env";

const TRAILING_SLASH_REGEX = /\/$/;

interface TweetPreviewCardProps {
  onUnavailable?: (url: string) => void;
  tweetId: string;
  url: string;
}

export function TweetPreviewCard({
  url,
  tweetId,
  onUnavailable,
}: TweetPreviewCardProps) {
  const apiUrl = `${ENV.VITE_SERVER_URL.replace(TRAILING_SLASH_REGEX, "")}/api/tweet/${tweetId}`;
  const { data, error, isLoading } = useTweet(undefined, apiUrl);

  const isUnavailable = !isLoading && (Boolean(error) || !data);

  useEffect(() => {
    if (isUnavailable) {
      onUnavailable?.(url);
    }
  }, [isUnavailable, onUnavailable, url]);

  if (isLoading) {
    return (
      <div className="kiroku-tweet max-w-[550px]" data-memo-preview="true">
        <TweetSkeleton />
      </div>
    );
  }

  if (!data || error) {
    return null;
  }

  return (
    <div className="kiroku-tweet max-w-[550px]" data-memo-preview="true">
      <EmbeddedTweet tweet={data} />
    </div>
  );
}
