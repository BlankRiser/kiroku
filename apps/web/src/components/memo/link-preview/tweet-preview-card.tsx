import { useEffect } from "react";
import { EmbeddedTweet, TweetSkeleton, useTweet } from "react-tweet";

import { getServerUrl } from "@/lib/runtime-env";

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
  const apiUrl = `${getServerUrl()}/api/tweet/${tweetId}`;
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
