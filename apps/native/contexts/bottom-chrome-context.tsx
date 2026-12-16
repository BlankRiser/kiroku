import type React from "react";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import {
  Easing,
  type SharedValue,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const HIDE_DELTA_THRESHOLD = 6;
const SHOW_DELTA_THRESHOLD = -4;
const TOP_ALWAYS_VISIBLE_OFFSET = 40;
const ANIMATION_DURATION_MS = 220;

interface BottomChromeContextValue {
  chromeProgress: SharedValue<number>;
  handleScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  isChromeVisible: boolean;
  setTabBarRowHeight: (height: number) => void;
  showChrome: () => void;
  tabBarRowHeight: number;
}

const BottomChromeContext = createContext<BottomChromeContextValue | undefined>(
  undefined
);

export function BottomChromeProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const chromeProgress = useSharedValue(1);
  const [isChromeVisible, setIsChromeVisible] = useState(true);
  const [tabBarRowHeight, setTabBarRowHeight] = useState(58);
  const isVisibleRef = useRef(true);
  const lastScrollYRef = useRef(0);

  const setVisible = useCallback(
    (nextVisible: boolean) => {
      if (isVisibleRef.current === nextVisible) {
        return;
      }
      isVisibleRef.current = nextVisible;
      setIsChromeVisible(nextVisible);
      chromeProgress.value = withTiming(nextVisible ? 1 : 0, {
        duration: ANIMATION_DURATION_MS,
        easing: Easing.out(Easing.cubic),
      });
    },
    [chromeProgress]
  );

  const showChrome = useCallback(() => {
    setVisible(true);
  }, [setVisible]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const { contentOffset, contentSize, layoutMeasurement } =
        event.nativeEvent;
      const currentY = Math.max(0, contentOffset.y);
      const maxScrollY = Math.max(
        0,
        contentSize.height - layoutMeasurement.height
      );

      // Ignore iOS bottom rubber-band bounce so bouncing doesn't flicker chrome.
      if (maxScrollY > 0 && currentY >= maxScrollY - 4) {
        lastScrollYRef.current = currentY;
        return;
      }

      if (currentY <= 8) {
        lastScrollYRef.current = currentY;
        setVisible(true);
        return;
      }

      const delta = currentY - lastScrollYRef.current;
      lastScrollYRef.current = currentY;

      if (
        delta > HIDE_DELTA_THRESHOLD &&
        currentY > TOP_ALWAYS_VISIBLE_OFFSET
      ) {
        setVisible(false);
      } else if (delta < SHOW_DELTA_THRESHOLD) {
        setVisible(true);
      }
    },
    [setVisible]
  );

  const value = useMemo<BottomChromeContextValue>(
    () => ({
      chromeProgress,
      isChromeVisible,
      tabBarRowHeight,
      setTabBarRowHeight,
      showChrome,
      handleScroll,
    }),
    [chromeProgress, isChromeVisible, tabBarRowHeight, showChrome, handleScroll]
  );

  return (
    <BottomChromeContext.Provider value={value}>
      {children}
    </BottomChromeContext.Provider>
  );
}

export function useBottomChrome(): BottomChromeContextValue {
  const context = useContext(BottomChromeContext);
  if (!context) {
    throw new Error("useBottomChrome must be used within BottomChromeProvider");
  }
  return context;
}
