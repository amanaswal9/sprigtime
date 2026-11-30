// The main timer screen, put together from the timer components.
import { CycleDots } from "@/components/timer/CycleDots";
import { DailyGoal } from "@/components/timer/DailyGoal";
import { FinishedBanner } from "@/components/timer/FinishedBanner";
import { ModeTabs } from "@/components/timer/ModeTabs";
import { NotificationNotice } from "@/components/timer/NotificationNotice";
import { TaskPicker } from "@/components/timer/TaskPicker";
import { TimerControls } from "@/components/timer/TimerControls";
import { TimerFace } from "@/components/timer/TimerFace";

// The landing screen. The heading is for screen readers only, since the big
// countdown already makes it clear where you are.
export function TimerPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="sr-only">Timer</h1>
      <ModeTabs />
      <FinishedBanner />
      <TimerFace />
      <TimerControls />
      <CycleDots />
      <div className="grid gap-4 md:grid-cols-2">
        <TaskPicker />
        <DailyGoal />
      </div>
      <NotificationNotice />
    </div>
  );
}
