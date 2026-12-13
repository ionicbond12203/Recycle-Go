import React, { RefObject, useEffect, useMemo, useState } from "react";
import { useWindowDimensions, Modal, Platform, StatusBar, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface CoachMarkTarget {
  measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void;
}

export interface CoachMarkStep {
  key: string;
  title: string;
  description: string;
  targetRef: RefObject<CoachMarkTarget | null>;
  targetAdjustment?: {
    x?: number;
    y?: number;
    width?: number;
    height?: number;
  };
}

interface CoachMarkOverlayProps {
  visible: boolean;
  steps: CoachMarkStep[];
  currentIndex: number;
  accentColor: string;
  cardColor: string;
  textColor: string;
  textSecondaryColor: string;
  onBack: () => void;
  onNext: () => void;
  onSkip: () => void;
  onDone: () => void;
  labels: {
    back: string;
    next: string;
    skip: string;
    done: string;
  };
}

interface TargetRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const HIGHLIGHT_PADDING = 8;

export default function CoachMarkOverlay({
  visible,
  steps,
  currentIndex,
  accentColor,
  cardColor,
  textColor,
  textSecondaryColor,
  onBack,
  onNext,
  onSkip,
  onDone,
  labels,
}: CoachMarkOverlayProps) {
  const insets = useSafeAreaInsets();
  const [targetRect, setTargetRect] = useState<TargetRect | null>(null);
  const windowSize = useWindowDimensions();
  const [tooltipHeight, setTooltipHeight] = useState(238);
  const activeStep = steps[currentIndex];
  const isFirst = currentIndex === 0;
  const isLast = currentIndex === steps.length - 1;

  const targetKey = visible ? JSON.stringify([activeStep?.key, currentIndex, windowSize.width, windowSize.height]) : null;
  const [measuredKey, setMeasuredKey] = useState(targetKey);
  if (measuredKey !== targetKey) {
    setMeasuredKey(targetKey);
    setTargetRect(null);
  }

  useEffect(() => {
    if (!visible || !activeStep?.targetRef.current) {
      return;
    }

    // On Android, measureInWindow returns y relative to the app window (below
    // the status bar), but a statusBarTranslucent Modal's coordinate space
    // starts at the very top of the screen.  We compensate by adding the
    // status-bar height so the highlight lands exactly on the target element.
    const statusBarOffset =
      Platform.OS === "android" ? (StatusBar.currentHeight ?? 0) : 0;

    let active = true;
    const measureTarget = () => {
      activeStep.targetRef.current?.measureInWindow((x, y, width, height) => {
        if (active && width > 0 && height > 0) {
          const correctedY = y + statusBarOffset;
          setTargetRect((prev) => {
            if (
              !prev ||
              prev.x !== x ||
              prev.y !== correctedY ||
              prev.width !== width ||
              prev.height !== height
            ) {
              return { x, y: correctedY, width, height };
            }
            return prev;
          });
        }
      });
    };

    const timer = setTimeout(measureTarget, 160);
    const interval = setInterval(measureTarget, 400);

    return () => {
      active = false;
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [activeStep, currentIndex, visible, windowSize.width, windowSize.height]);

  const highlight = useMemo(() => {
    if (!targetRect) return null;

    const adjustment = activeStep?.targetAdjustment;
    const adjustedRect = {
      x: targetRect.x + (adjustment?.x ?? 0),
      y: targetRect.y + (adjustment?.y ?? 0),
      width: Math.max(24, targetRect.width + (adjustment?.width ?? 0)),
      height: Math.max(24, targetRect.height + (adjustment?.height ?? 0)),
    };

    const x = Math.max(0, adjustedRect.x - HIGHLIGHT_PADDING);
    const y = Math.max(0, adjustedRect.y - HIGHLIGHT_PADDING);
    const width = Math.min(windowSize.width - x, adjustedRect.width + HIGHLIGHT_PADDING * 2);
    const height = Math.min(windowSize.height - y, adjustedRect.height + HIGHLIGHT_PADDING * 2);

    return { x, y, width, height };
  }, [activeStep?.targetAdjustment, targetRect, windowSize.height, windowSize.width]);

  if (!activeStep) return null;

  const tooltipTop = highlight
    ? (() => {
      const gap = 18;
      const below = highlight.y + highlight.height + gap;
      const above = highlight.y - tooltipHeight - gap;
      const bottomLimit = windowSize.height - tooltipHeight - insets.bottom - 16;

      if (below <= bottomLimit) {
        return below;
      }

      return Math.max(insets.top + 24, above);
    })()
    : windowSize.height / 2 - tooltipHeight / 2;
  const maxTooltipY = windowSize.height - tooltipHeight - insets.bottom - 16;
  const tooltipY = Math.max(insets.top + 24, Math.min(maxTooltipY, tooltipTop));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onSkip} statusBarTranslucent>
      <View style={styles.root} pointerEvents="box-none">
        {highlight ? (
          <>
            <View style={[styles.scrim, { top: 0, left: 0, right: 0, height: highlight.y }]} />
            <View style={[styles.scrim, { top: highlight.y + highlight.height, left: 0, right: 0, bottom: 0 }]} />
            <View style={[styles.scrim, { top: highlight.y, left: 0, width: highlight.x, height: highlight.height }]} />
            <View
              style={[
                styles.scrim,
                {
                  top: highlight.y,
                  left: highlight.x + highlight.width,
                  right: 0,
                  height: highlight.height,
                },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.highlight,
                {
                  top: highlight.y,
                  left: highlight.x,
                  width: highlight.width,
                  height: highlight.height,
                  borderColor: accentColor,
                },
              ]}
            />
          </>
        ) : (
          <View style={[styles.scrim, StyleSheet.absoluteFill]} />
        )}

        <View
          style={[
            styles.card,
            {
              top: tooltipY,
              left: 20,
              right: 20,
              backgroundColor: cardColor,
            },
          ]}
          onLayout={(event) => setTooltipHeight(event.nativeEvent.layout.height)}
        >
          <View style={styles.stepRow}>
            <Text style={[styles.stepText, { color: accentColor }]}>
              {currentIndex + 1} / {steps.length}
            </Text>
            <TouchableOpacity onPress={onSkip} style={styles.skipButton}>
              <Text style={[styles.skipText, { color: textSecondaryColor }]}>{labels.skip}</Text>
            </TouchableOpacity>
          </View>

          <Text style={[styles.title, { color: textColor }]}>{activeStep.title}</Text>
          <Text style={[styles.description, { color: textSecondaryColor }]}>{activeStep.description}</Text>

          <View style={styles.footer}>
            <TouchableOpacity
              onPress={onBack}
              disabled={isFirst}
              style={[styles.secondaryButton, isFirst && styles.disabledButton]}
            >
              <Text style={[styles.secondaryButtonText, { color: textSecondaryColor }]}>{labels.back}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={isLast ? onDone : onNext}
              style={[styles.primaryButton, { backgroundColor: accentColor }]}
            >
              <Text style={styles.primaryButtonText}>{isLast ? labels.done : labels.next}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  scrim: {
    position: "absolute",
    backgroundColor: "rgba(0,0,0,0.68)",
  },
  highlight: {
    position: "absolute",
    borderWidth: 2,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  card: {
    position: "absolute",
    borderRadius: 18,
    padding: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 12,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  stepText: {
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  skipButton: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  skipText: {
    fontSize: 14,
    fontWeight: "700",
  },
  title: {
    fontSize: 20,
    fontWeight: "900",
    marginBottom: 8,
  },
  description: {
    fontSize: 15,
    lineHeight: 22,
  },
  footer: {
    marginTop: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  primaryButton: {
    minWidth: 104,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    alignItems: "center",
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "900",
  },
  secondaryButton: {
    minWidth: 84,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    alignItems: "center",
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: "800",
  },
  disabledButton: {
    opacity: 0.35,
  },
});
