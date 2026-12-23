import {
  Easing,
  makeMutable,
  ReduceMotion,
  type SharedValue,
  useAnimatedScrollHandler,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";

const HIDE_DELTA_THRESHOLD = 6;
const SHOW_DELTA_THRESHOLD = -4;
const TOP_ALWAYS_VISIBLE_OFFSET = 40;
const ANIMATION_DURATION_MS = 150;
const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);

const chromeProgress: SharedValue<number> = makeMutable(1);
const isVisibleSV: SharedValue<boolean> = makeMutable(true);
const lastScrollYSV: SharedValue<number> = makeMutable(0);

interface BottomChromeStoreState {
  chromeProgress: SharedValue<number>;
  isChromeVisible: boolean;
  setChromeVisibleFromWorklet: (visible: boolean) => void;
  setTabBarRowHeight: (height: number) => void;
  showChrome: () => void;
  tabBarRowHeight: number;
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

  setChromeVisibleFromWorklet: (visible) => {
    set((state) =>
      state.isChromeVisible === visible ? state : { isChromeVisible: visible }
    );
  },

  showChrome: () => {
    if (isVisibleSV.get()) {
      return;
    }
    isVisibleSV.set(true);
    set({ isChromeVisible: true });
    chromeProgress.set(
      withTiming(1, {
        duration: ANIMATION_DURATION_MS,
        easing: EASE_OUT,
        reduceMotion: ReduceMotion.System,
      })
    );
  },
}));

export function useBottomChromeScrollHandler() {
  const setChromeVisibleFromWorklet = useBottomChromeStore(
    (state) => state.setChromeVisibleFromWorklet
  );

  return useAnimatedScrollHandler(
    {
      onScroll: (event) => {
        const { contentOffset, contentSize, layoutMeasurement } = event;
        const currentY = Math.max(0, contentOffset.y);
        const maxScrollY = Math.max(
          0,
          contentSize.height - layoutMeasurement.height
        );

        const commitVisibility = (nextVisible: boolean) => {
          if (isVisibleSV.get() === nextVisible) {
            return;
          }
          isVisibleSV.set(nextVisible);
          chromeProgress.set(
            withTiming(nextVisible ? 1 : 0, {
              duration: ANIMATION_DURATION_MS,
              easing: EASE_OUT,
              reduceMotion: ReduceMotion.System,
            })
          );
          scheduleOnRN(setChromeVisibleFromWorklet, nextVisible);
        };

        // Ignore iOS bottom rubber-band bounce so bouncing doesn't flicker chrome.
        if (maxScrollY > 0 && currentY >= maxScrollY - 4) {
          lastScrollYSV.set(currentY);
          return;
        }

        if (currentY <= 8) {
          lastScrollYSV.set(currentY);
          commitVisibility(true);
          return;
        }

        const delta = currentY - lastScrollYSV.get();
        lastScrollYSV.set(currentY);

        if (
          delta > HIDE_DELTA_THRESHOLD &&
          currentY > TOP_ALWAYS_VISIBLE_OFFSET
        ) {
          commitVisibility(false);
        } else if (delta < SHOW_DELTA_THRESHOLD) {
          commitVisibility(true);
        }
      },
    },
    [setChromeVisibleFromWorklet]
  );
}

export function useBottomChrome() {
  return useBottomChromeStore(
    useShallow((state) => ({
      chromeProgress: state.chromeProgress,
      isChromeVisible: state.isChromeVisible,
      setTabBarRowHeight: state.setTabBarRowHeight,
      showChrome: state.showChrome,
      tabBarRowHeight: state.tabBarRowHeight,
    }))
  );
}
