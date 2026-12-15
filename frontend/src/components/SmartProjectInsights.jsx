import {
  Activity,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  FolderKanban,
  ListTodo,
  TrendingUp,
} from "lucide-react";

const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const getProgress = (project) => {
  const value = Number(project.progress);
  return Number.isFinite(value)
    ? Math.min(100, Math.max(0, value))
    : 0;
};

export default function SmartProjectInsights({
  projects = [],
  contracts = [],
  proposals = [],
  tasks = [],
  userRole = "client",
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const isFreelancer = userRole === "freelancer";

  const trackedItems = isFreelancer ? contracts : projects;
  const submittedProposals = Array.isArray(proposals) ? proposals : [];

  const totalProjects = trackedItems.length;
  const completedProjects = trackedItems.filter(
    (project) =>
      String(project.status || "").toLowerCase() === "completed" ||
      getProgress(project) >= 100,
  ).length;

  const activeProjects = trackedItems.filter((project) => {
    const status = String(project.status || "").toLowerCase();
    return (
      status.includes("progress") ||
      status === "active" ||
      status === "in review"
    );
  }).length;

  const averageProgress = totalProjects
    ? Math.round(
        trackedItems.reduce((sum, project) => sum + getProgress(project), 0) /
          totalProjects,
      )
    : 0;

  const taskCounts = {
    backlog: 0,
    progress: 0,
    review: 0,
    done: 0,
  };

  tasks.forEach((task) => {
    const column = String(task.column || "").toLowerCase();
    if (Object.prototype.hasOwnProperty.call(taskCounts, column)) {
      taskCounts[column] += 1;
    }
  });

  const overdueProjects = trackedItems.filter((project) => {
    const deadline = project.deadline
      ? new Date(project.deadline)
      : null;

    return (
      deadline &&
      !Number.isNaN(deadline.getTime()) &&
      deadline < today &&
      getProgress(project) < 100 &&
      String(project.status || "").toLowerCase() !== "completed"
    );
  });

  const upcomingProjects = trackedItems
    .filter((project) => {
      const deadline = project.deadline
        ? new Date(project.deadline)
        : null;

      return (
        deadline &&
        !Number.isNaN(deadline.getTime()) &&
        deadline >= today &&
        getProgress(project) < 100
      );
    })
    .sort(
      (a, b) =>
        new Date(a.deadline).getTime() -
        new Date(b.deadline).getTime(),
    )
    .slice(0, 5);

  const recentActivity = [
    ...trackedItems.map((project) => ({
      id: `project-${project.id}`,
      title: project.title || "Untitled project",
      type: "Project",
      date: project.createdAt,
    })),
    ...tasks.map((task) => ({
      id: `task-${task.id}`,
      title: task.title || "Untitled task",
      type: "Task",
      date: task.created_at || task.createdAt,
    })),
  ]
    .filter((item) => formatDate(item.date))
    .sort(
      (a, b) =>
        new Date(b.date).getTime() - new Date(a.date).getTime(),
    )
    .slice(0, 5);

  const metricCards = [
    {
      label: isFreelancer ? "Total Contracts" : "Total Projects",
      value: totalProjects,
      icon: FolderKanban,
      color: "text-blue-600",
      background: "bg-blue-50",
    },
    {
      label: isFreelancer ? "Active Contracts" : "Active Projects",
      value: activeProjects,
      icon: Activity,
      color: "text-orange-600",
      background: "bg-orange-50",
    },
    {
      label: isFreelancer ? "Completed Contracts" : "Completed Projects",
      value: completedProjects,
      icon: CheckCircle2,
      color: "text-emerald-600",
      background: "bg-emerald-50",
    },
    {
      label: isFreelancer ? "Overdue Contracts" : "Overdue Projects",
      value: overdueProjects.length,
      icon: AlertTriangle,
      color: "text-red-600",
      background: "bg-red-50",
    },
    ...(isFreelancer
      ? [{
          label: "Submitted Proposals",
          value: submittedProposals.length,
          icon: FileText,
          color: "text-purple-600",
          background: "bg-purple-50",
        }]
      : []),
  ];

  const healthLabel =
    trackedItems.length === 0
      ? "No Contract Data"
      : overdueProjects.length > 0
        ? "Needs Attention"
        : averageProgress >= 70
          ? "On Track"
          : "In Progress";

  const healthColor =
    trackedItems.length === 0
      ? "text-slate-600 bg-slate-50"
      : overdueProjects.length > 0
        ? "text-red-600 bg-red-50"
        : averageProgress >= 70
          ? "text-emerald-700 bg-emerald-50"
          : "text-orange-700 bg-orange-50";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
          Smart Project Insights
        </h2>
        <p className="text-sm text-[#888888] mt-1">
          A live overview of your projects, tasks, and deadlines.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {metricCards.map((card) => {
          const Icon = card.icon;

          return (
            <div
              key={card.label}
              className="bg-white border border-[#EAE2DC] rounded-2xl p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm text-[#777777]">
                  {card.label}
                </span>
                <div className={`p-2 rounded-xl ${card.background}`}>
                  <Icon className={`w-5 h-5 ${card.color}`} />
                </div>
              </div>
              <p className="text-3xl font-bold text-[#171717] mt-3">
                {card.value}
              </p>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-[#EAE2DC] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-[#171717]">Task Overview</h3>
            <ListTodo className="w-5 h-5 text-orange-500" />
          </div>

          <div className="space-y-4">
            {[
              { label: "Backlog", value: taskCounts.backlog, color: "bg-slate-400" },
              { label: "In Progress", value: taskCounts.progress, color: "bg-orange-500" },
              { label: "In Review", value: taskCounts.review, color: "bg-purple-500" },
              { label: "Completed", value: taskCounts.done, color: "bg-emerald-500" },
            ].map((item) => (
              <div key={item.label}>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-[#666666]">{item.label}</span>
                  <span className="font-semibold text-[#171717]">
                    {item.value}
                  </span>
                </div>
                <div className="h-2 bg-[#F3ECE7] rounded-full overflow-hidden">
                  <div
                    className={`h-full ${item.color} rounded-full`}
                    style={{
                      width: `${
                        tasks.length
                          ? (item.value / tasks.length) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="bg-white border border-[#EAE2DC] rounded-2xl p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-[#171717]">
              Overall Project Progress
            </h3>
            <TrendingUp className="w-5 h-5 text-orange-500" />
          </div>

          <div className="flex items-end gap-2">
            <span className="text-5xl font-bold text-[#171717]">
              {averageProgress}%
            </span>
            <span className="text-sm text-[#888888] mb-2">
              average completion
            </span>
          </div>

          <div className="h-3 bg-[#F3ECE7] rounded-full overflow-hidden mt-5">
            <div
              className="h-full bg-[#F36B21] rounded-full transition-all"
              style={{ width: `${averageProgress}%` }}
            />
          </div>

          <div className="flex items-center justify-between mt-5">
            <span className="text-sm text-[#777777]">Project health</span>
            <span className={`text-xs font-semibold px-3 py-1.5 rounded-full ${healthColor}`}>
              {healthLabel}
            </span>
          </div>

          <p className="text-xs text-[#999999] mt-3">
            Health is estimated from project deadlines and average completion.
          </p>
        </section>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-[#EAE2DC] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <CalendarDays className="w-5 h-5 text-orange-500" />
            <h3 className="font-bold text-[#171717]">
              {isFreelancer ? "Upcoming Contract Deadlines" : "Upcoming Deadlines"}
            </h3>
          </div>

          {upcomingProjects.length === 0 ? (
            <p className="text-sm text-[#999999] py-4">
              {isFreelancer
                ? "No upcoming contract deadlines."
                : "No upcoming project deadlines."}
            </p>
          ) : (
            <div className="space-y-3">
              {upcomingProjects.map((project) => (
                <div
                  key={project.id}
                  className="flex items-center justify-between gap-3 border-b border-[#F3ECE7] pb-3 last:border-0"
                >
                  <span className="text-sm font-medium text-[#444444] truncate">
                    {project.title}
                  </span>
                  <span className="text-xs text-orange-600 shrink-0">
                    {formatDate(project.deadline)}
                  </span>
                </div>
              ))}
            </div>
          )}

          {overdueProjects.length > 0 && (
            <div className="mt-4 p-3 rounded-xl bg-red-50 text-red-700 text-sm">
              {overdueProjects.length} {isFreelancer ? "contract(s)" : "project(s)"} have passed their deadlines.
            </div>
          )}
        </section>

        <section className="bg-white border border-[#EAE2DC] rounded-2xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <Clock3 className="w-5 h-5 text-orange-500" />
            <h3 className="font-bold text-[#171717]">Recent Activity</h3>
          </div>

          {recentActivity.length === 0 ? (
            <p className="text-sm text-[#999999] py-4">
              No recent activity dates are available.
            </p>
          ) : (
            <div className="space-y-3">
              {recentActivity.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 border-b border-[#F3ECE7] pb-3 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#444444] truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#999999]">{item.type}</p>
                  </div>
                  <span className="text-xs text-[#888888] shrink-0">
                    {formatDate(item.date)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
