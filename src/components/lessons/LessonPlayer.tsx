"use client";

import * as React from "react";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Card, CardContent, CardHeader, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  Award,
  Sparkles,
  Zap,
  Target,
  Hand,
  ChevronLeft,
  XCircle,
  RotateCcw,
  Volume2,
  VolumeX,
  Share2,
  Medal,
  Pause,
  Play,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { cn, toBengaliNumber } from "@/lib/utils";
import type { CurriculumLesson } from "@/lib/curriculum/types";
import { recordLessonCompletion, getStoredCurriculumState } from "@/lib/curriculum/engine";
import { getNextCurriculumLesson } from "@/lib/curriculum/curriculum-data";
import {
  SimplifiedKeyboard,
  type KeyLayoutData,
} from "@/components/common/VirtualKeyboard";
import {
  findKeyInfoForChar,
  getKeyboardLayoutConfig,
  getActiveKeyboardLayout,
} from "@/lib/keyboard-layouts";
import { useAuth } from "@/hooks/use-auth";
import { apiFetch } from "@/lib/api-client";
import { useToast } from "@/hooks/use-toast";
import { useTypingSound } from "@/hooks/use-typing-sound";
import {
  normalizeBengaliString,
  composeBengaliKeystroke,
  isValidBengaliTypingPrefix,
  getNextExpectedKeyChar,
  bengaliSegmenter,
  buildGraphemeRenderModel,
  getUpcomingIndependentVowel,
  ensureSpacedDrillItems,
} from "@/lib/bengali-grapheme";
import { getRenderPlan, getTypingPlan, deriveVisualProgress } from "@/lib/grapheme-visual/plan";
import { GraphemeDisplay, ConjunctSimulationBox } from "@/components/lessons/GraphemeDisplay";
import {
  computeGpm,
  computeSpm,
  computeAccuracy,
  deriveWpmFromGpm,
} from "@/lib/typing/metric-formulas";

interface LessonPlayerProps {
  lesson: CurriculumLesson;
  onComplete?: () => void;
}

// Home row hand & finger guide definition for Level 0 / Orientation
const HOME_ROW_FINGER_MAP = [
  { hand: "বাম হাত", finger: "কনিষ্ঠা (Pinky)", key: "A", bn: "া", bnShift: "অ" },
  { hand: "বাম হাত", finger: "অনামিকা (Ring)", key: "S", bn: "স", bnShift: "শ" },
  { hand: "বাম হাত", finger: "মধ্যমা (Middle)", key: "D", bn: "ড", bnShift: "ঢ" },
  { hand: "বাম হাত", finger: "তর্জনী (Index)", key: "F", bn: "ফ", bnShift: "ৎ" },
  { hand: "উভয় হাত", finger: "বৃদ্ধাঙ্গুল (Thumbs)", key: "Space", bn: "স্পেস", bnShift: "" },
  { hand: "ডান হাত", finger: "তর্জনী (Index)", key: "J", bn: "জ", bnShift: "ঝ" },
  { hand: "ডান হাত", finger: "মধ্যমা (Middle)", key: "K", bn: "ক", bnShift: "খ" },
  { hand: "ডান হাত", finger: "অনামিকা (Ring)", key: "L", bn: "ল", bnShift: "ষ" },
  { hand: "ডান হাত", finger: "কনিষ্ঠা (Pinky)", key: ";", bn: ";", bnShift: ":" },
];

export default function LessonPlayer({ lesson, onComplete }: LessonPlayerProps) {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();
  const { playClick, playError, playSuccess, soundEnabled, toggleSound } =
    useTypingSound();

  // The learner's chosen layout (onboarding picker / layouts page). Guidance,
  // typing plan and the on-screen keyboard must follow THIS, not a hardcoded
  // BanglaWord — otherwise Avro/Bijoy beginners are taught wrong key positions.
  const [activeLayout, setActiveLayout] = useState<string>("banglaword");
  useEffect(() => {
    try {
      setActiveLayout(getActiveKeyboardLayout());
    } catch {
      // storage unavailable — banglaword default stands
    }
  }, []);

  const [currentSectionIndex, setCurrentSectionIndex] = useState(0);
  const [sectionPassed, setSectionPassed] = useState(false);
  const [sectionFailed, setSectionFailed] = useState(false);
  const [lessonFinished, setLessonFinished] = useState(false);
  // Sections that the learner has actually completed. Tracked by section id
  // (not by index) so going back to an earlier section never erases progress,
  // and so a lesson can only be completed once every section was passed.
  const [passedSectionIds, setPassedSectionIds] = useState<Set<string>>(() => new Set());

  // Explicit pause (button/Escape), distinct from inactivity auto-pause.
  const [manualPaused, setManualPaused] = useState(false);
  // Remedial retry set after a failed section: only the items the learner
  // got wrong, instead of restarting the whole section from item 1.
  const [remedialItems, setRemedialItems] = useState<string[] | null>(null);
  const errorItemIndicesRef = useRef<Set<number>>(new Set());
  const restoredProgressRef = useRef(false);
  const passedSectionsStorageKey = `bt-passed-sections-${lesson.id}`;

  // Next curriculum lesson resolution
  const nextLesson = useMemo(() => getNextCurriculumLesson(lesson.id), [lesson.id]);

  // Pre-fetch next lesson immediately for zero-lag instant navigation
  useEffect(() => {
    if (nextLesson) {
      router.prefetch(`/dashboard/practice/${nextLesson.id}`);
    } else {
      router.prefetch("/dashboard/lessons");
    }
  }, [nextLesson, router]);

  const goToNextLesson = useCallback(() => {
    if (nextLesson) {
      router.push(`/dashboard/practice/${nextLesson.id}`);
    } else {
      router.push("/dashboard/lessons");
    }
  }, [nextLesson, router]);

  // Global Enter key handler when lesson is finished (with 400ms cooldown to prevent accidental key-repeat auto-skip)
  useEffect(() => {
    if (!lessonFinished) return;

    let canPressEnter = false;
    const timer = setTimeout(() => {
      canPressEnter = true;
    }, 400);

    const handleFinishedKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && canPressEnter) {
        e.preventDefault();
        goToNextLesson();
      }
    };

    window.addEventListener("keydown", handleFinishedKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleFinishedKeyDown);
    };
  }, [lessonFinished, goToNextLesson]);

  // Typing practice state for active interactive sections
  const [drillIndex, setDrillIndex] = useState(0);
  const [currentInput, setCurrentInput] = useState("");
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [errorsCount, setErrorsCount] = useState(0);
  const [lastWrongChar, setLastWrongChar] = useState<string | null>(null);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [endTime, setEndTime] = useState<number | null>(null);
  const [now, setNow] = useState<number>(() => Date.now());
  const [activeElapsedMs, setActiveElapsedMs] = useState<number>(0);
  const [isTypingPaused, setIsTypingPaused] = useState<boolean>(false);
  const [sectionResultStats, setSectionResultStats] = useState<{
    gpm: number;
    wpm: number;
    spm: number;
    accuracy: number;
  } | null>(null);

  const hiddenInputRef = useRef<HTMLInputElement>(null);
  const lastKeyHandledTimeRef = useRef<number>(0);
  const activeTimeMsRef = useRef<number>(0);
  const lastActiveTimestampRef = useRef<number>(0);
  const isPausedRef = useRef<boolean>(false);
  const inactivityTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const currentSection = lesson.sections[currentSectionIndex];
  // Best result per passed typing section, keyed by section id. Used to record
  // a lesson-level aggregate instead of blindly storing the last section score.
  const sectionResultsRef = useRef<Map<string, { accuracy: number; gpm: number; wpm: number }>>(
    new Map()
  );
  // Accepted physical keystrokes for the CURRENT drill item. Feeds the
  // layout-aware typing plan (spec §12): text alone cannot tell one shortcut
  // key from several composition keys, so the count is tracked, not inferred.
  const itemKeysRef = useRef<number>(0);
  const [itemKeys, setItemKeys] = useState<number>(0);

  // Live timer ticker to update speed continuously during active typing
  useEffect(() => {
    if (!startTime || endTime || sectionPassed || sectionFailed) return;
    const interval = setInterval(() => {
      if (!isPausedRef.current && lastActiveTimestampRef.current > 0) {
        const nowTime = Date.now();
        const delta = nowTime - lastActiveTimestampRef.current;
        lastActiveTimestampRef.current = nowTime;
        activeTimeMsRef.current += delta;
        setActiveElapsedMs(activeTimeMsRef.current);
        setNow(nowTime);
      }
    }, 250);
    return () => clearInterval(interval);
  }, [startTime, endTime, sectionPassed, sectionFailed]);

  // List of items to type in this section (with regular spacebar practice interspersed)
  const baseSectionItems = useMemo(() => {
    if (!currentSection) return [];
    if (currentSection.items && currentSection.items.length > 0) {
      return ensureSpacedDrillItems(currentSection.items);
    }
    return [];
  }, [currentSection]);

  // In remedial retry mode the learner only re-types items they got wrong.
  const sectionItems = remedialItems ?? baseSectionItems;

  const currentTarget = sectionItems[drillIndex] || "";

  // Check if current drill/section contains full sentences (or phrases with spaces/dari)
  const isSentenceDrill = useMemo(() => {
    return (
      currentSection?.id?.includes("sentence") ||
      currentSection?.title?.includes("বাক্য") ||
      currentTarget.trim().includes(" ") ||
      currentTarget.includes("।") ||
      sectionItems.some((it) => it.trim().includes(" ") || it.includes("।"))
    );
  }, [currentSection, currentTarget, sectionItems]);

  const sentenceFontSize = useMemo(() => {
    if (currentTarget.length > 25) return "text-2xl sm:text-3xl md:text-4xl lg:text-5xl";
    if (currentTarget.length > 14) return "text-3xl sm:text-4xl md:text-5xl lg:text-6xl";
    return "text-4xl sm:text-5xl md:text-6xl lg:text-7xl";
  }, [currentTarget]);

  // Compute next character needed from current target
  const nextCharToType = useMemo(() => {
    return getNextExpectedKeyChar(currentInput, currentTarget, true);
  }, [currentTarget, currentInput]);

  const upcomingVowel = useMemo(() => {
    return getUpcomingIndependentVowel(currentInput, currentTarget);
  }, [currentTarget, currentInput]);

  // Resolve keyboard key position and finger guidance for the chosen layout
  const resolvedKeyInfo = useMemo(() => {
    return findKeyInfoForChar(nextCharToType, activeLayout, upcomingVowel?.processLabel);
  }, [nextCharToType, upcomingVowel, activeLayout]);

  // Layout-aware typing plan + visual progress (PixelPerfect spec §12/§19),
  // resolved for the learner's chosen layout; the glyph itself never depends on it.
  const typingPlan = useMemo(() => {
    return getTypingPlan(currentTarget, activeLayout);
  }, [currentTarget, activeLayout]);

  const visualProgress = useMemo(() => {
    return deriveVisualProgress({
      target: currentTarget,
      typedInput: currentInput,
      typingPlan,
      keysPressed: itemKeys,
    });
  }, [currentTarget, currentInput, typingPlan, itemKeys]);

  // Item-level progress is only meaningful per-grapheme when the target item
  // itself is a single cluster (the usual অক্ষর drill); multi-cluster items
  // keep per-cluster stage labels from their own render models.
  const singleClusterProgress = useMemo(() => {
    if (bengaliSegmenter.segmentString(normalizeBengaliString(currentTarget)).length <= 1) {
      return visualProgress;
    }
    return null;
  }, [currentTarget, visualProgress]);

  // Focus input helper
  const focusHiddenInput = useCallback(() => {
    if (hiddenInputRef.current) {
      hiddenInputRef.current.focus();
    }
  }, []);

  // Reset section state when moving to a section
  const initSection = useCallback((index: number) => {
    setCurrentSectionIndex(index);
    setDrillIndex(0);
    setCurrentInput("");
    setTotalAttempts(0);
    setErrorsCount(0);
    setLastWrongChar(null);
    setStartTime(null);
    setEndTime(null);
    setNow(Date.now());
    activeTimeMsRef.current = 0;
    lastActiveTimestampRef.current = 0;
    isPausedRef.current = false;
    setActiveElapsedMs(0);
    setIsTypingPaused(false);
    itemKeysRef.current = 0;
    setItemKeys(0);
    if (inactivityTimeoutRef.current) clearTimeout(inactivityTimeoutRef.current);
    setSectionResultStats(null);
    setSectionPassed(false);
    setSectionFailed(false);
    setManualPaused(false);
    setRemedialItems(null);
    errorItemIndicesRef.current.clear();
    if (hiddenInputRef.current) {
      hiddenInputRef.current.value = "";
    }
    setTimeout(() => {
      if (hiddenInputRef.current) {
        hiddenInputRef.current.value = "";
        hiddenInputRef.current.focus();
      }
    }, 30);
  }, []);

  // Explicit pause/resume. Pausing flushes active time so the break never
  // counts toward speed; resuming resets the inactivity clock.
  const togglePause = useCallback(() => {
    if (manualPaused) {
      setManualPaused(false);
      isPausedRef.current = false;
      setIsTypingPaused(false);
      lastActiveTimestampRef.current = Date.now();
    } else {
      if (lastActiveTimestampRef.current > 0) {
        activeTimeMsRef.current += Date.now() - lastActiveTimestampRef.current;
        setActiveElapsedMs(activeTimeMsRef.current);
      }
      lastActiveTimestampRef.current = 0;
      isPausedRef.current = true;
      setIsTypingPaused(true);
      setManualPaused(true);
      if (inactivityTimeoutRef.current) clearTimeout(inactivityTimeoutRef.current);
    }
    focusHiddenInput();
  }, [manualPaused, focusHiddenInput]);

  // Soft-fail retry: re-type only the items with errors (fallback: last 5).
  // Passing the remedial set passes the section — the learner demonstrated
  // the weak items correctly instead of redoing the whole section.
  const startRemedialRetry = useCallback(() => {
    const baseItems =
      currentSection?.items && currentSection.items.length > 0
        ? ensureSpacedDrillItems(currentSection.items)
        : [];
    const errorIndices = [...errorItemIndicesRef.current].sort((a, b) => a - b);
    const uniqueItems = [
      ...new Set(
        errorIndices
          .map((i) => baseItems[i])
          .filter((v): v is string => typeof v === "string" && v.length > 0),
      ),
    ];
    const items = uniqueItems.length > 0 ? uniqueItems : baseItems.slice(-5);
    if (items.length === 0) {
      initSection(currentSectionIndex);
      return;
    }
    errorItemIndicesRef.current.clear();
    setRemedialItems(items);
    setDrillIndex(0);
    setCurrentInput("");
    setTotalAttempts(0);
    setErrorsCount(0);
    setLastWrongChar(null);
    setStartTime(null);
    setEndTime(null);
    setNow(Date.now());
    activeTimeMsRef.current = 0;
    lastActiveTimestampRef.current = 0;
    isPausedRef.current = false;
    setActiveElapsedMs(0);
    setIsTypingPaused(false);
    setManualPaused(false);
    itemKeysRef.current = 0;
    setItemKeys(0);
    if (inactivityTimeoutRef.current) clearTimeout(inactivityTimeoutRef.current);
    setSectionResultStats(null);
    setSectionPassed(false);
    setSectionFailed(false);
    if (hiddenInputRef.current) hiddenInputRef.current.value = "";
    toast({
      title: "ভুলগুলো আবার অনুশীলন করুন",
      description: `মাত্র ${toBengaliNumber(items.length)}টি আইটেম — এগুলো পার করলেই ধাপটি পাস হবে।`,
    });
    setTimeout(() => focusHiddenInput(), 30);
  }, [currentSection, currentSectionIndex, initSection, focusHiddenInput, toast]);

  // A section can only be opened when every preceding section has been passed.
  const canOpenSection = useCallback(
    (index: number): boolean => {
      if (index <= 0) return true;
      const sections = lesson.sections;
      for (let i = 0; i < index && i < sections.length; i++) {
        if (!passedSectionIds.has(sections[i].id)) return false;
      }
      return true;
    },
    [lesson.sections, passedSectionIds]
  );

  const isSectionPassed = useCallback(
    (sectionId: string): boolean => passedSectionIds.has(sectionId),
    [passedSectionIds]
  );

  // Restart the whole lesson from the first section, clearing section progress.
  const restartLesson = useCallback(() => {
    setPassedSectionIds(new Set());
    sectionResultsRef.current.clear();
    setLessonFinished(false);
    initSection(0);
  }, [initSection]);

  // Restore passed sections from a previous visit (mid-lesson quit/refresh
  // must not lose completed sections). Runs once on mount.
  useEffect(() => {
    if (restoredProgressRef.current) return;
    restoredProgressRef.current = true;
    try {
      const raw = localStorage.getItem(passedSectionsStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { passedIds?: unknown };
      const valid = (Array.isArray(parsed.passedIds) ? parsed.passedIds : []).filter(
        (id): id is string =>
          typeof id === "string" && lesson.sections.some((s) => s.id === id),
      );
      if (valid.length > 0) {
        setPassedSectionIds(new Set(valid));
        const firstUnpassed = lesson.sections.findIndex((s) => !valid.includes(s.id));
        if (firstUnpassed > 0) initSection(firstUnpassed);
      }
    } catch {
      // storage unavailable or corrupt — start fresh
    }
  }, [lesson.id, lesson.sections, initSection, passedSectionsStorageKey]);

  // Persist passed sections as they change (after the one-time restore).
  useEffect(() => {
    if (!restoredProgressRef.current) return;
    try {
      localStorage.setItem(
        passedSectionsStorageKey,
        JSON.stringify({
          passedIds: [...passedSectionIds],
          savedAt: new Date().toISOString(),
        }),
      );
    } catch {
      // storage full/unavailable — progress still tracked in memory
    }
  }, [passedSectionIds, passedSectionsStorageKey]);

  // Calculate live stats
  const accuracy = useMemo(
    () => computeAccuracy(totalAttempts - errorsCount, totalAttempts),
    [totalAttempts, errorsCount]
  );

  const timeElapsedSec = useMemo(() => {
    if (!startTime) return 0;
    return Math.max(1, Math.round(activeElapsedMs / 1000));
  }, [startTime, activeElapsedMs]);

  // Total graphemes typed so far in this section (completed items + current input)
  // Clean grapheme counting without phantom spaces
  const totalCompletedGraphemes = useMemo(() => {
    let count = 0;
    for (let i = 0; i < drillIndex && i < sectionItems.length; i++) {
      count += bengaliSegmenter.segmentString(sectionItems[i]).length;
    }
    if (currentInput) {
      count += bengaliSegmenter.segmentString(currentInput).length;
    }
    return count;
  }, [drillIndex, sectionItems, currentInput]);

  // GPM = Graphemes Per Minute (Bengali-accurate metric)
  const gpm = useMemo(() => {
    if (totalCompletedGraphemes <= 0) return 0;
    // Damping for the initial 2 seconds to avoid extreme instant spikes
    if (timeElapsedSec < 2) {
      return Math.min(60, Math.round(totalCompletedGraphemes * 30));
    }
    return computeGpm(totalCompletedGraphemes, timeElapsedSec * 1000);
  }, [totalCompletedGraphemes, timeElapsedSec]);

  // WPM approximation for display (1 Bengali word ≈ 4 graphemes on average)
  const wpm = useMemo(() => deriveWpmFromGpm(gpm), [gpm]);

  // SPM = Strokes (correct keystrokes) Per Minute — stroke meter methodology
  // Counts only useful keystrokes (errors excluded) to match stroke meter's eventCount logic
  const spm = useMemo(() => {
    const correctStrokes = Math.max(0, totalAttempts - errorsCount);
    if (correctStrokes <= 0) return 0;
    if (timeElapsedSec < 2) {
      return Math.min(120, Math.round(correctStrokes * 30));
    }
    return computeSpm(correctStrokes, timeElapsedSec * 1000);
  }, [totalAttempts, errorsCount, timeElapsedSec]);

  // Authoritative display metrics: uses frozen snapshot once section passes/fails
  const displayGpm = sectionResultStats ? sectionResultStats.gpm : gpm;
  const displayWpm = sectionResultStats ? sectionResultStats.wpm : wpm;
  const displaySpm = sectionResultStats ? sectionResultStats.spm : spm;
  const displayAccuracy = sectionResultStats ? sectionResultStats.accuracy : accuracy;

  // Focus input automatically
  useEffect(() => {
    if (currentSection?.type !== "explanation" && currentSection?.type !== "demonstration") {
      focusHiddenInput();
    }
  }, [currentSectionIndex, currentSection?.type, sectionPassed, sectionFailed, focusHiddenInput]);

  // Advance to next section or finish lesson
  const advanceSection = useCallback(async () => {
    const sections = lesson.sections;
    const currentId = sections[currentSectionIndex]?.id;

    // Mark the section we are leaving as passed.
    const nextPassed = new Set(passedSectionIds);
    if (currentId) nextPassed.add(currentId);
    setPassedSectionIds(nextPassed);

    if (currentSectionIndex < sections.length - 1) {
      initSection(currentSectionIndex + 1);
      return;
    }

    // Integrity guard: a lesson may only be completed once every section has
    // been passed. Without this, skipping ahead with the section pills could
    // record an incomplete lesson as finished.
    if (currentId && nextPassed.size < sections.length) {
      const firstUnpassed = sections.findIndex((s) => !nextPassed.has(s.id));
      toast({
        variant: "destructive",
        title: "পাঠ এখনও সম্পন্ন হয়নি",
        description: "সব ধাপ সম্পন্ন করলেই পাঠটি সম্পূর্ণ হিসেবে গণ্য হবে।",
      });
      if (firstUnpassed >= 0) initSection(firstUnpassed);
      return;
    }

    // Lesson completely finished!
    setLessonFinished(true);
    playSuccess();

    // Record an aggregate across every passed typing section rather than the
    // single most recent section's score.
    const sectionResults = Array.from(sectionResultsRef.current.values());
    const aggregateAccuracy = sectionResults.length
      ? Math.round(sectionResults.reduce((sum, r) => sum + r.accuracy, 0) / sectionResults.length)
      : displayAccuracy;
    const aggregateGpm = sectionResults.length
      ? Math.round(sectionResults.reduce((sum, r) => sum + r.gpm, 0) / sectionResults.length)
      : displayGpm;
    const aggregateWpm = deriveWpmFromGpm(aggregateGpm) || displayWpm;

    const state = getStoredCurriculumState();
    recordLessonCompletion(state, lesson.id, aggregateAccuracy, aggregateWpm, aggregateGpm);

    // Save to Supabase if authenticated
    if (user) {
      try {
        await apiFetch("/api/user-progress", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId: user.id,
            lessonId: lesson.id,
            wpm: aggregateWpm,
            accuracy: aggregateAccuracy,
            errors: errorsCount,
            timeElapsed: timeElapsedSec,
            erredCharacters: [],
          }),
        });
      } catch (err) {
        console.error("Failed to sync progress:", err);
      }
    }

    onComplete?.();
  }, [
    currentSectionIndex,
    lesson.sections,
    passedSectionIds,
    lesson.id,
    initSection,
    displayAccuracy,
    displayWpm,
    displayGpm,
    errorsCount,
    timeElapsedSec,
    user,
    playSuccess,
    onComplete,
    toast,
  ]);

  // Global Enter key handler when a section passes or fails
  useEffect(() => {
    if (lessonFinished) return;
    if (!sectionPassed && !sectionFailed) return;

    const handleSectionEnter = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        if (sectionPassed) {
          advanceSection();
        } else if (sectionFailed) {
          startRemedialRetry();
        }
      }
    };

    window.addEventListener("keydown", handleSectionEnter);
    return () => window.removeEventListener("keydown", handleSectionEnter);
  }, [lessonFinished, sectionPassed, sectionFailed, advanceSection, initSection, currentSectionIndex, startRemedialRetry]);

  // Handle typing input
  const handleCharInput = useCallback(
    (char: string) => {
      if (lessonFinished) return;

      // First keypress while manually paused resumes (not counted as attempt)
      if (manualPaused) {
        setManualPaused(false);
        isPausedRef.current = false;
        setIsTypingPaused(false);
        lastActiveTimestampRef.current = Date.now();
      }

      // If already passed and user presses enter/space, advance
      if (sectionPassed) {
        advanceSection();
        return;
      }

      // After a fail, stray keypresses must NOT wipe the attempt — the
      // learner retries via the banner buttons (or Enter for remedial retry).
      if (sectionFailed) {
        return;
      }

      const currentNow = Date.now();
      if (!startTime) {
        setStartTime(currentNow);
        lastActiveTimestampRef.current = currentNow;
      } else if (isPausedRef.current) {
        isPausedRef.current = false;
        setIsTypingPaused(false);
        lastActiveTimestampRef.current = currentNow;
      }

      if (inactivityTimeoutRef.current) clearTimeout(inactivityTimeoutRef.current);
      inactivityTimeoutRef.current = setTimeout(() => {
        if (!isPausedRef.current) {
          const nowTime = Date.now();
          if (lastActiveTimestampRef.current > 0) {
            activeTimeMsRef.current += (nowTime - lastActiveTimestampRef.current);
          }
          lastActiveTimestampRef.current = 0;
          isPausedRef.current = true;
          setIsTypingPaused(true);
        }
      }, 1800);

      setTotalAttempts((prev) => prev + 1);

      const target = currentTarget;
      const newInput = composeBengaliKeystroke(currentInput, char);
      const isPrefixValid = isValidBengaliTypingPrefix(newInput, target);

      if (isPrefixValid) {
        // Correct input so far
        playClick();
        setLastWrongChar(null);
        setCurrentInput(newInput);
        itemKeysRef.current += 1;
        setItemKeys(itemKeysRef.current);

        const normNewInput = normalizeBengaliString(newInput);
        const normTarget = normalizeBengaliString(target);

        if (normNewInput === normTarget) {
          // Completed current item
          if (drillIndex < sectionItems.length - 1) {
            setDrillIndex((prev) => prev + 1);
            setCurrentInput("");
            itemKeysRef.current = 0;
            setItemKeys(0);
          } else {
            // Finished all items in current section
            if (inactivityTimeoutRef.current) clearTimeout(inactivityTimeoutRef.current);
            const finalEndTime = Date.now();
            setEndTime(finalEndTime);
            if (!isPausedRef.current && lastActiveTimestampRef.current > 0) {
              activeTimeMsRef.current += (finalEndTime - lastActiveTimestampRef.current);
            }
            lastActiveTimestampRef.current = 0;
            isPausedRef.current = true;
            const totalDurationSec = Math.max(1, Math.round(activeTimeMsRef.current / 1000));

            // Cleanly sum actual graphemes of all items in this section
            let finalGraphemes = 0;
            for (let i = 0; i < sectionItems.length; i++) {
              finalGraphemes += bengaliSegmenter.segmentString(sectionItems[i]).length;
            }
            const finalGpm = computeGpm(finalGraphemes, totalDurationSec * 1000);
            const finalWpm = deriveWpmFromGpm(finalGpm);

            const requiredAcc = currentSection?.requiredAccuracy || 90;
            const finalAttempts = totalAttempts + 1;
            const correctCount = Math.max(0, finalAttempts - errorsCount);
            const currentAcc = computeAccuracy(correctCount, finalAttempts);

            // SPM: correct strokes per minute (stroke meter methodology)
            const finalSpm = computeSpm(correctCount, totalDurationSec * 1000);

            setSectionResultStats({
              gpm: finalGpm,
              wpm: finalWpm,
              spm: finalSpm,
              accuracy: currentAcc,
            });

            if (currentAcc >= requiredAcc) {
              sectionResultsRef.current.set(currentSection.id, {
                accuracy: currentAcc,
                gpm: finalGpm,
                wpm: finalWpm,
              });
              setSectionPassed(true);
              setSectionFailed(false);
              playSuccess();
              toast({
                title: "চমৎকার!",
                description: `ধাপটি সফলভাবে সম্পন্ন হয়েছে (${toBengaliNumber(currentAcc)}% নির্ভুলতা • ${toBengaliNumber(finalGpm)} GPM)।`,
              });
            } else {
              setSectionFailed(true);
              setSectionPassed(false);
              playError();
              toast({
                variant: "destructive",
                title: "পুনরায় চেষ্টা করুন",
                description: `এই ধাপে উত্তীর্ণ হতে সর্বনিম্ন ${toBengaliNumber(requiredAcc)}% নির্ভুলতা প্রয়োজন (অর্জিত: ${toBengaliNumber(currentAcc)}%)। নিচের বাটনে শুধু ভুল আইটেমগুলো আবার করুন।`,
              });
            }
          }
        }
      } else {
        // Error — remember WHICH item, so a failed section can offer a
        // remedial retry over only the missed items instead of a full redo.
        playError();
        setLastWrongChar(char);
        errorItemIndicesRef.current.add(drillIndex);
        setErrorsCount((prev) => prev + 1);
      }
    },
    [
      lessonFinished,
      sectionPassed,
      sectionFailed,
      startTime,
      currentTarget,
      currentInput,
      drillIndex,
      sectionItems.length,
      currentSection,
      totalAttempts,
      errorsCount,
      currentSectionIndex,
      advanceSection,
      initSection,
      playClick,
      playError,
      playSuccess,
      toast,
      manualPaused,
    ]
  );

  // Touch tapping on the on-screen keyboard (no physical Bengali keyboard).
  // Tapping the highlighted key emits its Shift variant when Shift is needed;
  // any other key emits its base glyph and is judged like a wrong press.
  const handleKeyboardTap = useCallback(
    (keyData: KeyLayoutData) => {
      if (keyData.special === "shift") return;
      const isTargetKey = resolvedKeyInfo?.keyCode === keyData.keyCode;
      const char =
        keyData.key === " "
          ? " "
          : isTargetKey && resolvedKeyInfo?.needsShift
            ? (keyData.bnShift ?? keyData.bn)
            : keyData.bn;
      if (char) handleCharInput(char);
      focusHiddenInput();
    },
    [handleCharInput, resolvedKeyInfo, focusHiddenInput],
  );

  const onKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLInputElement>) => {
      // Shortcuts for advancing or resetting
      if (e.key === "Enter") {
        e.preventDefault();
        if (sectionPassed) {
          advanceSection();
          return;
        }
        if (sectionFailed) {
          startRemedialRetry();
          return;
        }
        return;
      }

      // Escape toggles pause — it must never silently wipe the attempt.
      // (Use the Reset button for a deliberate restart.)
      if (e.key === "Escape") {
        e.preventDefault();
        togglePause();
        return;
      }

      if (e.key === "Backspace") {
        e.preventDefault();
        setLastWrongChar(null);
        setCurrentInput((prev) => {
          if (!prev) return prev;
          // Step-by-step character / modifier deletion (e.g. বাংলা -> বাংল -> বাং -> বা -> ব)
          return Array.from(prev).slice(0, -1).join('');
        });
        itemKeysRef.current = Math.max(0, itemKeysRef.current - 1);
        setItemKeys(itemKeysRef.current);
        return;
      }

      if (e.key === " ") {
        e.preventDefault();
        handleCharInput(" ");
        return;
      }

      // Hasanta (্) / Reph handling:
      // When the current target character is explicitly Hasanta ('্') (e.g. for Reph or Conjuncts),
      // intercept 'H' key (KeyH / Dead key / '্').
      // When the target is a vowel (like 'আ' = 'h+a'), do NOT intercept 'Dead', allowing OS to compose 'আ'.
      const isExpectingHasanta = nextCharToType === "্";
      const isHasantaKey =
        e.key === "্" ||
        (e.code === "KeyH" && !e.shiftKey) ||
        (e.key === "Dead" && e.code === "KeyH");

      if (isExpectingHasanta && isHasantaKey) {
        e.preventDefault();
        lastKeyHandledTimeRef.current = performance.now();
        handleCharInput("্");
        return;
      }

      // Check if e.key is a Bengali character or punctuation
      const isBengaliChar =
        (e.key.length === 1 && e.key >= "\u0980" && e.key <= "\u09FF") ||
        e.key === "।" ||
        e.key === "\u200C" ||
        e.key === "\u200D";

      if (isBengaliChar) {
        e.preventDefault();
        lastKeyHandledTimeRef.current = performance.now();
        handleCharInput(e.key);
        return;
      }

      // Modifier / IME process keys to ignore (including unintercepted Dead keys)
      const skipKeys = [
        "Shift",
        "Control",
        "Alt",
        "Meta",
        "CapsLock",
        "Tab",
        "Dead",
        "Process",
        "Unidentified",
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Home",
        "End",
        "PageUp",
        "PageDown",
      ];
      if (skipKeys.includes(e.key)) {
        return;
      }

      // Fallback: If user types with English physical keyboard layout (QWERTY),
      // map the physical key through their chosen layout. Phonetic layouts
      // (Avro/Khipro) compose via IME from Latin sequences, so positional
      // mapping stays on BanglaWord there; direct layouts (Bijoy/Unijoy/
      // Probhat/BanglaWord) map 1:1 by physical position.
      const layout = getKeyboardLayoutConfig(
        activeLayout === "avro" || activeLayout === "khipro" ? "banglaword" : activeLayout,
      );
      const allKeys = [...layout.top, ...layout.home, ...layout.bottom];
      const keyEntry = allKeys.find((k) => k.keyCode === e.code);
      if (keyEntry) {
        e.preventDefault();
        const mappedChar = e.shiftKey ? (keyEntry.bnShift ?? keyEntry.bn) : keyEntry.bn;
        if (mappedChar && mappedChar !== "Shift") {
          lastKeyHandledTimeRef.current = performance.now();
          handleCharInput(mappedChar);
        }
      }
    },
    [handleCharInput, sectionPassed, sectionFailed, advanceSection, initSection, currentSectionIndex, nextCharToType, activeLayout, togglePause, startRemedialRetry]
  );

  // Handle IME and direct text input
  const onInput = useCallback(
    (e: React.FormEvent<HTMLInputElement>) => {
      const inputEl = e.currentTarget;
      const val = inputEl.value;
      const now = performance.now();
      // If a keydown event was handled in the last 150ms, discard duplicate input event generated by OS dead-key flush
      if (now - lastKeyHandledTimeRef.current < 150) {
        inputEl.value = "";
        return;
      }
      if (val) {
        for (const char of val) {
          if ((char >= "\u0980" && char <= "\u09FF") || char === " " || char === "।") {
            handleCharInput(char);
          }
        }
        inputEl.value = "";
      }
    },
    [handleCharInput]
  );

  // Progress percentage across sections: passed sections count fully, and
  // the current section contributes its item-level progress so the bar moves
  // during long drills instead of sitting still until the section passes.
  const currentSectionItemProgress =
    currentSection &&
    !passedSectionIds.has(currentSection.id) &&
    sectionItems.length > 0
      ? Math.min(0.99, drillIndex / sectionItems.length)
      : 0;
  const lessonProgressPercent = Math.round(
    ((passedSectionIds.size + currentSectionItemProgress) / lesson.sections.length) * 100
  );

  // Accuracy medal for the finished screen — honest tiers from real accuracy.
  const medal =
    displayAccuracy >= 98
      ? { label: "স্বর্ণপদক", hint: "অসাধারণ নির্ভুলতা!", className: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/40" }
      : displayAccuracy >= 95
        ? { label: "রূপার পদক", hint: "চমৎকার নির্ভুলতা!", className: "bg-slate-400/15 text-slate-600 dark:text-slate-300 border-slate-400/40" }
        : displayAccuracy >= 90
          ? { label: "ব্রোঞ্জ পদক", hint: "ভালো কাজ! আরেকটু হলেই রূপা।", className: "bg-orange-600/10 text-orange-700 dark:text-orange-400 border-orange-600/30" }
          : { label: "চেষ্টা করেছেন", hint: "আরেকবার করলে নির্ভুলতা আরও বাড়বে!", className: "bg-primary/10 text-primary border-primary/30" };

  if (lessonFinished) {
    return (
      <Card className="w-full max-w-3xl mx-auto p-6 sm:p-8 text-center space-y-5 shadow-lg border">
        <div className="mx-auto w-14 h-14 bg-green-500/10 rounded-full flex items-center justify-center text-green-600 dark:text-green-400">
          <Award className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-2xl sm:text-3xl font-bold font-headline">অভিনন্দন! পাঠ সম্পন্ন হয়েছে 🎉</h2>
          <p className="text-muted-foreground text-sm mt-1">{lesson.title} সফলভাবে সম্পন্ন হয়েছে। দক্ষতা (আয়ত্ত) নির্ধারণে ধারাবাহিক ফলাফল বিবেচিত হয়।</p>
        </div>

        <div role="status" aria-label="পাঠের চূড়ান্ত ফলাফল" className="grid grid-cols-2 sm:grid-cols-5 gap-3 max-w-2xl mx-auto">
          <div className="p-3 bg-primary/10 rounded-xl border border-primary/20">
            <p className="text-[11px] text-muted-foreground font-semibold">গতি (GPM)</p>
            <p className="text-xl font-bold text-primary">{toBengaliNumber(displayGpm)}</p>
          </div>
          <div className="p-3 bg-secondary rounded-xl">
            <p className="text-[11px] text-muted-foreground font-semibold">WPM (আনুমানিক)</p>
            <p className="text-xl font-bold text-foreground">{toBengaliNumber(displayWpm)}</p>
          </div>
          <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20">
            <p className="text-[11px] text-muted-foreground font-semibold">স্ট্রোক (SPM)</p>
            <p className="text-xl font-bold text-amber-500 dark:text-amber-400">{toBengaliNumber(displaySpm)}</p>
          </div>
          <div className="p-3 bg-secondary rounded-xl">
            <p className="text-[11px] text-muted-foreground font-semibold">নির্ভুলতা</p>
            <p className="text-xl font-bold text-primary">{toBengaliNumber(displayAccuracy)}%</p>
          </div>
          <div className="p-3 bg-secondary rounded-xl col-span-2 sm:col-span-1">
            <p className="text-[11px] text-muted-foreground font-semibold">সময়কাল</p>
            <p className="text-xl font-bold text-primary">{toBengaliNumber(timeElapsedSec)}s</p>
          </div>
        </div>

        <div className="flex justify-center">
          <div className={cn("inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-bold", medal.className)}>
            <Medal className="h-4 w-4" aria-hidden="true" />
            <span>{medal.label}</span>
            <span className="font-semibold text-xs opacity-80">{medal.hint}</span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center items-center pt-2">
          <Button
            onClick={() => restartLesson()}
            onMouseDown={(e) => e.preventDefault()}
            variant="outline"
            className="w-full sm:w-auto gap-2 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" /> পুনরায় পাঠটি করুন
          </Button>

          <Button
            variant="outline"
            className="w-full sm:w-auto gap-2 text-xs"
            onClick={async () => {
              const lessonUrl = `https://typing.onuron.org/dashboard/practice/${lesson.id}`;
              const text = `আমি বাংলা টাইপিং পাঠ "${lesson.title}" সম্পন্ন করলাম! গতি ${displayGpm} GPM · নির্ভুলতা ${displayAccuracy}% — আপনিও শুরু করুন: ${lessonUrl}`;
              try {
                const nav = navigator as Navigator & {
                  share?: (data: { title: string; text: string; url: string }) => Promise<void>;
                };
                if (nav.share) {
                  await nav.share({ title: "Bangla Typing Master", text, url: lessonUrl });
                } else if (nav.clipboard) {
                  await nav.clipboard.writeText(text);
                  toast({ title: "কপি হয়েছে!", description: "শেয়ার করার বার্তা ক্লিপবোর্ডে কপি করা হয়েছে।" });
                }
              } catch {
                // User dismissed the native share sheet — nothing to do.
              }
            }}
          >
            <Share2 className="h-3.5 w-3.5" /> ফল শেয়ার করুন
          </Button>

          {nextLesson ? (
            <Button
              asChild
              className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground font-bold gap-2 text-xs shadow-md ring-2 ring-primary/30"
            >
              <Link href={`/dashboard/practice/${nextLesson.id}`} prefetch={true}>
                পরবর্তী লেসন ({nextLesson.title.split(':')[0]})
                <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-primary-foreground/20 rounded">
                  Enter ↵
                </kbd>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          ) : (
            <Button
              asChild
              className="w-full sm:w-auto bg-primary text-primary-foreground font-bold gap-2 text-xs shadow-md"
            >
              <Link href="/dashboard/lessons" prefetch={true}>
                পাঠ্যতালিকায় ফিরে যান
                <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-primary-foreground/20 rounded">
                  Enter ↵
                </kbd>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}

          <Button
            asChild
            variant="ghost"
            className="w-full sm:w-auto text-xs text-muted-foreground hover:text-foreground"
          >
            <Link href="/dashboard/lessons" prefetch={true}>
              পাঠ্যতালিকা
            </Link>
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div
      className="w-full max-w-6xl 2xl:max-w-7xl mx-auto space-y-3 sm:space-y-4"
      onClick={() => {
        if (manualPaused) togglePause();
        focusHiddenInput();
      }}
    >
      {/* Hidden input for keystroke capture */}
      <input
        ref={hiddenInputRef}
        type="text"
        className="absolute w-0 h-0 opacity-0 pointer-events-none"
        onKeyDown={onKeyDown}
        onInput={onInput}
        onCompositionEnd={onInput}
        onBlur={() => {
          if (
            currentSection?.type !== "explanation" &&
            currentSection?.type !== "demonstration"
          ) {
            focusHiddenInput();
          }
        }}
        autoComplete="off"
        spellCheck={false}
      />

      {/* Top Navigation Bar: Breadcrumb + Steps Navigation + Reset */}
      <div className="flex items-center justify-between gap-2 p-1.5 sm:p-2 rounded-xl bg-card border shadow-xs">
        <Link
          href="/dashboard/lessons"
          className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-primary transition-colors px-2 py-1 rounded-lg hover:bg-muted shrink-0"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> পাঠ্যতালিকা
        </Link>

        {/* Section Steps Navigation Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto py-0.5 scrollbar-thin">
          {lesson.sections.map((sec, idx) => {
            const isActive = currentSectionIndex === idx;
            const isPassed = isSectionPassed(sec.id);
            const isOpen = canOpenSection(idx);

            return (
              <button
                key={sec.id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                aria-disabled={!isOpen}
                title={isOpen ? undefined : "আগের ধাপগুলো সম্পন্ন করার পর খুলবে"}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isOpen) {
                    toast({
                      variant: "destructive",
                      title: "ধাপটি এখনও লক করা",
                      description: "এই ধাপে যাওয়ার আগে আগের ধাপগুলো সম্পন্ন করুন।",
                    });
                    return;
                  }
                  initSection(idx);
                }}
                className={cn(
                  "flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium whitespace-nowrap transition-all border shrink-0",
                  !isOpen && "opacity-50 cursor-not-allowed",
                  isActive
                    ? "bg-primary text-primary-foreground border-primary shadow-xs font-bold"
                    : isPassed
                    ? "bg-green-500/10 text-green-700 dark:text-green-300 border-green-500/30 hover:bg-green-500/20"
                    : "bg-muted/40 text-muted-foreground border-border hover:bg-muted"
                )}
              >
                {isPassed ? (
                  <CheckCircle2 className="h-3 w-3 text-green-600 dark:text-green-400" />
                ) : (
                  <span className="w-3.5 h-3.5 rounded-full bg-black/10 dark:bg-white/10 flex items-center justify-center text-[10px]">
                    {toBengaliNumber(idx + 1)}
                  </span>
                )}
                <span className="hidden sm:inline">{sec.title}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            size="sm"
            variant="ghost"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              togglePause();
            }}
            className="h-7 text-xs text-muted-foreground hover:text-foreground px-2"
            title={manualPaused ? "আবার শুরু করুন (Esc)" : "বিরতি দিন (Esc)"}
            aria-label={manualPaused ? "আবার শুরু করুন" : "বিরতি দিন"}
            aria-pressed={manualPaused}
          >
            {manualPaused ? (
              <Play className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Pause className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              toggleSound();
            }}
            className="h-7 text-xs text-muted-foreground hover:text-foreground px-2"
            title={soundEnabled ? "কীবোর্ড সাউন্ড বন্ধ করুন" : "কীবোর্ড সাউন্ড চালু করুন"}
            aria-label={soundEnabled ? "সাউন্ড বন্ধ করুন" : "সাউন্ড চালু করুন"}
            aria-pressed={soundEnabled}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onMouseDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.stopPropagation();
              initSection(currentSectionIndex);
            }}
            className="h-7 text-xs text-muted-foreground hover:text-foreground px-2"
            title="এই ধাপটি প্রথম থেকে শুরু করুন"
          >
            <RotateCcw className="h-3 w-3 mr-1" /> রিসেট
          </Button>
        </div>
      </div>

      {/* Lesson Compact Header */}
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-2">
          <h1 className="text-lg sm:text-xl font-bold font-headline text-foreground">{lesson.title}</h1>
          <Badge variant="outline" className="text-[11px] font-medium hidden sm:inline-flex">
            লেভেল {toBengaliNumber(lesson.level)}
          </Badge>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">
            ধাপ {toBengaliNumber(currentSectionIndex + 1)}/{toBengaliNumber(lesson.sections.length)}
          </span>
          <div className="w-20 sm:w-28">
            <Progress value={lessonProgressPercent} className="h-1.5" />
          </div>
        </div>
      </div>

      {/* Main Section Content Card */}
      <Card className="border shadow-xs bg-card">
        <CardHeader className="py-2.5 px-4 border-b bg-muted/20">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-primary font-semibold text-xs sm:text-sm">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{currentSection?.title}</span>
            </div>
            {currentSection?.requiredAccuracy && (
              <Badge variant="secondary" className="text-[10px] font-mono py-0">
                লক্ষ্য: {toBengaliNumber(currentSection.requiredAccuracy)}% নির্ভুলতা
              </Badge>
            )}
          </div>
          {currentSection?.instruction && (
            <CardDescription className="text-xs text-foreground/80 font-normal mt-0.5">
              {currentSection.instruction}
            </CardDescription>
          )}
        </CardHeader>

        <CardContent className="p-3 sm:p-4 space-y-3">
          {/* EXPLANATION SECTION */}
          {currentSection?.type === "explanation" && (
            <div className="space-y-4">
              <div className="p-4 bg-muted/30 rounded-xl space-y-2">
                <p className="text-sm leading-relaxed text-foreground">{currentSection.explanationText}</p>
              </div>

              {/* Home Row Hand & Finger Position Map */}
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                  <Hand className="h-3.5 w-3.5 text-primary" />
                  <span>হোম রো হাতের অবস্থান ও আঙুল মানচিত্র (Home Row Finger Map):</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
                  {HOME_ROW_FINGER_MAP.map((f, idx) => (
                    <div
                      key={idx}
                      className="p-2 bg-secondary/40 border rounded-lg text-center space-y-0.5"
                    >
                      <span className="text-[10px] font-semibold text-muted-foreground block">
                        {f.hand} • {f.finger}
                      </span>
                      <div className="flex items-center justify-center gap-1 pt-0.5">
                        <span className="font-mono font-bold text-xs bg-background px-1.5 py-0.5 rounded border">
                          [{f.key}]
                        </span>
                        <span className="text-sm font-bold text-primary font-headline">
                          {f.bn}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Virtual Keyboard Preview */}
              <SimplifiedKeyboard layout={activeLayout} showFingerGuide={false} />

              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    advanceSection();
                  }}
                  className="bg-primary text-primary-foreground font-bold gap-1.5 px-5 text-xs"
                >
                  পরবর্তী ধাপে যান <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* DEMONSTRATION SECTION */}
          {currentSection?.type === "demonstration" && currentSection.demonstration && (
            <div className="space-y-4">
              <div className="text-center p-4 bg-secondary/40 rounded-xl">
                <p className="text-xs text-muted-foreground">{currentSection.demonstration.description}</p>
                <p className="text-4xl sm:text-5xl font-bold text-primary my-2">{currentSection.demonstration.target}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                {currentSection.demonstration.steps.map((step, idx) => (
                  <div key={idx} className="p-2.5 border rounded-lg bg-card text-center space-y-0.5">
                    <span className="text-[11px] text-muted-foreground">ধাপ {toBengaliNumber(idx + 1)}</span>
                    <p className="text-lg font-bold text-primary">{step.label}</p>
                    {step.finger && <p className="text-[11px] text-muted-foreground">{step.finger}</p>}
                  </div>
                ))}
              </div>

              {/* Show highlighted key for demo */}
              <SimplifiedKeyboard
                layout={activeLayout}
                highlightKeyCode={findKeyInfoForChar(currentSection.demonstration.target[0], activeLayout)?.keyCode}
                needsShift={!!findKeyInfoForChar(currentSection.demonstration.target[0], activeLayout)?.needsShift}
                resolvedKeyInfo={findKeyInfoForChar(currentSection.demonstration.target[0], activeLayout)}
              />

              <div className="flex justify-end pt-1">
                <Button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    advanceSection();
                  }}
                  className="bg-primary text-primary-foreground font-bold gap-1.5 px-5 text-xs"
                >
                  অনুশীলন শুরু করুন <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          )}

          {/* INTERACTIVE TYPING SECTIONS (Guided / Isolated / Pattern / Word / Mastery) */}
          {currentSection?.type !== "explanation" && currentSection?.type !== "demonstration" && (
            <div className="space-y-4">
              {manualPaused && (
                <div
                  role="status"
                  className="flex items-center justify-center gap-2 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-sm font-semibold"
                >
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  বিরতি দেওয়া হয়েছে — আবার শুরু করতে প্লে বাটন, Esc, অথবা যেকোনো কী চাপুন
                </div>
              )}

              {/* Target Character / Word Display Box - Prominent, Large, High Contrast */}
              <div
                className={cn(
                  "py-6 px-6 sm:px-10 rounded-2xl border-2 flex flex-col items-center justify-center min-h-[140px] sm:min-h-[170px] text-center transition-all duration-200 shadow-sm",
                  lastWrongChar
                    ? "bg-red-500/10 border-red-500/50 ring-4 ring-red-500/20"
                    : sectionPassed
                    ? "bg-green-500/10 border-green-500/50 ring-4 ring-green-500/20"
                    : "bg-secondary/25 border-primary/20 hover:border-primary/40"
                )}
              >
                <div className="flex items-center gap-2 mb-2">
                  <Badge variant="outline" className="text-xs font-semibold py-0.5 px-2 bg-background/60">
                    {isSentenceDrill ? "বাক্য" : "অক্ষর"} {toBengaliNumber(drillIndex + 1)} / {toBengaliNumber(sectionItems.length)}
                  </Badge>
                  {resolvedKeyInfo?.bengaliFingerLabel && (
                    <Badge className="bg-primary/15 text-primary border-primary/30 text-xs py-0.5 px-2">
                      আঙুল: {resolvedKeyInfo.bengaliFingerLabel}
                    </Badge>
                  )}
                  {/* Screen-reader progress announcement (visual badge is aria-hidden noise-free). */}
                  <span className="sr-only" role="status">
                    {isSentenceDrill ? "বাক্য" : "অক্ষর"} {drillIndex + 1} / {sectionItems.length}
                  </span>
                </div>

                {/* Target String Stream Display: Active Set + Upcoming Sets (Upcoming hidden for sentences) */}
                <div className="flex items-center justify-center gap-3 sm:gap-5 flex-wrap my-2 max-w-full overflow-hidden">
                  {/* Previous Completed Item (if any - hidden for sentence drills) */}
                  {!isSentenceDrill && drillIndex > 0 && (
                    <span className="hidden md:inline-flex items-center px-3 py-1 rounded-xl text-lg sm:text-xl text-muted-foreground/35 bg-muted/20 border border-border/30 select-none">
                      {sectionItems[drillIndex - 1] === " " ? "␣ স্পেস" : sectionItems[drillIndex - 1]}
                    </span>
                  )}

                  {/* Current Active Item with live grapheme cluster-aware progress coloring */}
                  <div className={cn(
                    "relative inline-flex items-center justify-center rounded-2xl bg-primary/10 border-2 border-primary/60 shadow-md ring-2 ring-primary/20",
                    isSentenceDrill
                      ? "px-6 py-4 sm:px-10 sm:py-5 max-w-full"
                      : "px-5 py-2.5 sm:px-8 sm:py-3.5"
                  )}>
                    {currentTarget === " " ? (
                      <div className="flex items-center gap-2 py-1">
                        <span className="font-mono text-3xl sm:text-4xl text-primary font-bold">␣</span>
                        <span className="text-2xl sm:text-3xl md:text-4xl font-black font-headline text-primary">স্পেস (Space)</span>
                      </div>
                    ) : (
                      <span className={cn(
                        "relative inline-flex items-center justify-center font-black font-headline tracking-wide leading-none select-none whitespace-pre",
                        isSentenceDrill ? sentenceFontSize : "text-5xl sm:text-6xl md:text-7xl lg:text-8xl"
                      )}>
                        {(() => {
                          const normTarget = normalizeBengaliString(currentTarget);
                          const normInput = normalizeBengaliString(currentInput);
                          const targetClusters = bengaliSegmenter.segmentString(normTarget);
                          const inputClusters = bengaliSegmenter.segmentString(normInput);

                          return targetClusters.map((cluster, cIdx) => {
                            const normCluster = normalizeBengaliString(cluster);

                            // Inter-word space character: preserve full proportional space width in flex container
                            if (cluster === ' ' || cluster === '\u00A0' || !cluster.trim()) {
                              const isTyped = cIdx < inputClusters.length && normalizeBengaliString(inputClusters[cIdx]) === normCluster;
                              const isNextSpace = cIdx === inputClusters.length;
                              return (
                                <span
                                  key={`cluster-${cIdx}`}
                                  className={cn(
                                    "inline-block select-none shrink-0",
                                    isTyped
                                      ? "text-green-600 dark:text-green-400"
                                      : isNextSpace
                                      ? "text-foreground/70"
                                      : "text-muted-foreground/35 dark:text-muted-foreground/45"
                                  )}
                                  style={{ width: '0.35em' }}
                                  aria-hidden="true"
                                >
                                  {'\u00A0'}
                                </span>
                              );
                            }

                            // 1. Fully typed matching cluster -> pure green
                            if (cIdx < inputClusters.length) {
                              const typedCluster = normalizeBengaliString(inputClusters[cIdx]);
                              if (typedCluster === normCluster) {
                                return (
                                  <span
                                    key={`cluster-${cIdx}`}
                                    className="text-green-600 dark:text-green-400 font-black"
                                  >
                                    {cluster}
                                  </span>
                                );
                              }
                            }

                            // 2. Intra-cluster partial progress (e.g. 'ড' in 'ডা', or 'ক' in 'ক্ষ')
                            // পরিকল্পনা.md §৬–৯: clipPath বাদ দিয়ে semantic-parts ভিত্তিক GraphemeDisplay
                            if (cIdx === inputClusters.length - 1 && inputClusters.length > 0) {
                              const typedCluster = normalizeBengaliString(inputClusters[cIdx]);
                              if (normCluster.startsWith(typedCluster) && typedCluster !== normCluster) {
                                const renderModel = buildGraphemeRenderModel(normCluster, typedCluster);
                                return (
                                  <GraphemeDisplay
                                    key={`cluster-${cIdx}`}
                                    model={renderModel}
                                    progress={singleClusterProgress}
                                  />
                                );
                              }
                            }

                            // 3. Untyped cluster -> full-glyph simulation display when the plan says so
                            const isNextActive = cIdx === inputClusters.length;
                            if (isNextActive && getRenderPlan(normCluster).showSimBox) {
                              const renderModel = buildGraphemeRenderModel(normCluster, "");
                              return (
                                <GraphemeDisplay
                                  key={`cluster-${cIdx}`}
                                  model={renderModel}
                                />
                              );
                            }

                            return (
                              <span
                                key={`cluster-${cIdx}`}
                                className={cn(
                                  isNextActive
                                    ? "text-foreground font-black"
                                    : "text-muted-foreground/40 dark:text-muted-foreground/45"
                                )}
                              >
                                {cluster}
                              </span>
                            );
                          });
                        })()}
                      </span>
                    )}
                  </div>

                  {/* Upcoming Sets: Exactly 2 words displayed together at a time */}
                  {(() => {
                    if (isSentenceDrill) return null;
                    // For word drills, display only 1 upcoming word (+ intervening space if present)
                    let upcomingCount = 1;
                    if (sectionItems[drillIndex + 1] === " " && drillIndex + 2 < sectionItems.length) {
                      upcomingCount = 2;
                    }
                    const upcomingItems = sectionItems.slice(drillIndex + 1, drillIndex + 1 + upcomingCount);
                    const remainingCount = sectionItems.length - (drillIndex + 1 + upcomingItems.length);

                    return (
                      <>
                        {upcomingItems.map((item, idx) => (
                          <span
                            key={`upcoming-${drillIndex}-${idx}`}
                            className={cn(
                              "inline-flex items-center px-3 py-1 rounded-xl text-xl sm:text-2xl md:text-3xl font-semibold select-none transition-all",
                              idx === 0 || (idx === 1 && upcomingItems[0] === " ")
                                ? "bg-secondary/80 text-foreground/80 border border-border/60"
                                : "bg-muted/30 text-muted-foreground/50 border border-transparent"
                            )}
                          >
                            {item === " " ? "␣" : item}
                          </span>
                        ))}
                        {remainingCount > 0 && (
                          <span className="text-sm text-muted-foreground/40 font-mono self-center">
                            +{toBengaliNumber(remainingCount)}
                          </span>
                        )}
                      </>
                    );
                  })()}
                </div>

                {/* Standalone Conjunct Simulation Box (docked cleanly below word prompt) */}
                {(() => {
                  if (!currentTarget || currentTarget === " ") return null;
                  const normTarget = normalizeBengaliString(currentTarget);
                  const normInput = normalizeBengaliString(currentInput);
                  const targetClusters = bengaliSegmenter.segmentString(normTarget);
                  const inputClusters = bengaliSegmenter.segmentString(normInput);

                  let activeIdx = inputClusters.length;
                  if (inputClusters.length > 0) {
                    const lastInput = normalizeBengaliString(inputClusters[inputClusters.length - 1]);
                    const targetClusterAtLast = normalizeBengaliString(targetClusters[inputClusters.length - 1] || "");
                    if (targetClusterAtLast.startsWith(lastInput) && lastInput !== targetClusterAtLast) {
                      activeIdx = inputClusters.length - 1;
                    }
                  }

                  const activeCluster = targetClusters[activeIdx];
                  if (!activeCluster) return null;
                  const normCluster = normalizeBengaliString(activeCluster);
                  const clusterPlan = getRenderPlan(normCluster);
                  if (clusterPlan.showSimBox) {
                    const typedInCluster = activeIdx < inputClusters.length ? normalizeBengaliString(inputClusters[activeIdx]) : "";
                    const simModel = buildGraphemeRenderModel(normCluster, typedInCluster);
                    return (
                      <div className="flex justify-center mt-3 mb-1">
                        <ConjunctSimulationBox
                          model={simModel}
                          unreviewed={clusterPlan.strategy === 'safe-fallback'}
                        />
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Live Input Progress Display */}
                {currentInput.length > 0 && (
                  <div className="text-sm font-mono text-muted-foreground min-h-[1.5rem] flex items-center gap-2 mt-2">
                    <span className="text-muted-foreground/70">টাইপ করেছেন:</span>
                    <span className="text-green-600 dark:text-green-400 font-bold bg-green-500/10 px-2 py-0.5 rounded-md border border-green-500/20 text-base whitespace-pre">
                      {currentInput}
                    </span>
                  </div>
                )}

                {lastWrongChar && (
                  <p className="text-xs sm:text-sm text-red-500 font-semibold mt-1">
                    ভুল হয়েছে! &quot;{lastWrongChar}&quot; চাপার বদলে সঠিক কী চাপুন।
                  </p>
                )}
              </div>

              {/* FAILED BANNER WITH RETRY ACTION */}
              {sectionFailed && (
                <div role="alert" className="p-3.5 sm:p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-red-900 dark:text-red-200 animate-in fade-in">
                  <div className="flex items-center gap-2.5">
                    <XCircle className="h-5 w-5 text-red-600 dark:text-red-400 shrink-0" />
                    <div>
                      <p className="font-bold text-sm">ধাপটি উত্তীর্ণ হতে পারেনি</p>
                      <p className="text-xs text-foreground/80 font-medium mt-0.5">
                        অর্জিত নির্ভুলতা <span className="font-bold text-red-600 dark:text-red-400">{toBengaliNumber(displayAccuracy)}%</span> (প্রয়োজন {toBengaliNumber(currentSection?.requiredAccuracy || 90)}%) • গতি <span className="font-bold text-foreground">{toBengaliNumber(displayGpm)} GPM</span> <span className="text-muted-foreground font-normal">({toBengaliNumber(displayWpm)} WPM • {toBengaliNumber(displaySpm)} SPM)</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 shrink-0">
                    <Button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        startRemedialRetry();
                      }}
                      className="bg-red-600 hover:bg-red-700 text-white font-bold text-xs sm:text-sm gap-1.5 h-8"
                    >
                      <Target className="h-3.5 w-3.5" /> শুধু ভুলগুলো আবার করুন (Enter)
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        initSection(currentSectionIndex);
                      }}
                      className="font-bold text-xs sm:text-sm gap-1.5 h-8"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> পুরো ধাপ আবার
                    </Button>
                  </div>
                </div>
              )}

              {/* PASSED BANNER WITH NEXT ACTION */}
              {sectionPassed && (
                <div role="status" className="p-3.5 sm:p-4 rounded-xl bg-green-500/10 border border-green-500/30 flex flex-col sm:flex-row items-center justify-between gap-3 text-green-900 dark:text-green-200 animate-in fade-in">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400 shrink-0" />
                    <div>
                      <p className="font-bold text-sm">ধাপটি সফলভাবে সম্পন্ন হয়েছে 🎉</p>
                      <p className="text-xs text-foreground/80 font-medium mt-0.5">
                        অর্জিত নির্ভুলতা <span className="font-bold text-green-600 dark:text-green-400">{toBengaliNumber(displayAccuracy)}%</span> • গতি <span className="font-bold text-primary">{toBengaliNumber(displayGpm)} GPM</span> <span className="text-muted-foreground font-normal">({toBengaliNumber(displayWpm)} WPM • {toBengaliNumber(displaySpm)} SPM)</span>
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      advanceSection();
                    }}
                    className="bg-green-600 hover:bg-green-700 text-white font-bold gap-1.5 shrink-0 px-5 text-xs sm:text-sm shadow-xs h-8"
                  >
                    পরবর্তী ধাপে যান <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              )}

              {/* Live Virtual Keyboard with active target key */}
              <SimplifiedKeyboard
                layout={activeLayout}
                highlightKeyCode={resolvedKeyInfo?.keyCode}
                needsShift={!!resolvedKeyInfo?.needsShift}
                resolvedKeyInfo={resolvedKeyInfo}
                showFingerGuide={true}
                onKeyTap={handleKeyboardTap}
              />

              {/* Status footer bar */}
              <div className="flex items-center justify-between py-2.5 px-4 bg-muted/40 rounded-xl text-xs sm:text-sm font-semibold border border-border/40">
                <div className="flex items-center gap-3">
                  <span className="flex items-center gap-1.5 text-primary font-bold">
                    <Zap className="h-4 w-4" /> {toBengaliNumber(displayGpm)} GPM
                  </span>
                  <span className="flex items-center gap-1 text-muted-foreground text-xs font-normal">
                    ({toBengaliNumber(displayWpm)} WPM)
                  </span>
                  <span className="flex items-center gap-1 text-amber-500 dark:text-amber-400 text-xs font-semibold">
                    {toBengaliNumber(displaySpm)} SPM
                  </span>
                  <span className="flex items-center gap-1.5 text-foreground">
                    <Target className="h-4 w-4 text-green-500" /> {toBengaliNumber(displayAccuracy)}% নির্ভুলতা
                  </span>
                  {errorsCount > 0 && (
                    <span className="flex items-center gap-1 text-red-500 text-xs font-mono">
                      ({toBengaliNumber(errorsCount)}টি ভুল)
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {sectionPassed ? (
                    <Button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        advanceSection();
                      }}
                      className="bg-green-600 hover:bg-green-700 text-white font-bold gap-1.5 shadow-xs text-xs sm:text-sm h-8"
                    >
                      পরবর্তী ধাপ <ArrowRight className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={(e) => {
                        e.stopPropagation();
                        initSection(currentSectionIndex);
                      }}
                      variant="ghost"
                      size="sm"
                      className="text-xs gap-1 h-8 px-2.5"
                    >
                      <RefreshCw className="h-3.5 w-3.5" /> প্রথম থেকে শুরু করুন
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
