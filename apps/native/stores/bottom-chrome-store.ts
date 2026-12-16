import type { NativeScrollEvent, NativeSyntheticEvent } from "react-native";
import {
  Easing,
  makeMutable,
  type SharedValue,
  withTiming,
} from "react-native-reanimated";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";

const HIDE_DELTA_THRESHOLD = 6;
const SHOW_DELTA_THRESHOLD = -4;
const TOP_ALWAYS_VISIBLE_OFFSET = 40;
const ANIMATION_DURATION_MS = 150;

const chromeProgress: SharedValue<number> = makeMutable(1);
let isVisibleRef = true;
let lastScrollYRef = 0;

interface BottomChromeStoreState {
  chromeProgress: SharedValue<number>;
  handleScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  isChromeVisible: boolean;
  setTabBarRowHeight: (height: number) => void;
  showChrome: () => void;
  tabBarRowHeight: number;
}

function updateVisibility(
  nextVisible: boolean,
  set: (partial: Partial<BottomChromeStoreState>) => void
) {
  if (isVisibleRef === nextVisible) {
    return;
  }
  isVisibleRef = nextVisible;
  set({ isChromeVisible: nextVisible });
  chromeProgress.value = withTiming(nextVisible ? 1 : 0, {
    duration: ANIMATION_DURATION_MS,
    easing: Easing.out(Easing.cubic),
  });
}

export const useBottomChromeStore = create<BottomChromeStoreState>()((set) => ({
  chromeProgress,
  isChromeVisible: true,
  tabBarRowHeight: 58,

  setTabBarRowHeight: (height) => {
    set((state) =>
      state.tabBarRowHeight === height ? state : { tabBarRowHeight: height }
    );
  },

  showChrome: () => {
    updateVisibility(true, set);
  },

  handleScroll: (event) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const currentY = Math.max(0, contentOffset.y);
    const maxScrollY = Math.max(
      0,
      contentSize.height - layoutMeasurement.height
    );

    // Ignore iOS bottom rubber-band bounce so bouncing doesn't flicker chrome.
    if (maxScrollY > 0 && currentY >= maxScrollY - 4) {
      lastScrollYRef = currentY;
      return;
    }

    if (currentY <= 8) {
      lastScrollYRef = currentY;
      updateVisibility(true, set);
      return;
    }

    const delta = currentY - lastScrollYRef;
    lastScrollYRef = currentY;

    if (delta > HIDE_DELTA_THRESHOLD && currentY > TOP_ALWAYS_VISIBLE_OFFSET) {
      updateVisibility(false, set);
    } else if (delta < SHOW_DELTA_THRESHOLD) {
      updateVisibility(true, set);
    }
  },
}));

export function useBottomChrome() {
  return useBottomChromeStore(
    useShallow((state) => ({
      chromeProgress: state.chromeProgress,
      handleScroll: state.handleScroll,
      isChromeVisible: state.isChromeVisible,
      setTabBarRowHeight: state.setTabBarRowHeight,
      showChrome: state.showChrome,
      tabBarRowHeight: state.tabBarRowHeight,
    }))
  );
}
