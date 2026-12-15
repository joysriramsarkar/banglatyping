"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Zap,
  Target,
  BookCheck,
  Award,
  ArrowRight,
  Timer,
  Gamepad2,
  BrainCircuit,
  AlertTriangle,
  Calendar,
  Keyboard,
  Flame,
  PlayCircle,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useAuth } from "@/hooks/use-auth";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/db";
import type { UserTypingStats, WeakCharacterView } from "@/lib/types";
import { Skeleton } from "@/components/ui/skeleton";
import { generateDailyPlan, type DailyTrainingPlan } from "@/lib/learning/recommender";
import { Progress } from "@/components/ui/progress";
import {
  getStoredCurriculumState,
  calculateCurriculumProgress,
} from "@/lib/curriculum/engine";
import { getAllCurriculumLessons } from "@/lib/curriculum/curriculum-data";
import type { UserCurriculumState } from "@/lib/curriculum/types";
import { toBengaliNumber } from "@/lib/utils";
import KeyboardHeatmap from "@/components/analytics/KeyboardHeatmap";
import GraphemeMasteryGrid from "@/components/analytics/GraphemeMasteryGrid";
import TypingRhythmChart from "@/components/analytics/TypingRhythmChart";
import { FeatureGate } from "@/components/billing/FeatureGate";
import { AiFeedbackCard } from "@/components/coach/AiFeedbackCard";
import type { PlanTier } from "@/lib/billing/feature-gate";

// Lazy-safe: TodaysReview reads localStorage on mount, so it never SSRs.
const TodaysReview = dynamic(() => import("@/components/learning/TodaysReview"), {
  ssr: false,
  loading: () => null,
});

const StatCard = ({
  icon: Icon,
  title,
  value,
  unit,
  highlight,
  loading,
}: {
  icon: React.ElementType;
  title: string;
  value: string;
  unit: string;
  highlight?: boolean;
  loading?: boolean;
}) => (
  <Card className={highlight ? "border-primary/50 bg-primary/5 shadow-xs" : "border shadow-xs"}>
    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
      <CardTitle className="text-sm font-semibold text-muted-foreground">{title}</CardTitle>
      <Icon className={`h-4 w-4 ${highlight ? "text-primary" : "text-muted-foreground"}`} />
    </CardHeader>
    <CardContent>
      {loading ? (
        <>
          <Skeleton className="mb-1 h-7 w-1/2" />
          <Skeleton className="h-3 w-full" />
        </>
      ) : (
        <>
          <div className={`text-2xl font-extrabold ${highlight ? "text-primary" : "text-foreground"}`}>
            {toBengaliNumber(value)}
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">{unit}</p>
        </>
      )}
    </CardContent>
  </Card>
);

/** Consecutive-day practice streak from local lesson attempts (guest-safe). */
function computeStreakDays(state: UserCurriculumState): number {
  const days = new Set<string>();
  for (const progress of Object.values(state.completedLessons)) {
    const d = new Date(progress.lastAttemptAt);
    if (!Number.isNaN(d.getTime())) days.add(d.toDateString());
  }
  const cursor = new Date();
  // Having not practiced yet today doesn't break yesterday's streak.
  if (!days.has(cursor.toDateString())) cursor.setDate(cursor.getDate() - 1);
  let streak = 0;
  while (days.has(cursor.toDateString())) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

const quickActions = [
  { href: "/dashboard/lessons", icon: BookCheck, label: "পাঠক্রম (Levels 0–12)", description: "ধাপে ধাপে মাস্টার হন" },
  { href: "/dashboard/layouts", icon: Keyboard, label: "কীবোর্ড লেআউটসমূহ", description: "বাংলাওয়ার্ড, ক্ষিপ্র ও অন্যান্য" },
  { href: "/dashboard/test", icon: Timer, label: "টাইপিং টেস্ট ও পরীক্ষা", description: "গতি ও সনদ মূল্যায়ন" },
  { href: "/dashboard/practice/mistakes", icon: AlertTriangle, label: "ভুল সংশোধন হাব", description: "দুর্বলতা দূর করুন" },
  { href: "/practice-hub", icon: Sparkles, label: "ডেইলি চ্যালেঞ্জ ও স্ট্রিক", description: "প্রতিদিনের মিশন ও পুরস্কার" },
  { href: "/game", icon: Gamepad2, label: "টাইপিং গেম", description: "মজা করে অনুশীলন" },
];

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<UserTypingStats | null>(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [weakChars, setWeakChars] = useState<WeakCharacterView[]>([]);
  const [dailyPlan, setDailyPlan] = useState<DailyTrainingPlan | null>(null);
  const [tier, setTier] = useState<PlanTier>("free");
  // Local curriculum progress — available to guests too, unlike server stats.
  const [curriculumState, setCurriculumState] = useState<UserCurriculumState | null>(null);

  useEffect(() => {
    try {
      setCurriculumState(getStoredCurriculumState());
    } catch {
      setCurriculumState(null);
    }
  }, []);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem("bt-tier");
      if (stored === "pro" || stored === "institution") setTier(stored);
    } catch {
      // localStorage unavailable — stay on free tier.
    }
  }, []);

  useEffect(() => {
    const fetchStats = async () => {
      if (!user) {
        setLoadingStats(false);
        return;
      }
      setLoadingStats(true);
      try {
        const { data: tests, error } = await supabase
          .from("test_results")
          .select("wpm, accuracy, lesson_id, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(50);

        if (error) throw error;

        if (tests && tests.length > 0) {
          let totalWpm = 0,
            totalAccuracy = 0,
            highestWpm = 0;
          const lessonIds = new Set();
          for (const t of tests as any[]) {
            const wpm = t.wpm || 0;
            totalWpm += wpm;
            totalAccuracy += t.accuracy || 0;
            if (t.lesson_id) lessonIds.add(t.lesson_id);
            if (wpm > highestWpm) highestWpm = wpm;
          }
          setStats({
            averageWpm: Math.round(totalWpm / tests.length) || 0,
            averageAccuracy: Math.round(totalAccuracy / tests.length) || 0,
            lessonsCompleted: lessonIds.size || 0,
            testsTaken: tests.length || 0,
            highestWpm,
          });
        } else {
          setStats(null);
        }
      } catch {
        setStats(null);
      } finally {
        setLoadingStats(false);
      }
    };
    fetchStats();
  }, [user]);

  // Fetch weak characters and generate daily recommendations
  useEffect(() => {
    const fetchWeak = async () => {
      if (!user) return;
      try {
        const { data, error } = await supabase
          .from("user_weak_characters")
          .select("*")
          .eq("user_id", user.id)
          .lt("accuracy_rate", 95)
          .order("accuracy_rate", { ascending: true })
          .limit(20);

        if (!error && data) {
          const wcs = data as WeakCharacterView[];
          setWeakChars(wcs);
          const plan = generateDailyPlan(wcs);
          setDailyPlan(plan);
        }
      } catch {
        // Silent fallback
      }
    };
    fetchWeak();
  }, [user]);

  const welcomeName = user?.user_metadata?.display_name || "শিক্ষার্থী";

  const curriculumProgress = curriculumState
    ? calculateCurriculumProgress(curriculumState)
    : { completedCount: 0, totalCount: 0, percentage: 0, masteredCount: 0 };
  const streakDays = curriculumState ? computeStreakDays(curriculumState) : 0;
  const nextLesson = curriculumState
    ? getAllCurriculumLessons().find(
        (lesson) => !curriculumState.completedLessons[lesson.id]?.completed,
      )
    : undefined;

  return (
    <div className="space-y-8 pb-12 max-w-6xl mx-auto">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold font-headline text-foreground">
            স্বাগতম, {welcomeName}! 👋
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base mt-1">
            আপনার আজকের টাইপিং অগ্রগতি ও পারফরম্যান্স বিশ্লেষণ পর্যালোচনা করুন।
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Button asChild className="bg-primary text-primary-foreground font-bold shadow-xs">
            <Link href="/dashboard/lessons">
              পাঠক্রম চালিয়ে যান <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Continue card — works for guests from local progress, not just server stats */}
      <Card className="border-primary/30 bg-gradient-to-br from-primary/10 via-card to-card shadow-xs">
        <CardContent className="p-5 sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold font-headline">আজকের মিশন</h2>
                {streakDays > 0 && (
                  <Badge className="bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30 gap-1">
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    {toBengaliNumber(streakDays)} দিনের ধারাবাহিকতা
                  </Badge>
                )}
              </div>
              <p className="text-sm text-muted-foreground">
                সম্পন্ন পাঠ: {toBengaliNumber(curriculumProgress.completedCount)}/
                {toBengaliNumber(curriculumProgress.totalCount)} ({toBengaliNumber(curriculumProgress.percentage)}%)
                {" · "}মাস্টার্ড: {toBengaliNumber(curriculumProgress.masteredCount)}
              </p>
              <div className="max-w-md">
                <Progress value={curriculumProgress.percentage} className="h-2.5" aria-label="পাঠক্রমের অগ্রগতি" />
              </div>
              {nextLesson ? (
                <p className="text-sm">
                  পরের পাঠ: <span className="font-bold">{nextLesson.title}</span>
                </p>
              ) : (
                curriculumState && curriculumProgress.totalCount > 0 && (
                  <p className="text-sm font-semibold text-green-600 dark:text-green-400">
                    সব পাঠ সম্পন্ন! 🎉 এবার টাইপিং টেস্ট দিয়ে নিজের গতি যাচাই করুন।
                  </p>
                )
              )}
              {!user && curriculumProgress.completedCount > 0 && (
                <p className="text-xs text-muted-foreground">
                  অগ্রগতি এই ব্রাউজারেই সংরক্ষিত আছে।{" "}
                  <Link href="/signup" className="font-semibold text-primary underline underline-offset-2">
                    অ্যাকাউন্ট খুললে
                  </Link>{" "}
                  ক্লাউডে সব ডিভাইসে সিঙ্ক হবে।
                </p>
              )}
            </div>
            {nextLesson ? (
              <Button asChild size="lg" className="shrink-0 font-bold shadow-md">
                <Link href={`/dashboard/practice/${nextLesson.id}`}>
                  <PlayCircle className="h-5 w-5 mr-2" aria-hidden="true" />
                  পাঠ শুরু করুন
                </Link>
              </Button>
            ) : (
              <Button asChild size="lg" className="shrink-0 font-bold shadow-md">
                <Link href="/dashboard/test">
                  <Timer className="h-5 w-5 mr-2" aria-hidden="true" />
                  টাইপিং টেস্ট দিন
                </Link>
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Today's 8-minute review — guest-safe (derives weak chars locally) */}
      <TodaysReview weakChars={weakChars} />

      {/* Primary Metrics Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={Zap}
          title="গড় গতি"
          value={`${toBengaliNumber(stats?.averageWpm || 0)} WPM`}
          unit="শব্দ প্রতি মিনিট"
          loading={loadingStats}
        />
        <StatCard
          icon={Target}
          title="গড় নির্ভুলতা"
          value={`${toBengaliNumber(stats?.averageAccuracy || 0)}%`}
          unit="সর্বশেষ টেস্টসমূহ"
          loading={loadingStats}
        />
        <StatCard
          icon={BookCheck}
          title="সম্পন্ন পাঠ"
          value={`${toBengaliNumber(stats?.lessonsCompleted || curriculumProgress.completedCount || 0)}`}
          unit="পাঠ ও ড্রিল সম্পন্ন"
          loading={loadingStats}
        />
        <StatCard
          icon={Award}
          title="ব্যক্তিগত সেরা (PB)"
          value={`${toBengaliNumber(stats?.highestWpm || 0)} WPM`}
          unit={`মোট টেস্ট: ${toBengaliNumber(stats?.testsTaken || 0)}`}
          highlight
          loading={loadingStats}
        />
      </div>

      {/* Daily Training Plan & Practice Mistakes Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Daily Training Plan Card (§43) */}
        <Card className="md:col-span-2 border shadow-sm bg-gradient-to-br from-primary/5 via-card to-card">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg font-bold font-headline">
                  আজকের প্রস্তাবিত প্রশিক্ষণ (Today&apos;s Training Plan)
                </CardTitle>
              </div>
              <Badge className="bg-primary/10 text-primary border-primary/20 text-xs font-semibold">
                ১০ মিনিট
              </Badge>
            </div>
            <CardDescription className="text-xs">
              আপনার সাম্প্রতিক পারফরম্যান্স ও ভুলের ওপর ভিত্তি করে তৈরি অ্যাডাপটিভ প্ল্যান।
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="p-4 rounded-xl bg-secondary/40 border space-y-2">
              <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                আজকের ফোকাস দক্ষতা:
              </p>
              <div className="flex flex-wrap gap-2 items-center">
                {dailyPlan && dailyPlan.focusSkills.length > 0 ? (
                  dailyPlan.focusSkills.map((skill: string) => (
                    <Badge key={skill} variant="secondary" className="text-base px-3 py-1 font-bold font-headline">
                      {skill}
                    </Badge>
                  ))
                ) : (
                  <>
                    <Badge variant="secondary" className="text-base px-3 py-1 font-bold font-headline">ক্ষ</Badge>
                    <Badge variant="secondary" className="text-base px-3 py-1 font-bold font-headline">জ্ঞ</Badge>
                    <Badge variant="secondary" className="text-base px-3 py-1 font-bold font-headline">ৌ</Badge>
                  </>
                )}
                <span className="text-xs text-muted-foreground ml-2">
                  (হসন্ত ও কার রূপান্তর অনুশীলন)
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <Button asChild className="w-full sm:w-auto bg-primary text-primary-foreground font-bold gap-2">
                <Link href="/dashboard/practice/mistakes">
                  <BrainCircuit className="h-4 w-4" /> প্রশিক্ষণ শুরু করুন
                </Link>
              </Button>
              <Button asChild variant="outline" className="w-full sm:w-auto">
                <Link href="/dashboard/test">টেস্ট দিন</Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Quick Launchers Card */}
        <Card className="border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-bold font-headline">দ্রুত এক্সেস</CardTitle>
            <CardDescription className="text-xs">প্রধান ফিচারসমূহ</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {quickActions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="flex items-center justify-between p-2.5 rounded-lg border hover:bg-muted/50 transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <action.icon className="h-4 w-4 text-primary" />
                  <div>
                    <p className="text-xs font-semibold group-hover:text-primary transition-colors">
                      {action.label}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{action.description}</p>
                  </div>
                </div>
                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:translate-x-0.5 transition-transform" />
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

      {/* AI coach (pro-gated) */}
      <FeatureGate
        feature="ai-feedback"
        tier={tier}
        fallbackMessage="ব্যক্তিগত এআই পরামর্শ পেতে প্রো প্ল্যানে আপগ্রেড করুন।"
      >
        <AiFeedbackCard
          wpm={stats?.averageWpm ?? 0}
          accuracy={stats?.averageAccuracy ?? 0}
        />
      </FeatureGate>

      {/* Rhythm Velocity Chart (pro-gated advanced analytics) */}
      <FeatureGate
        feature="advanced-analytics"
        tier={tier}
        fallbackMessage="বিস্তারিত চার্ট ও বিশ্লেষণ দেখতে প্রো প্ল্যানে আপগ্রেড করুন।"
      >
        <TypingRhythmChart />

        {/* Keyboard Heatmap Analyzer */}
        <div className="mt-6">
          <KeyboardHeatmap weakChars={weakChars} />
        </div>

        {/* Grapheme Mastery Grid */}
        <div className="mt-6">
          <GraphemeMasteryGrid weakChars={weakChars} />
        </div>
      </FeatureGate>
    </div>
  );
}
