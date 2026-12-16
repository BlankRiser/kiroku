import { useWindowDimensions } from "react-native";

export const TABLET_BREAKPOINT = 768;
export const LARGE_TABLET_BREAKPOINT = 1024;

export interface ResponsiveLayout {
  contentMaxWidth: number | undefined;
  horizontalPadding: number;
  isLandscape: boolean;
  isLargeTablet: boolean;
  isTablet: boolean;
  modalMaxWidth: number | undefined;
  width: number;
}

/**
 * Provides reactive screen-size breakpoints for tablets, foldables, and
 * split-screen multitasking using `useWindowDimensions`.
 */
export function useResponsive(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT;
  const isLargeTablet = width >= LARGE_TABLET_BREAKPOINT;
  const isLandscape = width > height;

  return {
    width,
    isTablet,
    isLargeTablet,
    isLandscape,
    contentMaxWidth: isTablet ? 760 : undefined,
    modalMaxWidth: isTablet ? 560 : undefined,
    horizontalPadding: isTablet ? 28 : 20,
  };
}
