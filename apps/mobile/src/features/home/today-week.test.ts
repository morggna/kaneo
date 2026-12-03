import { describe, expect, it } from "vite-plus/test";

import type { AssignedTask, Project } from "@/lib/api/types";
import type { Day } from "@/lib/format";

import {
  buildMobileWeek,
  filterTasksForDay,
  pickDefaultInboxProject,
  startOfCalendarWeek,
} from "./today-week";

function makeTask(overrides: Partial<AssignedTask> = {}): AssignedTask {
  return {
    id: overrides.id ?? "t1",
    projectId: overrides.projectId ?? "p1",
    number: overrides.number ?? 1,
    title: overrides.title ?? "Task",
    status: overrides.status ?? "to-do",
    priority: overrides.priority ?? "no-priority",
    dueDate: overrides.dueDate ?? null,
    projectName: overrides.projectName ?? "Inbox",
    projectSlug: overrides.projectSlug ?? "INB",
    doneStatus: overrides.doneStatus ?? "done",
    hasRecurrence: overrides.hasRecurrence ?? false,
    ...overrides,
  };
}

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: overrides.id ?? "p1",
    workspaceId: overrides.workspaceId ?? "w1",
    slug: overrides.slug ?? "proj",
    name: overrides.name ?? "Project",
    position: overrides.position ?? 0,
    archivedAt: overrides.archivedAt ?? null,
    ...overrides,
  };
}

describe("today-week helpers", () => {
  // Thu Dec 3, 2026
  const thu: Day = { y: 2026, m: 11, d: 3 };

  it("computes Monday-start calendar week anchor accurately", () => {
    // 2026-12-03 is Thursday -> Monday is 2026-11-30
    expect(startOfCalendarWeek(thu, 1)).toEqual({ y: 2026, m: 10, d: 30 });
    // Sunday-start -> Sunday is 2026-11-29
    expect(startOfCalendarWeek(thu, 0)).toEqual({ y: 2026, m: 10, d: 29 });
  });

  it("builds a 7-day strip across month boundary with overdue markers", () => {
    const tasks = [
      makeTask({ id: "overdue", title: "Late", dueDate: "2026-12-01" }),
      makeTask({ id: "today-1", title: "Today", dueDate: "2026-12-03" }),
      makeTask({ id: "future", title: "Sat", dueDate: "2026-12-05" }),
      makeTask({ id: "nodate", title: "Undated", dueDate: null }),
    ];

    const week = buildMobileWeek(tasks, thu, thu, 1);
    expect(week).toHaveLength(7);
    expect(week[0]!.key).toBe("2026-11-30");
    expect(week[6]!.key).toBe("2026-12-06");

    const tue = week[1]!;
    expect(tue.key).toBe("2026-12-01");
    expect(tue.isPast).toBe(true);
    expect(tue.hasOverdue).toBe(true);
    expect(tue.tasks.map((t) => t.id)).toEqual(["overdue"]);

    const todaySlot = week[3]!;
    expect(todaySlot.key).toBe("2026-12-03");
    expect(todaySlot.isToday).toBe(true);
    expect(todaySlot.hasOverdue).toBe(false);
    expect(todaySlot.tasks.map((t) => t.id)).toEqual(["today-1"]);

    const sat = week[5]!;
    expect(sat.key).toBe("2026-12-05");
    expect(sat.isPast).toBe(false);
    expect(sat.tasks.map((t) => t.id)).toEqual(["future"]);
  });

  it("separates overdue and today tasks on Today view and hides future/undated", () => {
    const tasks = [
      makeTask({
        id: "late-low",
        title: "Late low",
        dueDate: "2026-12-02",
        priority: "low",
      }),
      makeTask({
        id: "late-older",
        title: "Late older",
        dueDate: "2026-11-28",
        priority: "medium",
      }),
      makeTask({
        id: "today-med",
        title: "Today med",
        dueDate: "2026-12-03",
        priority: "medium",
      }),
      makeTask({
        id: "today-urgent",
        title: "Today urgent",
        dueDate: "2026-12-03",
        priority: "urgent",
      }),
      makeTask({ id: "tomorrow", title: "Tomorrow", dueDate: "2026-12-04" }),
      makeTask({ id: "undated", title: "Undated", dueDate: null }),
    ];

    const res = filterTasksForDay(tasks, thu, thu);
    expect(res.overdue.map((t) => t.id)).toEqual(["late-older", "late-low"]);
    expect(res.dayTasks.map((t) => t.id)).toEqual([
      "today-urgent",
      "today-med",
    ]);
  });

  it("shows only tasks for a non-today selected day without overdue bucket", () => {
    const fri: Day = { y: 2026, m: 11, d: 4 };
    const tasks = [
      makeTask({ id: "late", dueDate: "2026-12-01" }),
      makeTask({ id: "today", dueDate: "2026-12-03" }),
      makeTask({ id: "fri-task", dueDate: "2026-12-04" }),
    ];

    const res = filterTasksForDay(tasks, fri, thu);
    expect(res.overdue).toEqual([]);
    expect(res.dayTasks.map((t) => t.id)).toEqual(["fri-task"]);
  });

  it("picks active Inbox project first, falling back to lowest position active project", () => {
    const projects = [
      makeProject({ id: "a", name: "Work", slug: "work", position: 0 }),
      makeProject({ id: "b", name: "Inbox", slug: "inb", position: 2 }),
      makeProject({
        id: "c",
        name: "Archived",
        slug: "inbox",
        position: 0,
        archivedAt: "2026-12-01T00:00:00Z",
      }),
    ];
    expect(pickDefaultInboxProject(projects)?.id).toBe("b");

    const noInbox = [
      makeProject({ id: "x", name: "Second", slug: "sec", position: 2 }),
      makeProject({ id: "y", name: "First", slug: "fir", position: 1 }),
    ];
    expect(pickDefaultInboxProject(noInbox)?.id).toBe("y");
    expect(pickDefaultInboxProject([])).toBeNull();
  });
});
