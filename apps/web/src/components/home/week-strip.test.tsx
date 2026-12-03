import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { PropsWithChildren } from "react";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import type { AssignedTask } from "@/fetchers/task/get-assigned-tasks";
import { WeekStrip } from "./week-strip";

vi.mock("react-i18next", async (original) => ({
  ...(await original<object>()),
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts && typeof opts.count === "number" ? `${key}:${opts.count}` : key,
  }),
}));

vi.mock("@tanstack/react-router", () => ({
  Link: ({
    children,
    onClick,
  }: PropsWithChildren<{ onClick?: (e: unknown) => void }>) => (
    <a href="/task" onClick={onClick}>
      {children}
    </a>
  ),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function makeTask(id: string, title: string, dueDate: Date): AssignedTask {
  return {
    id,
    projectId: "proj-1",
    number: 1,
    title,
    status: "to-do",
    statusName: "To Do",
    statusIcon: null,
    doneStatus: "done",
    hasRecurrence: false,
    priority: "medium",
    dueDate: dueDate.toISOString(),
    projectName: "Study",
    projectSlug: "STU",
    projectIcon: null,
    labels: [],
  };
}

describe("WeekStrip", () => {
  it("expands and collapses overflow tasks when clicking the more button", () => {
    const today = new Date();
    const due = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
      12,
    );
    const tasks = [
      makeTask("1", "Task One", due),
      makeTask("2", "Task Two", due),
      makeTask("3", "Task Three", due),
      makeTask("4", "Task Four", due),
    ];

    render(
      <WeekStrip
        tasks={tasks}
        workspaceId="ws-1"
        selectedDate={due}
        onSelectDate={vi.fn()}
        onResetToToday={vi.fn()}
      />,
    );

    expect(screen.getByText("Task One")).toBeVisible();
    expect(screen.getByText("Task Two")).toBeVisible();
    expect(screen.queryByText("Task Three")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /week\.more:2/ }));
    expect(screen.getByText("Task Three")).toBeVisible();
    expect(screen.getByText("Task Four")).toBeVisible();

    fireEvent.click(screen.getByRole("button", { name: /week\.collapse/ }));
    expect(screen.queryByText("Task Three")).not.toBeInTheDocument();
  });

  it("calls onSelectDate when clicking a weekday column or switching weeks", () => {
    const onSelectDate = vi.fn();
    const today = new Date();

    render(
      <WeekStrip
        tasks={[]}
        workspaceId="ws-1"
        selectedDate={today}
        onSelectDate={onSelectDate}
        onResetToToday={vi.fn()}
      />,
    );

    const dayButtons = screen
      .getAllByRole("button")
      .filter((btn) => btn.hasAttribute("aria-pressed"));
    expect(dayButtons).toHaveLength(7);

    fireEvent.click(dayButtons[0]);
    expect(onSelectDate).toHaveBeenCalledTimes(1);
    expect(onSelectDate.mock.calls[0][0]).toBeInstanceOf(Date);

    fireEvent.click(
      screen.getByRole("button", { name: "workspace:home.week.nextWeek" }),
    );
    expect(onSelectDate).toHaveBeenCalledTimes(2);
  });
});
