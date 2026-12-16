import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  CalendarDays,
  Check,
  Clipboard,
  Clock3,
  DollarSign,
  LoaderCircle,
  Pause,
  Play,
  Plus,
  Sparkles,
  Star,
  TimerReset,
  X,
} from "lucide-react";
import {
  addProjectTransaction,
  createProductivityReminder,
  createProjectFeedback,
  fetchProductivityCalendar,
  fetchProductivityReminders,
  fetchProductivityTime,
  fetchProductivityWorkspace,
  generateProposalDraft,
  startProductivityTimer,
  updateProductivityReminder,
  updateProductivityTimer,
  updateProjectBudget,
  updateTaskDeadline,
} from "../api/client";

const MODULES = [
  { id: "deadlines", label: "Deadlines", icon: CalendarDays },
  { id: "time", label: "Time tracker", icon: Clock3 },
  { id: "feedback", label: "Feedback", icon: Star },
  { id: "budget", label: "Budgets", icon: DollarSign },
  { id: "proposals", label: "Proposal assistant", icon: Sparkles },
];

function localDateValue(date) {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatHours(seconds = 0) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(value / 3600)}h ${String(Math.floor((value % 3600) / 60)).padStart(2, "0")}m`;
}

function formatMoney(value) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(Number(value) || 0);
}

function getLocalDay(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : localDateValue(date);
}

const INITIAL_DATE = localDateValue(new Date());
const INITIAL_REMINDER_DATE = localDateValue(new Date(new Date().getTime() + 86400000));

function getProjectTitle(projects, projectId) {
  return projects.find((project) => project.id === projectId)?.title || "Project";
}

function Card({ children, className = "" }) {
  return <section className={`rounded-3xl border border-[#EAE2DC] bg-white p-5 shadow-xs sm:p-6 ${className}`}>{children}</section>;
}

function SectionHeading({ title, description, action }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div>
        <h2 className="text-xl font-bold text-[#171717]">{title}</h2>
        <p className="mt-1 text-sm text-[#777777]">{description}</p>
      </div>
      {action}
    </div>
  );
}

function EmptyState({ children }) {
  return <div className="rounded-2xl border border-dashed border-[#EAE2DC] bg-[#FFF9F5] px-5 py-8 text-center text-sm text-[#777777]">{children}</div>;
}

export default function ProductivityCenter({ userRole = "client" }) {
  const [activeModule, setActiveModule] = useState("deadlines");
  const [workspace, setWorkspace] = useState(null);
  const [calendarEvents, setCalendarEvents] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [timeData, setTimeData] = useState(null);
  const [clock, setClock] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");

  const loadData = useCallback(async (showLoader = false) => {
    if (showLoader) setLoading(true);
    setActionError("");
    try {
      const results = await Promise.all([
        fetchProductivityWorkspace(),
        fetchProductivityCalendar(),
        fetchProductivityReminders(),
        userRole === "freelancer" ? fetchProductivityTime() : Promise.resolve(null),
      ]);
      setWorkspace(results[0]);
      setCalendarEvents(results[1].events || []);
      setReminders(results[2].reminders || []);
      setTimeData(results[3]);
      return true;
    } catch (error) {
      setActionError(error.message || "Unable to load productivity tools.");
      return false;
    } finally {
      if (showLoader) setLoading(false);
    }
  }, [userRole]);

  useEffect(() => {
    Promise.resolve().then(() => loadData(true));
    const clockInterval = window.setInterval(() => setClock(Date.now()), 1000);
    const refreshInterval = window.setInterval(() => {
      if (userRole === "freelancer") fetchProductivityTime().then(setTimeData).catch(() => {});
    }, 30000);
    return () => {
      window.clearInterval(clockInterval);
      window.clearInterval(refreshInterval);
    };
  }, [loadData, userRole]);

  const runAction = async (action, message) => {
    setActionError("");
    setNotice("");
    try {
      await action();
      const refreshed = await loadData();
      if (!refreshed) return;
      setNotice(message);
    } catch (error) {
      setActionError(error.message || "The action could not be completed.");
    }
  };

  if (loading) {
    return <Card><div className="flex items-center justify-center gap-2 py-12 text-sm text-[#777777]" role="status"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading productivity workspace…</div></Card>;
  }

  if (!workspace) {
    return <Card><div role="alert" className="flex items-center gap-2 text-sm text-red-700"><AlertCircle className="h-4 w-4" />{actionError || "Productivity workspace is unavailable."}</div></Card>;
  }

  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-gradient-to-r from-[#171717] to-[#33302E] p-6 text-white sm:p-8">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.18em] text-orange-200"><Sparkles className="h-4 w-4" /> Workverse productivity suite</div>
        <h1 className="mt-3 text-2xl font-bold sm:text-3xl">Make great work happen, on time.</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-white/70">Deadlines, focused work sessions, project feedback, budgets, and proposal drafting in one place.</p>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Productivity modules">
        {MODULES.map(({ id, label, icon: Icon }) => (
          <button key={id} role="tab" aria-selected={activeModule === id} onClick={() => { setActiveModule(id); setActionError(""); setNotice(""); }} className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold transition-colors ${activeModule === id ? "bg-[#171717] text-white" : "border border-[#EAE2DC] bg-white text-[#666666] hover:text-[#171717]"}`}>
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </div>

      {actionError && <p role="alert" className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{actionError}</p>}
      {notice && <p role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      {activeModule === "deadlines" && <DeadlinesModule workspace={workspace} events={calendarEvents} reminders={reminders} runAction={runAction} now={clock} />}
      {activeModule === "time" && <TimeModule workspace={workspace} timeData={timeData} userRole={userRole} runAction={runAction} now={clock} />}
      {activeModule === "feedback" && <FeedbackModule workspace={workspace} userRole={userRole} runAction={runAction} />}
      {activeModule === "budget" && <BudgetModule workspace={workspace} userRole={userRole} runAction={runAction} />}
      {activeModule === "proposals" && <ProposalModule workspace={workspace} userRole={userRole} runAction={runAction} />}
    </div>
  );
}

function DeadlinesModule({ workspace, events, reminders, runAction, now }) {
  const [selectedProject, setSelectedProject] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [selectedDay, setSelectedDay] = useState(INITIAL_DATE);
  const [reminderTitle, setReminderTitle] = useState("");
  const [reminderDate, setReminderDate] = useState(INITIAL_REMINDER_DATE);
  const [reminderProject, setReminderProject] = useState("");

  const filteredEvents = useMemo(() => events.filter((event) => {
    if (selectedProject !== "all" && event.projectId !== selectedProject) return false;
    if (statusFilter === "overdue" && Date.parse(event.dueAt) >= now) return false;
    if (statusFilter === "upcoming" && Date.parse(event.dueAt) < now) return false;
    return true;
  }), [events, now, selectedProject, statusFilter]);
  const eventDays = useMemo(() => new Set(filteredEvents.map((event) => getLocalDay(event.dueAt))), [filteredEvents]);
  const overdueCount = filteredEvents.filter((event) => Date.parse(event.dueAt) < now).length;
  const upcomingCount = filteredEvents.filter((event) => {
    const due = Date.parse(event.dueAt);
    return due >= now && due <= now + 7 * 86400000;
  }).length;
  const firstDay = new Date(month.getFullYear(), month.getMonth(), 1);
  const gridStart = new Date(month.getFullYear(), month.getMonth(), 1 - firstDay.getDay());
  const days = Array.from({ length: 42 }, (_, index) => {
    const day = new Date(gridStart);
    day.setDate(gridStart.getDate() + index);
    return day;
  });
  const selectedEvents = filteredEvents.filter((event) => getLocalDay(event.dueAt) === selectedDay);

  const addReminder = (event) => {
    event.preventDefault();
    const date = new Date(`${reminderDate}T12:00:00`).toISOString();
    runAction(async () => {
      await createProductivityReminder({ title: reminderTitle, dueAt: date, projectId: reminderProject || null });
      setReminderTitle("");
    }, "Reminder saved.");
  };

  return (
    <>
      <Card>
        <SectionHeading title="Deadlines & reminders" description="See project and task deadlines, spot overdue work, and keep personal reminders." />
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-red-100 bg-red-50 p-4"><p className="text-xs font-semibold text-red-700">Overdue</p><p className="mt-1 text-2xl font-bold text-red-800">{overdueCount}</p></div>
          <div className="rounded-2xl border border-orange-100 bg-[#FFF9F5] p-4"><p className="text-xs font-semibold text-[#A44716]">Due in the next 7 days</p><p className="mt-1 text-2xl font-bold text-[#171717]">{upcomingCount}</p></div>
        </div>
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <label className="text-xs font-semibold text-[#666666]">Project
            <select value={selectedProject} onChange={(event) => setSelectedProject(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[#EAE2DC] bg-white px-3 py-2.5 text-sm text-[#171717]">
              <option value="all">All projects</option>{workspace.projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
            </select>
          </label>
          <label className="text-xs font-semibold text-[#666666]">Date status
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[#EAE2DC] bg-white px-3 py-2.5 text-sm text-[#171717]">
              <option value="all">All deadlines</option><option value="upcoming">Upcoming</option><option value="overdue">Overdue</option>
            </select>
          </label>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <div className="mb-3 flex items-center justify-between">
              <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="Previous month" className="rounded-lg p-2 hover:bg-[#FFF3EC]"><ArrowDownRight className="h-4 w-4 rotate-45" /></button>
              <h3 className="text-sm font-bold">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h3>
              <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="Next month" className="rounded-lg p-2 hover:bg-[#FFF3EC]"><ArrowUpRight className="h-4 w-4 rotate-45" /></button>
            </div>
            <div className="grid grid-cols-7 text-center text-[10px] font-bold uppercase text-[#999999]">{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span key={day} className="py-2">{day}</span>)}</div>
            <div className="grid grid-cols-7 gap-1">
              {days.map((day) => {
                const key = localDateValue(day);
                const inMonth = day.getMonth() === month.getMonth();
                return <button key={key} onClick={() => setSelectedDay(key)} aria-label={day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric", year: "numeric" })} aria-pressed={selectedDay === key} className={`relative aspect-square rounded-xl text-xs ${inMonth ? "text-[#333333]" : "text-[#BBBBBB]"} ${selectedDay === key ? "bg-[#171717] text-white" : "hover:bg-[#FFF3EC]"}`}>
                  {day.getDate()}
                  {eventDays.has(key) && <span className={`absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${selectedDay === key ? "bg-[#F36B21]" : "bg-[#F36B21]"}`} />}
                </button>;
              })}
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <h3 className="mb-3 text-sm font-bold">{new Date(`${selectedDay}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}</h3>
              {selectedEvents.length ? <div className="space-y-2">{selectedEvents.map((event) => {
                const overdue = Date.parse(event.dueAt) < now;
                return <div key={event.id} className="flex items-start gap-3 rounded-2xl border border-[#EAE2DC] p-3">
                  <span className={`mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${overdue ? "bg-red-500" : "bg-[#F36B21]"}`} />
                  <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{event.title}</p><p className="mt-1 text-xs text-[#888888]">{event.type} · {getProjectTitle(workspace.projects, event.projectId)}</p><p className={`mt-1 text-xs font-semibold ${overdue ? "text-red-600" : "text-[#666666]"}`}>{overdue ? "Overdue" : "Due"} · {new Date(event.dueAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p></div>
                </div>;
              })}</div> : <EmptyState>No deadlines for this date.</EmptyState>}
            </div>
          </div>
        </div>
        <form onSubmit={addReminder} className="mt-6 grid gap-2 border-t border-[#F3ECE7] pt-5 sm:grid-cols-[1fr_180px_1fr_auto]">
          <label className="sr-only" htmlFor="reminder-title">Reminder title</label><input id="reminder-title" required maxLength={180} value={reminderTitle} onChange={(event) => setReminderTitle(event.target.value)} placeholder="Add a reminder…" className="rounded-xl border border-[#EAE2DC] px-3 py-2.5 text-sm" />
          <label className="sr-only" htmlFor="reminder-date">Reminder date</label><input id="reminder-date" required type="date" value={reminderDate} onChange={(event) => setReminderDate(event.target.value)} className="rounded-xl border border-[#EAE2DC] px-3 py-2.5 text-sm" />
          <label className="sr-only" htmlFor="reminder-project">Project</label><select id="reminder-project" value={reminderProject} onChange={(event) => setReminderProject(event.target.value)} className="rounded-xl border border-[#EAE2DC] bg-white px-3 py-2.5 text-sm"><option value="">Personal reminder</option>{workspace.projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select>
          <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#F36B21] px-4 py-2.5 text-sm font-semibold text-white"><Plus className="h-4 w-4" />Add</button>
        </form>
      </Card>
      <Card>
        <h3 className="mb-3 text-base font-bold">Reminder center</h3>
        {reminders.filter((reminder) => reminder.status === "open").length ? <div className="divide-y divide-[#F3ECE7]">{reminders.filter((reminder) => reminder.status === "open").map((reminder) => {
          const overdue = Date.parse(reminder.due_at) < now;
          return <div key={reminder.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{reminder.title}</p><p className={`mt-1 text-xs ${overdue ? "text-red-600" : "text-[#888888]"}`}>{overdue ? "Overdue" : "Due"} {new Date(reminder.due_at).toLocaleString()} {reminder.project_title ? `· ${reminder.project_title}` : ""}</p></div>
            <button onClick={() => runAction(() => updateProductivityReminder(reminder.id, "completed"), "Reminder marked complete.")} className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800"><Check className="h-3.5 w-3.5" />Complete</button>
            <button onClick={() => runAction(() => updateProductivityReminder(reminder.id, "dismissed"), "Reminder dismissed.")} aria-label={`Dismiss ${reminder.title}`} className="rounded-lg p-2 text-[#777777] hover:bg-red-50 hover:text-red-600"><X className="h-4 w-4" /></button>
          </div>;
        })}</div> : <EmptyState>No reminders yet. Add one above to keep a follow-up on your radar.</EmptyState>}
      </Card>
      <Card>
        <h3 className="mb-3 text-base font-bold">Task deadline dates</h3>
        {workspace.tasks.length ? <div className="divide-y divide-[#F3ECE7]">{workspace.tasks.map((task) => <TaskDeadline key={task.id} task={task} runAction={runAction} />)}</div> : <EmptyState>No tasks are available in this workspace yet.</EmptyState>}
      </Card>
    </>
  );
}

function TaskDeadline({ task, runAction }) {
  const [dueAt, setDueAt] = useState(task.due_at ? getLocalDay(task.due_at) : "");
  return <div className="flex flex-wrap items-center gap-3 py-3">
    <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{task.title}</p><p className="mt-1 text-xs text-[#888888]">{task.project || "Task"}</p></div>
    <label className="sr-only" htmlFor={`task-date-${task.id}`}>Deadline for {task.title}</label>
    <input id={`task-date-${task.id}`} type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} className="rounded-lg border border-[#EAE2DC] px-2 py-2 text-xs" />
    <button onClick={() => runAction(() => updateTaskDeadline(task.id, dueAt ? new Date(`${dueAt}T12:00:00`).toISOString() : null), "Task deadline updated.")} className="rounded-lg border border-[#EAE2DC] px-3 py-2 text-xs font-semibold hover:bg-[#FFF9F5]">Save date</button>
  </div>;
}

function TimeModule({ workspace, timeData, userRole, runAction, now }) {
  const [selection, setSelection] = useState("");
  const activeTimer = timeData?.activeTimer || workspace.activeTimer;
  const projectTotals = Object.values(timeData?.summary?.byProject || {});
  const start = () => {
    const chosen = selection.startsWith("contract:") ? { contractId: selection.slice(9) } : { projectId: selection.slice(8) };
    runAction(() => startProductivityTimer(chosen), "Timer started.");
  };
  if (userRole !== "freelancer") return <Card><SectionHeading title="Smart time tracker" description="Private work-hour tracking is available in the freelancer workspace." /></Card>;
  const currentSelection = selection;
  return (
    <Card>
      <SectionHeading title="Smart time tracker" description="Track work against a project or contract. Only you can see your time entries." />
      <div className="grid gap-4 md:grid-cols-3">
        {[["Today", timeData?.summary?.today], ["Last 7 days", timeData?.summary?.week], ["Projects this week", projectTotals.length]].map(([label, value]) => <div key={label} className="rounded-2xl bg-[#FFF9F5] p-4"><p className="text-xs font-semibold text-[#888888]">{label}</p><p className="mt-2 text-xl font-bold">{label === "Projects this week" ? value : formatHours(value)}</p></div>)}
      </div>
      {projectTotals.length > 0 && <div className="mt-4 rounded-2xl border border-[#EAE2DC] p-4">
        <h3 className="mb-2 text-sm font-bold">Hours by project this week</h3>
        <div className="divide-y divide-[#F3ECE7]">{projectTotals.map((project) => <div key={project.projectKey} className="flex items-center justify-between gap-3 py-2 text-sm"><span className="truncate">{project.projectTitle}</span><span className="shrink-0 font-semibold tabular-nums">{formatHours(project.seconds)}</span></div>)}</div>
      </div>}
      <div className="my-5 rounded-3xl border border-[#EAE2DC] p-5 text-center">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#888888]">{activeTimer ? activeTimer.projectTitle : "No active timer"}</p>
        <p className="my-3 font-mono text-4xl font-bold tabular-nums">{formatHours((activeTimer?.seconds || 0) + (activeTimer?.state === "running" && now ? Math.max(0, Math.floor((now - Date.parse(activeTimer.lastStartedAt)) / 1000)) : 0))}</p>
        {activeTimer ? <div className="flex justify-center gap-2">
          {activeTimer.state === "running" ? <button onClick={() => runAction(() => updateProductivityTimer(activeTimer.id, "pause"), "Timer paused.")} className="inline-flex items-center gap-2 rounded-xl border border-[#EAE2DC] px-4 py-2.5 text-sm font-semibold"><Pause className="h-4 w-4" />Pause</button> : <button onClick={() => runAction(() => updateProductivityTimer(activeTimer.id, "resume"), "Timer resumed.")} className="inline-flex items-center gap-2 rounded-xl bg-[#F36B21] px-4 py-2.5 text-sm font-semibold text-white"><Play className="h-4 w-4" />Resume</button>}
          <button onClick={() => runAction(() => updateProductivityTimer(activeTimer.id, "stop"), "Time entry saved.")} className="inline-flex items-center gap-2 rounded-xl bg-[#171717] px-4 py-2.5 text-sm font-semibold text-white"><TimerReset className="h-4 w-4" />Stop</button>
        </div> : <div className="mx-auto flex max-w-lg flex-col gap-2 sm:flex-row">
          <label className="sr-only" htmlFor="timer-selection">Project or contract</label>
          <select id="timer-selection" value={currentSelection} onChange={(event) => setSelection(event.target.value)} className="min-w-0 flex-1 rounded-xl border border-[#EAE2DC] bg-white px-3 py-2.5 text-sm">
            <option value="">Choose a project or contract</option>
            {workspace.projects.map((project) => <option key={`project-${project.id}`} value={`project:${project.id}`}>Project · {project.title}</option>)}
            {workspace.contracts.filter((contract) => contract.freelancer_id).map((contract) => <option key={`contract-${contract.id}`} value={`contract:${contract.id}`}>Contract · {contract.title}</option>)}
          </select>
          <button disabled={!currentSelection} onClick={start} className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F36B21] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Play className="h-4 w-4" />Start</button>
        </div>}
      </div>
      <h3 className="mb-3 text-base font-bold">Recent tracked sessions</h3>
      {timeData?.entries?.length ? <div className="divide-y divide-[#F3ECE7]">{timeData.entries.map((entry) => <div key={entry.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{entry.projectTitle}</p><p className="mt-1 text-xs text-[#888888]">{new Date(entry.startedAt).toLocaleString()} · {entry.state}</p></div><p className="shrink-0 text-sm font-bold tabular-nums">{formatHours(entry.seconds)}</p></div>)}</div> : <EmptyState>No time sessions recorded yet.</EmptyState>}
    </Card>
  );
}

function FeedbackModule({ workspace, userRole, runAction }) {
  const [projectId, setProjectId] = useState("");
  const [rating, setRating] = useState(5);
  const [feedback, setFeedback] = useState("");
  const reviewedIds = new Set(workspace.reviews.map((review) => review.project_id));
  const completedProjects = workspace.projects.filter((project) => project.client_id && project.status === "Completed" && workspace.contracts.some((contract) => contract.project_id === project.id && contract.client_id === project.client_id));
  const submit = async (event) => {
    event.preventDefault();
    await runAction(async () => {
      await createProjectFeedback({ projectId, rating, feedback });
      setFeedback("");
    }, "Your project review was saved.");
  };
  return (
    <Card>
      <SectionHeading title="Client feedback & ratings" description={userRole === "client" ? "Recognize the freelancer after a project is complete." : "Your verified project reviews and rating history."} />
      {userRole === "client" && <form onSubmit={submit} className="mb-6 space-y-3 rounded-2xl bg-[#FFF9F5] p-4">
        <label className="block text-xs font-semibold text-[#666666]">Completed project
          <select required value={projectId} onChange={(event) => setProjectId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[#EAE2DC] bg-white px-3 py-2.5 text-sm">
            <option value="">Choose a project</option>{completedProjects.filter((project) => !reviewedIds.has(project.id)).map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}
          </select>
        </label>
        <div><p className="mb-1 text-xs font-semibold text-[#666666]">Rating</p><div className="flex gap-1" role="radiogroup" aria-label="Project rating">{[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} star${value === 1 ? "" : "s"}`} onClick={() => setRating(value)} className={`rounded p-1 ${rating >= value ? "text-amber-500" : "text-[#CCCCCC]"}`}><Star className="h-6 w-6" fill={rating >= value ? "currentColor" : "none"} /></button>)}</div></div>
        <label className="block text-xs font-semibold text-[#666666]">Written feedback
          <textarea required minLength={3} maxLength={2000} value={feedback} onChange={(event) => setFeedback(event.target.value)} rows={3} placeholder="What went well? Share useful details…" className="mt-1.5 w-full resize-y rounded-xl border border-[#EAE2DC] bg-white px-3 py-2.5 text-sm" />
        </label>
        <button disabled={!projectId} className="rounded-xl bg-[#F36B21] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Publish review</button>
      </form>}
      {workspace.reviews.length ? <div className="space-y-3">{workspace.reviews.map((review) => <article key={review.id} className="rounded-2xl border border-[#EAE2DC] p-4"><div className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="text-sm font-bold">{review.project_title}</h3><p className="mt-1 text-xs text-[#888888]">{review.freelancer_name || review.client_name} · {new Date(review.created_at).toLocaleDateString()}</p></div><div className="flex items-center gap-1 text-sm font-bold text-amber-600"><Star className="h-4 w-4" fill="currentColor" />{review.rating}/5</div></div><p className="mt-3 text-sm leading-6 text-[#555555]">{review.feedback}</p></article>)}</div> : <EmptyState>No project reviews have been recorded yet.</EmptyState>}
      {userRole === "client" && completedProjects.length === 0 && <p className="mt-3 text-xs text-[#888888]">Reviews unlock when a completed project has an associated freelancer contract.</p>}
    </Card>
  );
}

function BudgetModule({ workspace, userRole, runAction }) {
  const [projectId, setProjectId] = useState(workspace.projects[0]?.id || "");
  const [budgetDraft, setBudgetDraft] = useState({ projectId: "", value: "" });
  const [transactionType, setTransactionType] = useState("expense");
  const [transactionAmount, setTransactionAmount] = useState("");
  const [description, setDescription] = useState("");
  const budget = workspace.budgets.find((entry) => entry.projectId === projectId);
  const budgetValue = budgetDraft.projectId === projectId ? budgetDraft.value : String(budget?.budget ?? "");
  const saveBudget = (event) => {
    event.preventDefault();
    runAction(() => updateProjectBudget(projectId, Number(budgetValue)), "Project budget updated.");
  };
  const addTransaction = (event) => {
    event.preventDefault();
    runAction(async () => {
      await addProjectTransaction(projectId, { type: transactionType, amount: Number(transactionAmount), description });
      setTransactionAmount("");
      setDescription("");
    }, "Transaction recorded.");
  };
  return (
    <Card>
      <SectionHeading title="Project budget tracker" description="See budget, recorded payments and expenses, and your remaining balance. Transactions are ledger records only; they do not initiate money transfers." />
      {workspace.projects.length ? <>
        <label className="mb-5 block max-w-lg text-xs font-semibold text-[#666666]">Project
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[#EAE2DC] bg-white px-3 py-2.5 text-sm">{workspace.projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select>
        </label>
        <div className="mb-5 grid gap-3 sm:grid-cols-3">
          {[["Total budget", formatMoney(budget?.budget)], ["Spent", formatMoney(budget?.spent)], ["Remaining", formatMoney(budget?.remaining)]].map(([label, value]) => <div key={label} className="rounded-2xl bg-[#FFF9F5] p-4"><p className="text-xs font-semibold text-[#888888]">{label}</p><p className={`mt-2 text-xl font-bold ${label === "Remaining" && Number(budget?.remaining) < 0 ? "text-red-600" : ""}`}>{value}</p></div>)}
        </div>
        {userRole === "client" && <>
          <form onSubmit={saveBudget} className="mb-4 flex flex-wrap items-end gap-2 rounded-2xl border border-[#EAE2DC] p-4">
            <label className="min-w-36 flex-1 text-xs font-semibold text-[#666666]">Set project budget
              <input required min="0" max="10000000" step="0.01" type="number" value={budgetValue} onChange={(event) => setBudgetDraft({ projectId, value: event.target.value })} className="mt-1.5 w-full rounded-xl border border-[#EAE2DC] px-3 py-2.5 text-sm" />
            </label>
            <button className="rounded-xl bg-[#171717] px-4 py-2.5 text-sm font-semibold text-white">Save budget</button>
          </form>
          <form onSubmit={addTransaction} className="mb-6 grid gap-2 rounded-2xl border border-[#EAE2DC] p-4 sm:grid-cols-[140px_130px_1fr_auto]">
            <label className="sr-only" htmlFor="transaction-type">Transaction type</label><select id="transaction-type" value={transactionType} onChange={(event) => setTransactionType(event.target.value)} className="rounded-xl border border-[#EAE2DC] bg-white px-3 py-2.5 text-sm"><option value="expense">Expense</option><option value="payment">Payment record</option></select>
            <label className="sr-only" htmlFor="transaction-amount">Amount</label><input id="transaction-amount" required min="0.01" max="10000000" step="0.01" type="number" value={transactionAmount} onChange={(event) => setTransactionAmount(event.target.value)} placeholder="Amount" className="rounded-xl border border-[#EAE2DC] px-3 py-2.5 text-sm" />
            <label className="sr-only" htmlFor="transaction-description">Description</label><input id="transaction-description" required maxLength={240} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Description" className="rounded-xl border border-[#EAE2DC] px-3 py-2.5 text-sm" />
            <button className="rounded-xl bg-[#F36B21] px-4 py-2.5 text-sm font-semibold text-white">Record</button>
          </form>
        </>}
        <h3 className="mb-3 text-base font-bold">Transaction history</h3>
        {budget?.transactions?.length ? <div className="divide-y divide-[#F3ECE7]">{budget.transactions.map((transaction) => <div key={transaction.id} className="flex items-center gap-3 py-3"><div className={`rounded-xl p-2 ${transaction.type === "payment" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-700"}`}>{transaction.type === "payment" ? <ArrowDownRight className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}</div><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{transaction.description}</p><p className="mt-1 text-xs capitalize text-[#888888]">{transaction.type} · {new Date(transaction.created_at).toLocaleDateString()}</p></div><p className="shrink-0 text-sm font-bold">{formatMoney(transaction.amount)}</p></div>)}</div> : <EmptyState>No payments or expenses recorded for this project.</EmptyState>}
      </> : <EmptyState>No projects are available in this workspace.</EmptyState>}
    </Card>
  );
}

function ProposalModule({ workspace, userRole, runAction }) {
  const [projectId, setProjectId] = useState("");
  const [timeline, setTimeline] = useState("");
  const [pricing, setPricing] = useState("");
  const [draft, setDraft] = useState(null);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  const fields = ["introduction", "understanding", "approach", "timeline", "pricing"];
  const generate = () => runAction(async () => {
    const result = await generateProposalDraft({ projectId, timeline, pricing });
    setDraft(result);
  }, "Proposal draft ready to edit.");
  const copyDraft = async () => {
    try {
      await navigator.clipboard.writeText(fields.map((field) => `${field[0].toUpperCase()}${field.slice(1)}\n${draft.draft[field]}`).join("\n\n"));
      setCopied(true);
      setCopyError("");
    } catch {
      setCopied(false);
      setCopyError("Clipboard access is unavailable in this browser. You can still select and copy the draft text.");
    }
  };
  if (userRole !== "freelancer") return <Card><SectionHeading title="AI proposal assistant" description="Proposal drafting tools are available to freelancers." /></Card>;
  return (
    <Card>
      <SectionHeading title="AI proposal assistant" description="Build an editable, structured first draft from a project brief. No external AI service or paid API is required." />
      <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-5 text-amber-900"><strong>Template-assisted draft.</strong> Generated locally from the selected project brief; review and personalize every section before sending.</div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-semibold text-[#666666] sm:col-span-2">Project opportunity
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)} className="mt-1.5 w-full rounded-xl border border-[#EAE2DC] bg-white px-3 py-2.5 text-sm"><option value="">Choose a project</option>{workspace.opportunities.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select>
        </label>
        <label className="text-xs font-semibold text-[#666666]">Proposed timeline<input value={timeline} onChange={(event) => setTimeline(event.target.value)} maxLength={100} placeholder="e.g. 3 weeks, in milestones" className="mt-1.5 w-full rounded-xl border border-[#EAE2DC] px-3 py-2.5 text-sm" /></label>
        <label className="text-xs font-semibold text-[#666666]">Pricing estimate<input value={pricing} onChange={(event) => setPricing(event.target.value)} maxLength={100} placeholder="e.g. $1,200 fixed price" className="mt-1.5 w-full rounded-xl border border-[#EAE2DC] px-3 py-2.5 text-sm" /></label>
      </div>
      <button disabled={!projectId} onClick={generate} className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[#F36B21] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Sparkles className="h-4 w-4" />Generate draft</button>
      {draft && <div className="mt-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-base font-bold">Your proposal draft</h3><button onClick={copyDraft} className="inline-flex items-center gap-2 rounded-xl border border-[#EAE2DC] px-3 py-2 text-xs font-semibold"><Clipboard className="h-4 w-4" />{copied ? "Copied" : "Copy draft"}</button></div>
        {copyError && <p role="alert" className="text-xs text-red-700">{copyError}</p>}
        {fields.map((field) => <label key={field} className="block text-xs font-bold capitalize text-[#666666]">{field}<textarea rows={field === "understanding" || field === "approach" ? 4 : 2} value={draft.draft[field]} onChange={(event) => setDraft((current) => ({ ...current, draft: { ...current.draft, [field]: event.target.value } }))} className="mt-1.5 w-full resize-y rounded-xl border border-[#EAE2DC] px-3 py-2.5 text-sm font-normal text-[#171717]" /></label>)}
        <div className="rounded-2xl bg-[#FFF9F5] p-4"><h4 className="text-sm font-bold">Ways to improve it</h4><ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[#666666]">{draft.suggestions.map((suggestion) => <li key={suggestion}>{suggestion}</li>)}</ul></div>
      </div>}
      {!workspace.opportunities.length && <div className="mt-5"><EmptyState>No open project opportunities are available to draft against.</EmptyState></div>}
    </Card>
  );
}
