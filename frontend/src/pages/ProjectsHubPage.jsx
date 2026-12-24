import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Layers,
  Activity,
  CheckCircle2,
  Plus,
  Calendar,
  Zap,
  ArrowRight,
  FolderKanban,
  Send,
  MessageSquare,
  Folder,
  Users,
  CreditCard,
  Settings,
  X,
  Check,
  Search,
  ShieldCheck,
  Clock,
  FileText,
  DollarSign,
  Download,
  UploadCloud,
  UserPlus,
  Paperclip,
  AlertCircle,
  Play,
  Pause,
  RotateCcw,
  Printer,
  ChevronRight,
  ChevronLeft,
  Briefcase,
  User,
  Wallet,
  ArrowUpRight,
  GripVertical,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import {
  fetchProjects,
  fetchTalents,
  createProject,
  fetchKanbanTasks,
  createKanbanTask,
  updateKanbanColumn,
  deleteKanbanTask,
  fetchContracts,
  fetchProposals,
  updateProposalStatus,
  logTimeSession,
  fetchWalletInfo,
  fetchMessages,
  markMessageThreadRead,
  sendMessage,
  fetchFiles,
  uploadFile,
  downloadFile,
  deleteFile,
  fetchTeam,
  inviteTeamMember,
  fetchPayments,
  releasePaymentEscrow,
  createDispute,
  fetchSettings,
  saveSettings,
  updateMyProfile,
  uploadProfilePhoto,
  getAuthToken,
  exportFinancialsCsv,
  updateContract,
  submitMilestoneSubmission,
  fetchMilestoneSubmissions,
  reviewMilestoneSubmission,
} from "../api/client";
import { avatarSrc, avatarStyleFromUrl, avatarUrl } from "../utils/avatar";
import SmartProjectInsights from "../components/SmartProjectInsights";
import ProductivityCenter from "../components/ProductivityCenter";
const FALLBACK_IMG =
  "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80";

function formatUsd(val, decimals = 2) {
  const num = Number(val);
  const safe = Number.isFinite(num) ? num : 0;
  return `$${safe.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function parseUsdAmount(val) {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  const parsed = parseFloat(String(val ?? "0").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatLedgerDate(dateStr) {
  if (!dateStr) return "Today";
  const normalized = dateStr.includes("T")
    ? dateStr
    : /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(dateStr)
      ? `${dateStr.replace(" ", "T")}Z`
      : dateStr;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
  });
}

function formatWalletMethodLabel(method) {
  const map = {
    stripe: "Stripe Instant Transfer",
    wire: "SWIFT Wire Transfer",
    escrow: "Escrow Settlement",
    paypal: "PayPal Instant Payout",
  };
  return map[String(method || "").toLowerCase()] || "Workverse Wallet";
}

function EmptyState({ icon: Icon, title, message }) {
  return (
    <div className="text-center py-14 px-6 rounded-3xl border border-dashed border-[#EAE2DC] bg-white">
      <div className="w-12 h-12 mx-auto mb-3 rounded-2xl bg-[#FFF3EC] text-[#F36B21] flex items-center justify-center">
        <Icon className="w-6 h-6" />
      </div>
      <h4 className="text-sm font-bold text-[#171717]">{title}</h4>
      <p className="text-xs text-[#777777] mt-1">{message}</p>
    </div>
  );
}

// Maps the tab requested by the app (initialTab) to the sidebar item for the current role
const CLIENT_NAV_IDS = [
  "projects",
  "insights",
  "productivity",
  "kanban",
  "proposals",
  "messages",
  "files",
  "team",
  "payments",
  "settings",
];

const FREELANCER_NAV_IDS = [
  "contracts",
  "insights",
  "productivity",
  "kanban",
  "my_proposals",
  "earnings",
  "messages",
  "files",
  "profile",
  "settings",
];

function resolveSidebarNav(initialTab, userRole) {
  const isFreelancer = userRole === "freelancer";
  const validIds = isFreelancer ? FREELANCER_NAV_IDS : CLIENT_NAV_IDS;
  const fallback = isFreelancer ? "contracts" : "projects";
  if (!initialTab || initialTab === "projects") return fallback;

  const roleTabMap = isFreelancer
    ? {
        proposals: "my_proposals",
        payments: "earnings",
        contracts: "contracts",
      }
    : {
        my_proposals: "proposals",
        earnings: "payments",
        contracts: "projects",
      };

  const resolved = roleTabMap[initialTab] || initialTab;
  return validIds.includes(resolved) ? resolved : fallback;
}

const KANBAN_COLUMNS = [
  {
    id: "backlog",
    title: "Backlog / Specs",
    accentColor: "bg-slate-400",
    badgeBg: "bg-slate-100 text-slate-700",
  },
  {
    id: "progress",
    title: "In Development",
    accentColor: "bg-[#F36B21]",
    badgeBg: "bg-amber-100 text-amber-800",
  },
  {
    id: "review",
    title: "Milestone Review",
    accentColor: "bg-purple-500",
    badgeBg: "bg-purple-100 text-purple-800",
  },
  {
    id: "done",
    title: "Approved & Released",
    accentColor: "bg-emerald-500",
    badgeBg: "bg-emerald-100 text-emerald-800",
  },
];

export default function ProjectsHubPage({
  setCurrentPage,
  initialTab = "projects",
  initialTabNonce = 0,
  userRole = "client",
  currentUser,
  setCurrentUser,
  setSelectedFreelancer,
}) {
  const [activeSidebarNav, setActiveSidebarNav] = useState(() =>
    resolveSidebarNav(initialTab, userRole),
  );

  // Re-sync the sidebar when the app asks for a different tab or the role changes.
  // (Done during render instead of in an effect, so it does not cause an extra render pass.)
  const navSyncKey = `${initialTab}|${initialTabNonce}|${userRole}`;
  const [prevNavSyncKey, setPrevNavSyncKey] = useState(navSyncKey);
  if (prevNavSyncKey !== navSyncKey) {
    setPrevNavSyncKey(navSyncKey);
    setActiveSidebarNav(resolveSidebarNav(initialTab, userRole));
  }

  // Freelancer Specific State
  const [contractsFilter, setContractsFilter] = useState("All");
  const [freelancerContracts, setFreelancerContracts] = useState([]);
  const [myProposalsList, setMyProposalsList] = useState([]);
  const [freelancerBalance, setFreelancerBalance] = useState(
    currentUser?.wallet_balance ?? 0,
  );
  const [escrowBalance, setEscrowBalance] = useState(
    currentUser?.escrow_balance ?? 0,
  );
  const [walletTransactions, setWalletTransactions] = useState([]);

  // Toast Notification State
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
const downloadTimerRef = useRef(null);
  const triggerToast = (title, message, type = "success") => {
    setToast({ title, message, type });
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 3500);
  };

  const [isExportingCsv, setIsExportingCsv] = useState(false);
  const handleExportFinancials = async () => {
    try {
      setIsExportingCsv(true);
      await exportFinancialsCsv();
      triggerToast(
        "Financial Ledger Exported",
        "Downloaded complete transaction statement in CSV format.",
      );
    } catch (err) {
      console.error("Export CSV error:", err);
      triggerToast(
        "Export Failed",
        "Could not generate CSV statement.",
        "error",
      );
    } finally {
      setIsExportingCsv(false);
    }
  };

  // Projects State
  const [projectStatusFilter, setProjectStatusFilter] = useState("All");

  const [projectList, setProjectList] = useState([]);

  // Project Overview Statistics
  const totalProjects = projectList.length;

  const inProgressCount = projectList.filter(
    (p) => p.status === "In Progress",
  ).length;

  const inReviewCount = projectList.filter(
    (p) => p.status === "In Review",
  ).length;

  const completedCount = projectList.filter(
    (p) => p.status === "Completed",
  ).length;

  const circumference = 251.2;

  const inProgressLength =
    totalProjects > 0 ? (inProgressCount / totalProjects) * circumference : 0;

  const inReviewLength =
    totalProjects > 0 ? (inReviewCount / totalProjects) * circumference : 0;

  const completedLength =
    totalProjects > 0 ? (completedCount / totalProjects) * circumference : 0;
  const [isNewProjectModalOpen, setIsNewProjectModalOpen] = useState(false);

  // New Project 3-Step Wizard State
  const [wizardStep, setWizardStep] = useState(1);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newBudget, setNewBudget] = useState("$1,500");
  const [newCategory, setNewCategory] = useState("Web Development");
  const [newDeadline, setNewDeadline] = useState("");
  const [m1Name, setM1Name] = useState("Discovery & Architecture");
  const [m1Pct, setM1Pct] = useState("30");
  const [m2Name, setM2Name] = useState("Core Feature Build");
  const [m2Pct, setM2Pct] = useState("50");
  const [m3Name, setM3Name] = useState("Testing & Deployment");
  const [m3Pct, setM3Pct] = useState("20");
  const milestoneTotal = Number(m1Pct) + Number(m2Pct) + Number(m3Pct);

  // Kanban Tasks State
  const [kanbanTasks, setKanbanTasks] = useState([]);
  const [isNewTaskModalOpen, setIsNewTaskModalOpen] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [newTaskCol, setNewTaskCol] = useState("backlog");
  const [newTaskPriority, setNewTaskPriority] = useState("Medium");
  const [newTaskEstimate, setNewTaskEstimate] = useState("4 hrs");
  const [newTaskProject, setNewTaskProject] = useState("");
  const [newTaskSubtasksList, setNewTaskSubtasksList] = useState([]);
  const [subtaskInput, setSubtaskInput] = useState("");
  const [newTaskAssigneeIndex, setNewTaskAssigneeIndex] = useState(0);
  const [kanbanSearch, setKanbanSearch] = useState("");
  const [kanbanPriorityFilter, setKanbanPriorityFilter] = useState("All");
  const [draggedTaskId, setDraggedTaskId] = useState(null);
  const [dragOverCol, setDragOverCol] = useState(null);
  const [dragOverTaskId, setDragOverTaskId] = useState(null);

  // Live Stopwatch Time Tracker State
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [isTimerRunning, setIsTimerRunning] = useState(false);
  const [hourlyRate, setHourlyRate] = useState(currentUser?.hourly_rate || 45);

  // Official Invoice Modal State
  const [activeInvoicePayment, setActiveInvoicePayment] = useState(null);
  const [releaseConfirmPayment, setReleaseConfirmPayment] = useState(null);
  const [generateReceiptOnRelease, setGenerateReceiptOnRelease] =
    useState(true);
  const [isReleasingMilestone, setIsReleasingMilestone] = useState(false);

  // Proposals State
  const [proposals, setProposals] = useState([]);
  const [proposalFilter, setProposalFilter] = useState("All");

  // Messages State
  const [messageThreads, setMessageThreads] = useState([]);
  const [activeThreadId, setActiveThreadId] = useState("thread-1");
  const [chatInputText, setChatInputText] = useState("");
  const [chatThreadSearch, setChatThreadSearch] = useState("");
  const chatScrollRef = useRef(null);

  // Files State
  const [filesList, setFilesList] = useState([]);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newFileProject, setNewFileProject] = useState("");
  const [newFileSize, setNewFileSize] = useState("");
  const [selectedUploadFile, setSelectedUploadFile] = useState(null);
  const [fileCategoryFilter, setFileCategoryFilter] = useState("All");
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [downloadSuccessToast, setDownloadSuccessToast] = useState(null);

  // Team State
  const [teamList, setTeamList] = useState([]);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("Senior Full Stack Engineer");
  const [inviteProject, setInviteProject] = useState("");

  // Payments State
  const [paymentsList, setPaymentsList] = useState([]);
  const [paymentFilter, setPaymentFilter] = useState("All");

  // Settings State
  const [workspaceName, setWorkspaceName] = useState(
    currentUser?.workspace_name || "Workverse Ventures",
  );
  const [billingEmail, setBillingEmail] = useState(
    currentUser?.billing_email || currentUser?.email || "",
  );
  const [isDisputeModalOpen, setIsDisputeModalOpen] = useState(false);
  const [disputeContract, setDisputeContract] = useState("");
  const [disputeReason, setDisputeReason] = useState(
    "Deliverable Specs Discrepancy",
  );
  const [disputeNotes, setDisputeNotes] = useState("");
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);

  // Contract Milestones Modal State
  const [selectedContractModal, setSelectedContractModal] = useState(null);
  const [isUpdatingContract, setIsUpdatingContract] = useState(false);
  const [milestoneSubmissions, setMilestoneSubmissions] = useState([]);
  const [milestoneDescription, setMilestoneDescription] = useState("");
  const [milestoneFileIds, setMilestoneFileIds] = useState([]);
  const [milestoneReviewComment, setMilestoneReviewComment] = useState("");
  const [isMilestoneLoading, setIsMilestoneLoading] = useState(false);
  const [isMilestoneSubmitting, setIsMilestoneSubmitting] = useState(false);

  const resetMilestoneModalState = useCallback((loading = false) => {
    setMilestoneDescription("");
    setMilestoneFileIds([]);
    setMilestoneReviewComment("");
    setMilestoneSubmissions([]);
    setIsMilestoneLoading(loading);
  }, []);

  const openContractModal = useCallback((contract) => {
    resetMilestoneModalState(true);
    setSelectedContractModal(contract);
  }, [resetMilestoneModalState]);

  const closeContractModal = useCallback(() => {
    resetMilestoneModalState();
    setSelectedContractModal(null);
  }, [resetMilestoneModalState]);

  useEffect(() => {
    if (!selectedContractModal?.id) return;
    let cancelled = false;
    // Keep the history view in a loading state for every contract change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIsMilestoneLoading(true);
    fetchMilestoneSubmissions(selectedContractModal.id, "current")
      .then((data) => {
        if (!cancelled) setMilestoneSubmissions(data.submissions || []);
      })
      .catch((err) => {
        if (!cancelled) triggerToast("Milestone History Unavailable", err.message || "Could not load submissions", "error");
      })
      .finally(() => {
        if (!cancelled) setIsMilestoneLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedContractModal?.id]);

  const handleUpdateContractProgress = async (
    contractId,
    newProgress,
    newStatus,
  ) => {
    try {
      setIsUpdatingContract(true);
      const updates = {};
      if (newProgress !== undefined) updates.progress = newProgress;
      if (newStatus !== undefined) updates.status = newStatus;
      const updated = await updateContract(contractId, updates);
      setFreelancerContracts((prev) =>
        prev.map((c) => (c.id === contractId ? { ...c, ...updated } : c)),
      );
      if (selectedContractModal?.id === contractId) {
        setSelectedContractModal((prev) => ({ ...prev, ...updated }));
      }
      triggerToast(
        "Contract Milestone Updated",
        `Progress set to ${updated.progress}% (${updated.status})`,
      );
    } catch (err) {
      console.error("Update contract failed:", err);
      triggerToast(
        "Update Failed",
        err.message || "Could not update contract milestone",
        "error",
      );
    } finally {
      setIsUpdatingContract(false);
    }
  };
  const [emailDigest, setEmailDigest] = useState(
    currentUser?.email_digest || "Daily",
  );
  const [settingsSuccess, setSettingsSuccess] = useState(false);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isLoggingTime, setIsLoggingTime] = useState(false);
  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [isInviting, setIsInviting] = useState(false);
  const [isCreatingTask, setIsCreatingTask] = useState(false);
  const [profileName, setProfileName] = useState(currentUser?.name || "");
  const [profileTitle, setProfileTitle] = useState(currentUser?.title || "");
  const [profileAvatar, setProfileAvatar] = useState(currentUser?.avatar || "");
  const [profilePhotoUploading, setProfilePhotoUploading] = useState(false);

  // Keep the editable avatar in sync when the signed-in user's avatar changes elsewhere.
  // (Done during render instead of in an effect, so it does not cause an extra render pass.)
  const [syncedUserAvatar, setSyncedUserAvatar] = useState(currentUser?.avatar);
  if (syncedUserAvatar !== currentUser?.avatar) {
    setSyncedUserAvatar(currentUser?.avatar);
    setProfileAvatar(currentUser?.avatar || "");
  }

  const selectedAvatarStyle = avatarStyleFromUrl(profileAvatar);
  const openMyPublicProfile = async () => {
    try {
      const talents = await fetchTalents();
      const ownProfile = talents.find(
        (talent) => talent.userId === currentUser?.id,
      );
      if (!ownProfile)
        throw new Error("Your public profile is not available yet.");
      setSelectedFreelancer?.(ownProfile);
      setCurrentPage?.("profile");
    } catch (error) {
      triggerToast("Profile unavailable", error.message, "error");
    }
  };
  const workspaceMembers =
    teamList.length > 0
      ? teamList.map((member) => ({
          name: member.name,
          role: member.role,
          avatar: member.avatar,
        }))
      : currentUser
        ? [
            {
              name: currentUser.name,
              role: currentUser.title || currentUser.role,
              avatar: currentUser.avatar,
            },
          ]
        : [];

  // ========================================================
  // LIVE BACKEND DATA HYDRATION (SQLite + Express API on port 5000)
  // ========================================================
  useEffect(() => {
    let isMounted = true;

    async function loadBackendData() {
      if (!getAuthToken()) return;
      try {
        const [
          projRes,
          kanbanRes,
          contractRes,
          propRes,
          msgRes,
          filesRes,
          teamRes,
          paymentsRes,
          walletRes,
          settingsRes,
        ] = await Promise.allSettled([
          fetchProjects({ scope: "mine" }),
          fetchKanbanTasks(),
          fetchContracts(),
          fetchProposals(),
          fetchMessages(),
          fetchFiles(),
          fetchTeam(),
          fetchPayments(),
          fetchWalletInfo(),
          fetchSettings(),
        ]);

        if (!isMounted) return;

        const failedLoads = [
          projRes,
          kanbanRes,
          contractRes,
          propRes,
          msgRes,
          filesRes,
          teamRes,
          paymentsRes,
          walletRes,
          settingsRes,
        ].filter((r) => r.status === "rejected").length;
        if (failedLoads > 0) {
          setToast({
            title: "Some data failed to load",
            message: `${failedLoads} section(s) could not be loaded. Try refreshing the page.`,
            type: "error",
          });
          clearTimeout(toastTimerRef.current);
          toastTimerRef.current = setTimeout(() => setToast(null), 3500);
        }

        if (projRes.status === "fulfilled" && Array.isArray(projRes.value)) {
          setProjectList(projRes.value);
          const firstTitle = projRes.value[0]?.title || "";
          setNewTaskProject((value) => value || firstTitle);
          setNewFileProject((value) => value || firstTitle);
          setInviteProject((value) => value || firstTitle);
          setDisputeContract((value) => value || firstTitle);
        }
        if (
          kanbanRes.status === "fulfilled" &&
          Array.isArray(kanbanRes.value)
        ) {
          setKanbanTasks(kanbanRes.value);
        }
        if (
          contractRes.status === "fulfilled" &&
          Array.isArray(contractRes.value)
        ) {
          setFreelancerContracts(contractRes.value);
          setDisputeContract(
            (value) => value || contractRes.value[0]?.title || "",
          );
        }
        if (propRes.status === "fulfilled" && Array.isArray(propRes.value)) {
          setProposals(propRes.value);
          setMyProposalsList(propRes.value);
        }
        if (msgRes.status === "fulfilled" && Array.isArray(msgRes.value)) {
          setMessageThreads(msgRes.value);
          if (msgRes.value.length > 0) {
            // Keep the current thread if it still exists, otherwise open the first one
            setActiveThreadId((current) =>
              msgRes.value.some((t) => t.id === current)
                ? current
                : msgRes.value[0].id,
            );
          }
        }
        if (filesRes.status === "fulfilled" && Array.isArray(filesRes.value)) {
          setFilesList(filesRes.value);
        }
        if (teamRes.status === "fulfilled" && Array.isArray(teamRes.value)) {
          setTeamList(teamRes.value);
        }
        if (
          paymentsRes.status === "fulfilled" &&
          Array.isArray(paymentsRes.value)
        ) {
          setPaymentsList(paymentsRes.value);
        }
        if (walletRes.status === "fulfilled" && walletRes.value) {
          if (typeof walletRes.value.walletBalance === "number") {
            setFreelancerBalance(walletRes.value.walletBalance);
          }
          if (typeof walletRes.value.escrowBalance === "number") {
            setEscrowBalance(walletRes.value.escrowBalance);
          }
          if (Array.isArray(walletRes.value.transactions)) {
            setWalletTransactions(walletRes.value.transactions);
          }
        }
        if (settingsRes.status === "fulfilled" && settingsRes.value) {
          const s = settingsRes.value;
          if (s.workspaceName) setWorkspaceName(s.workspaceName);
          if (s.billingEmail) setBillingEmail(s.billingEmail);
          if (s.emailDigest) setEmailDigest(s.emailDigest);
        }
      } catch (err) {
        console.error("Failed to load live backend data:", err);
      }
    }

    loadBackendData();

    return () => {
      isMounted = false;
    };
  }, [userRole]);

  // Stopwatch: tick once per second while the timer is running
  const timerStartRef = useRef(0);
  const timerBaseRef = useRef(0);

  useEffect(() => {
    if (!isTimerRunning) return undefined;
    timerStartRef.current = Date.now();
    timerBaseRef.current = timerSeconds;
    const interval = setInterval(() => {
      setTimerSeconds(
        timerBaseRef.current +
          Math.floor((Date.now() - timerStartRef.current) / 1000),
      );
    }, 500);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTimerRunning]);

  // Clear the toast timer when leaving the page
  useEffect(() => () => clearTimeout(toastTimerRef.current), []);

  // Close any open modal with the Escape key
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      setIsNewProjectModalOpen(false);
      setWizardStep(1);
      setIsUploadModalOpen(false);
      setIsInviteModalOpen(false);
      setIsNewTaskModalOpen(false);
      setIsDisputeModalOpen(false);
      setReleaseConfirmPayment(null);
      setActiveInvoicePayment(null);
      closeContractModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeContractModal]);

  const formatTimer = (sec) => {
    const hrs = Math.floor(sec / 3600);
    const mins = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  // Move or Reorder Kanban Card across/within columns (Optimistic UI + API Sync)
  const moveTaskToColumn = async (taskId, targetColId, beforeTaskId = null) => {
    const currentTask = kanbanTasks.find((t) => t.id === taskId);
    if (!currentTask) return;

    const columnChanged = currentTask.column !== targetColId;

    setKanbanTasks((prev) => {
      const moving = prev.find((t) => t.id === taskId);
      if (!moving) return prev;
      const updated = { ...moving, column: targetColId };
      const remaining = prev.filter((t) => t.id !== taskId);

      if (beforeTaskId && beforeTaskId !== taskId) {
        const insertIdx = remaining.findIndex((t) => t.id === beforeTaskId);
        if (insertIdx !== -1) {
          const nextList = [...remaining];
          nextList.splice(insertIdx, 0, updated);
          return nextList;
        }
      }
      return [...remaining, updated];
    });

    if (!columnChanged) return;

    const targetLabel =
      KANBAN_COLUMNS.find((c) => c.id === targetColId)?.title ||
      targetColId.toUpperCase();
    triggerToast(
      "Deliverable Moved",
      `Moved "${currentTask.title}" to ${targetLabel}`,
    );

    try {
      await updateKanbanColumn(taskId, targetColId);
    } catch (err) {
      console.error("Failed to persist task column move:", err);
      setKanbanTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, column: currentTask.column } : t,
        ),
      );
      triggerToast(
        "Sync Error",
        "Could not persist task move. Reverted.",
        "error",
      );
    }
  };

  const refreshMilestoneSubmissions = async () => {
    if (!selectedContractModal?.id) return;
    const data = await fetchMilestoneSubmissions(selectedContractModal.id, "current");
    setMilestoneSubmissions(data.submissions || []);
  };

  const handleSubmitMilestone = async () => {
    if (!selectedContractModal?.id) return;
    if (!milestoneDescription.trim()) {
      triggerToast("Description Required", "Describe the work included in this submission.", "error");
      return;
    }
    try {
      setIsMilestoneSubmitting(true);
      await submitMilestoneSubmission(selectedContractModal.id, "current", {
        description: milestoneDescription,
        fileIds: milestoneFileIds,
      });
      setMilestoneDescription("");
      setMilestoneFileIds([]);
    await refreshMilestoneSubmissions().catch((err) =>
  console.error("Milestone refresh failed:", err),
);
      triggerToast("Milestone Submitted", "Your deliverable is awaiting client review.");
    } catch (err) {
      triggerToast("Submission Failed", err.message || "Could not submit milestone", "error");
    } finally {
      setIsMilestoneSubmitting(false);
    }
  };

  const handleReviewMilestone = async (submissionId, decision) => {
    if (decision === "Revision Requested" && milestoneReviewComment.trim().length < 3) {
      triggerToast("Revision Comment Required", "Explain what must change before resubmission.", "error");
      return;
    }
    if (decision === "Approved" && !window.confirm("Approve this milestone submission?")) return;
    try {
      setIsMilestoneSubmitting(true);
      await reviewMilestoneSubmission(submissionId, {
        decision,
        comment: milestoneReviewComment,
      });
      setMilestoneReviewComment("");
      await refreshMilestoneSubmissions().catch((err) =>
  console.error("Milestone refresh failed:", err),
);
      triggerToast(decision === "Approved" ? "Milestone Approved" : "Revision Requested",
        decision === "Approved" ? "The submission was approved. Escrow remains unchanged." : "Revision instructions were sent to the freelancer.");
    } catch (err) {
      triggerToast("Review Failed", err.message || "Could not review submission", "error");
    } finally {
      setIsMilestoneSubmitting(false);
    }
  };

  // Button-based Prev / Next fallback
  const moveTask = (taskId, direction) => {
    const cols = KANBAN_COLUMNS.map((c) => c.id);
    const currentTask = kanbanTasks.find((t) => t.id === taskId);
    if (!currentTask) return;

    const currentIndex = cols.indexOf(currentTask.column);
    const nextIndex =
      direction === "next" ? currentIndex + 1 : currentIndex - 1;
    if (nextIndex < 0 || nextIndex >= cols.length) return;
    moveTaskToColumn(taskId, cols[nextIndex]);
  };

  // Kanban HTML5 Drag & Drop Handlers
  const handleCardDragStart = (e, taskId) => {
    setDraggedTaskId(taskId);
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", taskId);
    }
  };

  const handleCardDragEnd = () => {
    setDraggedTaskId(null);
    setDragOverCol(null);
    setDragOverTaskId(null);
  };

  const handleColumnDragOver = (e, colId, targetTaskId = null) => {
    e.preventDefault();
    if (targetTaskId !== null) e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
    if (dragOverCol !== colId) setDragOverCol(colId);
    if (dragOverTaskId !== targetTaskId) setDragOverTaskId(targetTaskId);
  };

  const handleColumnDragLeave = (e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      setDragOverCol(null);
      setDragOverTaskId(null);
    }
  };

  const handleDropTarget = (e, targetColId, beforeTaskId = null) => {
    e.preventDefault();
    e.stopPropagation();
    const taskId = e.dataTransfer?.getData("text/plain") || draggedTaskId;
    setDraggedTaskId(null);
    setDragOverCol(null);
    setDragOverTaskId(null);
    if (taskId) {
      moveTaskToColumn(taskId, targetColId, beforeTaskId);
    }
  };

  // Create Kanban Card (API Sync)
  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (isCreatingTask) return;
    if (newTaskTitle.trim()) {
      const chosenMember = workspaceMembers[newTaskAssigneeIndex] ||
        workspaceMembers[0] || {
          name: currentUser?.name || "Unassigned",
          role: currentUser?.title || currentUser?.role || "Contributor",
          avatar: currentUser?.avatar || "",
        };
      const subtasksSummary =
        newTaskSubtasksList.length > 0
          ? `0/${newTaskSubtasksList.length} items`
          : "";

      const taskPayload = {
        title: newTaskTitle.trim(),
        project: newTaskProject || projectList[0]?.title || "",
        projectId: projectList.find(
          (project) =>
            project.title === (newTaskProject || projectList[0]?.title),
        )?.id,
        column: newTaskCol,
        priority: newTaskPriority,
        estimate: newTaskEstimate || "4 hrs",
        subtasks: subtasksSummary,
        assigneeName: chosenMember.name,
        assigneeRole: chosenMember.role,
        assignee: chosenMember.avatar,
      };

      try {
        setIsCreatingTask(true);
        const res = await createKanbanTask(taskPayload);
        const task = res.task;
        if (!task) throw new Error("The server did not return the saved task.");
        setKanbanTasks((prev) => [task, ...prev]);
        setIsNewTaskModalOpen(false);
        setNewTaskTitle("");
        setNewTaskSubtasksList([]);
        setSubtaskInput("");
        triggerToast("Task Created", `Added "${task.title}" to Kanban board`);
      } catch (err) {
        console.error("Failed to create task on backend:", err);
        triggerToast(
          "Task Not Saved",
          err.message || "Could not create the task.",
          "error",
        );
      } finally {
        setIsCreatingTask(false);
      }
    }
  };

  // Handle Create New Project (API Sync + Validation)
  const handleCreateProject = async (e) => {
    e.preventDefault();
    if (isCreatingProject) return;

    const budgetValue = Number(String(newBudget).replace(/[$,]/g, ""));
    if (!newTitle.trim()) {
      triggerToast("Validation Error", "Please enter a project title.");
      return;
    }
    if (!Number.isFinite(budgetValue) || budgetValue <= 0) {
      triggerToast("Invalid Budget", "Please enter a valid project budget.");
      return;
    }
    if (milestoneTotal !== 100) {
      triggerToast(
        "Milestones Must Total 100%",
        `Your milestones add up to ${milestoneTotal}%.`,
        "error",
      );
      return;
    }

    if (newTitle.trim()) {
      const projPayload = {
        title: newTitle.trim(),
        category: newCategory,
        description:
          newDesc || "Custom freelance milestone deliverables and engineering.",
        budget: newBudget,
        budgetType: "Fixed Price",
        duration: "2 - 3 Weeks",
        skills: ["React", "Next.js", "Tailwind"],
        deadline: newDeadline.trim(),
        milestones: [
          { name: m1Name, percent: Number(m1Pct) },
          { name: m2Name, percent: Number(m2Pct) },
          { name: m3Name, percent: Number(m3Pct) },
        ],
      };

      try {
        setIsCreatingProject(true);
        const res = await createProject(projPayload);
        const createdProj = res.project;
        if (!createdProj)
          throw new Error("The server did not return the saved project.");
        setProjectList((prev) => [createdProj, ...prev]);
        setIsNewProjectModalOpen(false);
        setNewTitle("");
        setNewDesc("");
        setNewDeadline("");
        setWizardStep(1);
        triggerToast(
          "Project Created",
          `Published "${createdProj.title}" to workspace!`,
        );
      } catch (err) {
        console.error("Failed to create project on backend:", err);
        triggerToast(
          "Project Not Saved",
          err.message || "Could not publish the project.",
          "error",
        );
      } finally {
        setIsCreatingProject(false);
      }
    }
  };

  // Handle Log Milestone Time (API Sync)
  const handleLogMilestoneTime = async () => {
    if (isLoggingTime) return;
    if (timerSeconds < 1) {
      triggerToast(
        "Nothing to Log",
        "Start the stopwatch first, then log your session.",
        "error",
      );
      return;
    }

    const activeContract = freelancerContracts.find(
      (contract) => contract.status === "In Progress",
    );
    if (!activeContract) {
      triggerToast(
        "No Active Contract",
        "Time can only be logged against an active contract.",
        "error",
      );
      return;
    }

    const hrs = (timerSeconds / 3600).toFixed(2);
    const earned = ((timerSeconds / 3600) * hourlyRate).toFixed(2);

    setIsLoggingTime(true);
    try {
      const res = await logTimeSession({
        seconds: timerSeconds,
        project_title: activeContract.title,
        hourly_rate: hourlyRate,
        formatted_time: formatTimer(timerSeconds),
      });

      // Sessions stay pending until the client approves them, so only trust the server's balance.
      if (typeof res?.newWalletBalance === "number") {
        setFreelancerBalance(res.newWalletBalance);
      }
      fetchWalletInfo()
        .then((w) => {
          if (typeof w?.walletBalance === "number") {
            setFreelancerBalance(w.walletBalance);
          }
          if (Array.isArray(w?.transactions))
            setWalletTransactions(w.transactions);
        })
        .catch(() => {});

      triggerToast(
        "Session Submitted",
        `${hrs} hrs ($${Number(res?.amountEarned ?? earned).toFixed(2)}) recorded, pending client approval. Wallet balance is unchanged.`,
      );
      setTimerSeconds(0);
      setIsTimerRunning(false);
    } catch (err) {
      console.error("Failed to log session:", err);
      triggerToast(
        "Log Error",
        err.message || "Could not log time session.",
        "error",
      );
    } finally {
      setIsLoggingTime(false);
    }
  };

  // Delete Kanban Task (API Sync)
 const handleDeleteTask = async (taskId, title) => {
  if (!window.confirm(`Delete task "${title}"?`)) return;
  try {
      await deleteKanbanTask(taskId);
      setKanbanTasks((prev) => prev.filter((t) => t.id !== taskId));
      triggerToast(
        "Deliverable Removed",
        `Removed "${title}" from sprint board.`,
      );
    } catch (err) {
      console.error("Failed to delete task:", err);
      triggerToast(
        "Delete Failed",
        err.message || "Could not remove the task.",
        "error",
      );
    }
  };

  // Handle Proposals Status Action (API Sync)
 const proposalUpdateRef = useRef(new Set());
const handleUpdateProposalStatus = async (id, newStatus) => {
  if (proposalUpdateRef.current.has(id)) return;
  proposalUpdateRef.current.add(id);
  try {
      const result = await updateProposalStatus(id, newStatus);
      const updated = result?.proposal;
      setProposals((prev) =>
        prev.map((prop) =>
          prop.id === id ? updated || { ...prop, status: newStatus } : prop,
        ),
      );
      setMyProposalsList((prev) =>
        prev.map((prop) =>
          prop.id === id ? updated || { ...prop, status: newStatus } : prop,
        ),
      );
      if (newStatus === "Accepted") {
        const updatedContracts = await fetchContracts().catch((err) => {
  console.error("Contract refresh failed:", err);
  return null;
});
        if (Array.isArray(updatedContracts))
          setFreelancerContracts(updatedContracts);
      }
      triggerToast("Proposal Updated", `Proposal marked as ${newStatus}`);
    } catch (err) {
      console.error("Failed to update proposal status:", err);
      triggerToast(
        "Proposal Not Updated",
              err.message || "Could not update proposal.",
      "error",
    );
  } finally {
    proposalUpdateRef.current.delete(id);
  }
};

  // Handle Send Chat Message (API Sync)
  // Called from the form (event only) and from the quick-reply chips (event is null, text is passed in)
  const chatSendingRef = useRef(false);
  const handleSendChatMessage = async (e, quickText) => {
    if (e && typeof e.preventDefault === "function") e.preventDefault();
    const text = (quickText ?? chatInputText).trim();
    if (!text) return;
    if (messageThreads.length === 0) {
      triggerToast(
        "No Conversation",
        "Open a conversation before sending a message.",
        "error",
      );
      return;
    }

      if (chatSendingRef.current) return;
  chatSendingRef.current = true;

  try {
    const response = await sendMessage({
        thread_id: activeThreadId,
        text,
        project: activeThread?.project || "General Collaboration",
      });
      const savedMessage = {
        ...(response?.message || {}),
        sender: "you",
        text,
      };
      setMessageThreads((prev) =>
        prev.map((thread) =>
          thread.id === activeThreadId
            ? {
                ...thread,
                lastMessage: text,
                time: savedMessage.time || "Just now",
                messages: [...(thread.messages || []), savedMessage],
              }
            : thread,
        ),
      );
      if (quickText === undefined) {
  setChatInputText((current) => (current.trim() === text ? "" : current));
}
    } catch (err) {
      console.error("Failed to send message:", err);
      triggerToast(
        "Message Not Sent",
             err.message || "Could not send the message.",
      "error",
    );
  } finally {
    chatSendingRef.current = false;
  }
};

  // Handle Upload File (API Sync)
  const uploadProjectOptions =
    projectList.length > 0 ? projectList : freelancerContracts;
  const handleUploadFileSubmit = async (e) => {
    e.preventDefault();
    if (isUploadingFile) return;
    if (!selectedUploadFile) {
      triggerToast(
        "Choose a File",
        "Select a real file before uploading.",
        "error",
      );
      return;
    }
    if (newFileName.trim()) {
      const name = newFileName.trim();
      try {
        const projectTitle =
          newFileProject || uploadProjectOptions[0]?.title || "";
        const selectedProject = projectList.find(
          (project) => project.title === projectTitle,
        );
        setIsUploadingFile(true);
        const res = await uploadFile({
          file: selectedUploadFile,
          name,
          size: newFileSize || "Unknown",
          project: projectTitle,
          projectId: selectedProject?.id,
        });
        const savedFile = res?.file || {
          id: `f-${crypto.randomUUID()}`,
          name,
          size: newFileSize || "Unknown",
          type: name.endsWith(".pdf")
            ? "pdf"
            : name.endsWith(".fig")
              ? "figma"
              : "archive",
          uploaded_by: currentUser?.name || "You",
          date: "Today",
          project: projectTitle,
        };
        setFilesList((prev) => [savedFile, ...prev]);
        setIsUploadModalOpen(false);
        setNewFileName("");
        setSelectedUploadFile(null);
        triggerToast(
          "File Uploaded",
          `Uploaded "${name}" to project repository.`,
        );
      } catch (err) {
        console.error("Failed to upload file:", err);
        triggerToast(
          "Upload Error",
          err.message || "Could not save file.",
          "error",
        );
      } finally {
        setIsUploadingFile(false);
      }
    }
  };

  const handleDownloadStoredFile = async (file) => {
    try {
      await downloadFile(file.id, file.name);
      setDownloadSuccessToast(file.name);
      clearTimeout(downloadTimerRef.current);
downloadTimerRef.current = setTimeout(() => setDownloadSuccessToast(null), 3000);
    } catch (err) {
      triggerToast(
        "Download Failed",
        err.message || "Could not download this file.",
        "error",
      );
    }
  };

  // Handle Delete File (API Sync)
  const handleDeleteFile = async (fileId, fileName) => {
  if (!window.confirm(`Delete "${fileName}"?`)) return;
  try {
      await deleteFile(fileId);
      setFilesList((prev) => prev.filter((f) => f.id !== fileId));
      triggerToast("File Deleted", `Removed "${fileName}" from repository.`);
    } catch (err) {
      console.error("Failed to delete file:", err);
      triggerToast(
        "Delete Failed",
        err.message || "Could not delete the file.",
        "error",
      );
    }
  };

  // Real File Download Trigger (generates downloadable receipt/bundle)
  const handleSimulateDownload = (fileName, summaryText) => {
    let url;
    let link;
    try {
      const content =
        summaryText ||
        `Workverse Deliverable\nFile: ${fileName}\nExported: ${new Date().toISOString()}\nWorkspace: ${workspaceName}\nStatus: Exported from demo workspace\n`;
      const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
      url = URL.createObjectURL(blob);
      link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      setDownloadSuccessToast(fileName);
      clearTimeout(downloadTimerRef.current);
      downloadTimerRef.current = setTimeout(() => setDownloadSuccessToast(null), 3000);
      return true;
    } catch (error) {
      triggerToast(
        "Download Failed",
        error?.message || "Could not prepare the demo record.",
        "error",
      );
      return false;
    } finally {
      if (link?.isConnected) link.remove();
      if (url) URL.revokeObjectURL(url);
    }
  };

  // Handle Invite Contributor (API Sync)
  const handleInviteSubmit = async (e) => {
    e.preventDefault();
    if (isInviting) return;
    if (inviteEmail.trim()) {
      const email = inviteEmail.trim();
      try {
        setIsInviting(true);
        const selectedProject = projectList.find(
          (project) => project.title === inviteProject,
        );
        const res = await inviteTeamMember({
          email,
          role: inviteRole,
          project: inviteProject,
          projectId: selectedProject?.id,
        });
        const newMember = res?.member || {
          id: `tm-${crypto.randomUUID()}`,
          name: email.split("@")[0],
          role: inviteRole,
          project: inviteProject,
          status: "Active",
          hourly: "$40/hr",
          avatar: FALLBACK_IMG,
          permission: "Editor",
        };
        setTeamList((prev) => [newMember, ...prev]);
        setIsInviteModalOpen(false);
        setInviteEmail("");
        triggerToast("Invitation Sent", `Added ${email} to ${inviteProject}`);
      } catch (err) {
        console.error("Failed to invite member:", err);
        triggerToast(
          "Invite Error",
          err.message || "Unable to invite member.",
          "error",
        );
      } finally {
        setIsInviting(false);
      }
    }
  };

  // Handle Release Escrow (API Sync)
  const handleReleaseEscrow = async (paymentId) => {
    try {
      const res = await releasePaymentEscrow(paymentId);
      setPaymentsList((prev) =>
        prev.map((p) =>
          p.id === paymentId ? { ...p, status: "Released" } : p,
        ),
      );
      triggerToast(
        "Escrow Payment Released",
        res.message || "Demo release recorded. No funds were moved.",
      );
      return true;
    } catch (err) {
      console.error("Failed to release escrow:", err);
      triggerToast(
        "Release Notice",
        err.message || "Unable to release escrow.",
        "error",
      );
      return false;
    }
  };

  // Handle Save Settings (API Sync)
  const handleProfilePhotoSelected = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setProfilePhotoUploading(true);
    try {
      const result = await uploadProfilePhoto(file);
      setProfileAvatar(result.user.avatar);
      if (setCurrentUser) setCurrentUser(result.user);
      triggerToast(
        "Photo Updated",
        "Your profile photo is saved and visible across Workverse.",
      );
    } catch (err) {
      triggerToast(
        "Photo Upload Failed",
        err.message || "Could not upload the photo.",
        "error",
      );
    } finally {
      setProfilePhotoUploading(false);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    if (profilePhotoUploading || isSavingSettings) return;
    setIsSavingSettings(true);
    try {
      const [, profileResult] = await Promise.all([
        saveSettings({
          workspaceName,
          billingEmail,
          emailDigest,
        }),
        updateMyProfile({
          name: profileName,
          title: profileTitle,
          avatar: profileAvatar,
          ...(userRole === "freelancer" ? { hourlyRate } : {}),
        }),
      ]);
      if (setCurrentUser) {
        setCurrentUser(profileResult?.user || currentUser);
      }
      setSettingsSuccess(true);
      triggerToast(
        "Settings Saved",
        "Workspace preferences persisted to database.",
      );
      setTimeout(() => setSettingsSuccess(false), 3000);
    } catch (err) {
      console.error("Failed to save settings:", err);
      triggerToast(
        "Save Failed",
        err.message || "Unable to save settings.",
        "error",
      );
    } finally {
      setIsSavingSettings(false);
    }
  };

  // Dispute options: prefer contracts, fall back to projects
  const disputeOptions =
    freelancerContracts.length > 0 ? freelancerContracts : projectList;
  const selectedDisputeTitle = disputeOptions.some(
    (o) => o.title === disputeContract,
  )
    ? disputeContract
    : disputeOptions[0]?.title || "";

  const handleSubmitDispute = async (e) => {
    e.preventDefault();
    if (isSubmittingDispute) return;

    const contract = freelancerContracts.find(
      (item) => item.title === selectedDisputeTitle,
    );
    const project = projectList.find(
      (item) => item.title === selectedDisputeTitle,
    );
    if (!contract && !project) {
      triggerToast(
        "Select a Contract",
        "Choose the contract or project this claim is about.",
        "error",
      );
      return;
    }

    setIsSubmittingDispute(true);
    try {
      await createDispute({
        contractId: contract?.id,
        projectId: project?.id,
        contractTitle: selectedDisputeTitle,
        reason: disputeReason,
        notes: disputeNotes,
      });
      setIsDisputeModalOpen(false);
      setDisputeNotes("");
      triggerToast(
        "Mediation Claim Opened",
        "Your claim was saved in this demo workspace.",
      );
    } catch (err) {
      console.error("Failed to submit dispute:", err);
      triggerToast(
        "Claim Not Submitted",
        err.message || "Unable to open this dispute.",
        "error",
      );
    } finally {
      setIsSubmittingDispute(false);
    }
  };

  // Filter project cards
  const displayedProjects = projectList.filter((p) => {
    const matchesFilter =
      projectStatusFilter === "All" ||
      (projectStatusFilter === "Active" && p.status === "In Progress") ||
      (projectStatusFilter === "Review" && p.status === "In Review") ||
      (projectStatusFilter === "Completed" && p.status === "Completed");

    return matchesFilter;
  });

  // Filter proposals
  const displayedProposals = proposals.filter((prop) => {
    if (proposalFilter === "All") return true;
    return prop.status === proposalFilter;
  });

  // Filter payments
  const displayedPayments = paymentsList.filter((pay) => {
    if (paymentFilter === "All") return true;
    return pay.status === paymentFilter;
  });

  const activeThread = messageThreads.find((t) => t.id === activeThreadId) ||
    messageThreads[0] || {
      id: "loading",
      user: {
        name: "Workspace Chat",
        role: "",
        avatar: FALLBACK_IMG,
        online: true,
      },
      project: "Collaboration",
      messages: [],
    };

  const activeUnread = messageThreads.find((thread) => thread.id === activeThreadId)?.unread || 0;
  useEffect(() => {
    if (activeSidebarNav !== "messages" || !activeThreadId || activeUnread === 0) return;
    let mounted = true;
    markMessageThreadRead(activeThreadId).then(() => {
      if (mounted) setMessageThreads((threads) => threads.map((thread) =>
        thread.id === activeThreadId ? { ...thread, unread: 0 } : thread));
    }).catch(() => {});
    return () => { mounted = false; };
  }, [activeSidebarNav, activeThreadId, activeUnread]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [activeThread.messages?.length, activeThreadId, activeSidebarNav]);

  // Live financial & escrow aggregations (never hardcoded)
  const totalWithdrawnAmount = walletTransactions
    .filter((wt) => wt.type === "withdrawal")
    .reduce((sum, wt) => sum + parseUsdAmount(wt.amount), 0);

  const freelancerTotalEarnings =
    freelancerBalance + escrowBalance + totalWithdrawnAmount;

  const pendingClearanceTotal = paymentsList
    .filter((p) => p.status === "Pending Approval")
    .reduce((sum, p) => sum + parseUsdAmount(p.amount), 0);
  const pendingClearanceCount = paymentsList.filter(
    (p) => p.status === "Pending Approval",
  ).length;

  const clientEscrowHolding = paymentsList
    .filter((p) => p.status === "In Escrow")
    .reduce((sum, p) => sum + parseUsdAmount(p.amount), 0);

  const clientReleasedTotal = paymentsList
    .filter((p) => p.status === "Released")
    .reduce((sum, p) => sum + parseUsdAmount(p.amount), 0);
  const clientReleasedCount = paymentsList.filter(
    (p) => p.status === "Released",
  ).length;


  const projectCompletionRate =
    totalProjects > 0 ? Math.round((completedCount / totalProjects) * 100) : 0;
  const acceptedProposal = proposals.find(
    (proposal) => proposal.status === "Accepted",
  );
  const activeTimerContract = freelancerContracts.find(
    (c) => c.status === "In Progress",
  );
  const activeContractorName =
    acceptedProposal?.candidate?.name ||
    acceptedProposal?.candidate_name ||
    teamList[0]?.name ||
    "Unassigned";
  const freelancerReputationLabel =
    currentUser?.reviews_count > 0
      ? `${Number(currentUser.rating || 0).toFixed(1)} rating`
      : "New member";

  const donutCircumference = 251.33;
  const donutTotal = Math.max(0, freelancerBalance + escrowBalance);
  const availableArc =
    donutTotal > 0 ? (freelancerBalance / donutTotal) * donutCircumference : 0;
  const escrowArc =
    donutTotal > 0 ? (escrowBalance / donutTotal) * donutCircumference : 0;
  const milestoneProjectTitle = String(
    selectedContractModal?.projectDetails?.title || selectedContractModal?.title || "",
  ).trim();
  const milestoneProjectId =
    selectedContractModal?.project_id ||
    projectList.find(
      (project) =>
        project.title?.trim().toLowerCase() === milestoneProjectTitle.toLowerCase(),
    )?.id;
  const milestoneProjectFiles = filesList.filter((file) => (
    milestoneProjectId
      ? String(file.project_id || "") === String(milestoneProjectId)
      : String(file.project || "").trim().toLowerCase() === milestoneProjectTitle.toLowerCase()
  ));

  return (
    <div className="w-full min-h-screen bg-[#FFF9F5] text-[#171717] pb-24 relative overflow-x-clip">
      {/* ========================================================
          HERO BANNER: UNBOXED 3D ARCHITECTURAL PAVILION BACKGROUND
          & OPEN-AIR TELEMETRY CARDS
      ======================================================== */}
      <section className="relative overflow-hidden pt-8 pb-14 sm:pb-20 border-b border-[#F3ECE7]">
        {/* Seamless 3D Architectural Pavilion Background Canvas */}
        <div className="absolute right-0 top-0 bottom-0 w-full lg:w-[58%] xl:w-[55%] pointer-events-none select-none overflow-hidden z-0">
          <img
            src="/images/projects-hub-bg.jpg"
            alt="Workverse Architectural Workspace Pavilion"
            className="w-full h-full object-cover object-center mix-blend-multiply opacity-80 transition-opacity duration-700"
            style={{
              maskImage:
                "linear-gradient(to right, transparent 0%, transparent 12%, rgba(0,0,0,0.3) 25%, rgba(0,0,0,0.85) 45%, black 100%), linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.6) 10%, black 25%, black 75%, rgba(0,0,0,0.4) 90%, transparent 100%)",
              WebkitMaskImage:
                "linear-gradient(to right, transparent 0%, transparent 12%, rgba(0,0,0,0.3) 25%, rgba(0,0,0,0.85) 45%, black 100%), linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.6) 10%, black 25%, black 75%, rgba(0,0,0,0.4) 90%, transparent 100%)",
              maskComposite: "intersect",
              WebkitMaskComposite: "source-in",
            }}
          />

          {/* Smooth Multi-Directional Gradient Shields into #FFF9F5 */}
          <div className="absolute inset-y-0 left-0 w-48 sm:w-64 bg-gradient-to-r from-[#FFF9F5] via-[#FFF9F5]/85 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#FFF9F5] via-[#FFF9F5]/80 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#FFF9F5] via-[#FFF9F5]/70 to-transparent pointer-events-none" />

          {/* Ambient Warm Lighting Orbs */}
          <div className="absolute top-1/4 right-1/4 w-80 h-80 bg-[#F36B21]/12 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute bottom-10 right-12 w-96 h-96 bg-[#FB923C]/10 rounded-full blur-3xl pointer-events-none" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Hero Content */}
            <div className="lg:col-span-7 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 backdrop-blur-md border border-[#FCE2D3] shadow-xs">
                <span className="w-2 h-2 rounded-full bg-[#F36B21] animate-pulse" />
                <span className="text-xs sm:text-sm font-semibold tracking-wide text-[#171717]">
                  {userRole === "client"
                    ? "Client & Hiring Management Hub"
                    : "Freelancer Delivery & Earnings Hub"}
                </span>
              </div>

              <h1 className="font-editorial text-4xl sm:text-6xl lg:text-[66px] leading-[1.06] tracking-tight text-[#171717]">
                {userRole === "client" ? (
                  <>
                    Client Projects{" "}
                    <span className="text-[#F36B21] italic font-serif">
                      Hub.
                    </span>
                  </>
                ) : (
                  <>
                    Freelancer{" "}
                    <span className="text-[#F36B21] italic font-serif">
                      Workspace.
                    </span>
                  </>
                )}
              </h1>

              <p className="text-base sm:text-lg text-[#666666] max-w-xl font-normal leading-relaxed">
                {userRole === "client"
                  ? "Commission projects, review proposals, manage contractors, and track demo milestone releases."
                  : "Track client contracts, log work, deliver milestones, and review your demo earnings ledger."}
              </p>

              {/* Stat Counters Row */}
              <div className="flex flex-wrap items-center gap-4 sm:gap-6 pt-2">
                {userRole === "client" ? (
                  <>
                    {/* Client Stat 1 */}
                    <div className="flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-md rounded-2xl border border-[#EAE2DC] shadow-xs hover:border-[#FCE2D3] transition-colors">
                      <div className="w-10 h-10 rounded-xl bg-[#FFF3EC] border border-[#FCE2D3] flex items-center justify-center text-[#F36B21] shrink-0">
                        <Layers className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-lg font-bold text-[#171717]">
                          {projectList.length}
                        </div>
                        <div className="text-xs text-[#777777] font-medium">
                          Total Initiatives
                        </div>
                      </div>
                    </div>

                    {/* Client Stat 2 */}
                    <div className="flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-md rounded-2xl border border-[#EAE2DC] shadow-xs hover:border-[#FCE2D3] transition-colors">
                      <div className="w-10 h-10 rounded-xl bg-[#FFF3EC] border border-[#FCE2D3] flex items-center justify-center text-[#F36B21] shrink-0">
                        <Activity className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-lg font-bold text-[#171717]">
                          {
                            projectList.filter(
                              (p) => p.status === "In Progress",
                            ).length
                          }
                        </div>
                        <div className="text-xs text-[#777777] font-medium">
                          In Progress
                        </div>
                      </div>
                    </div>

                    {/* Client Stat 3 */}
                    <div className="flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-md rounded-2xl border border-[#EAE2DC] shadow-xs hover:border-[#FCE2D3] transition-colors">
                      <div className="w-10 h-10 rounded-xl bg-[#FFF3EC] border border-[#FCE2D3] flex items-center justify-center text-[#F36B21] shrink-0">
                        <Users className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-lg font-bold text-[#171717]">
                          {teamList.length}
                        </div>
                        <div className="text-xs text-[#777777] font-medium">
                          Hired Talent
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    {/* Freelancer Stat 1 */}
                    <div className="flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-md rounded-2xl border border-[#EAE2DC] shadow-xs hover:border-[#FCE2D3] transition-colors">
                      <div className="w-10 h-10 rounded-xl bg-[#FFF3EC] border border-[#FCE2D3] flex items-center justify-center text-[#F36B21] shrink-0">
                        <Briefcase className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-lg font-bold text-[#171717]">
                          {
                            freelancerContracts.filter(
                              (c) => c.status !== "Completed",
                            ).length
                          }
                        </div>
                        <div className="text-xs text-[#777777] font-medium">
                          Active Contracts
                        </div>
                      </div>
                    </div>

                    {/* Freelancer Stat 2 */}
                    <div className="flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-md rounded-2xl border border-[#EAE2DC] shadow-xs hover:border-[#FCE2D3] transition-colors">
                      <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-600 shrink-0">
                        <Wallet className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-lg font-bold text-emerald-600 tabular-nums">
                          {formatUsd(freelancerBalance)}
                        </div>
                        <div className="text-xs text-[#777777] font-medium">
                          Recorded Balance
                        </div>
                      </div>
                    </div>

                    {/* Freelancer Stat 3 */}
                    <div className="flex items-center gap-3 px-4 py-3 bg-white/90 backdrop-blur-md rounded-2xl border border-[#EAE2DC] shadow-xs hover:border-[#FCE2D3] transition-colors">
                      <div className="w-10 h-10 rounded-xl bg-[#FFF3EC] border border-[#FCE2D3] flex items-center justify-center text-[#F36B21] shrink-0">
                        <Clock className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-lg font-bold text-[#171717]">
                          {(timerSeconds / 3600).toFixed(2)} hrs
                        </div>
                        <div className="text-xs text-[#777777] font-medium">
                          Current Session
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Right Column: Open-Air Floating Telemetry Badges */}
            <div className="lg:col-span-5 relative min-h-[320px] sm:min-h-[360px] flex items-center justify-center">
              {/* Telemetry Card 1 */}
              <div className="absolute top-4 right-2 sm:right-6 backdrop-blur-xl bg-white/90 rounded-2xl p-4 shadow-[0_12px_36px_rgba(0,0,0,0.08)] border border-white/90 flex items-center gap-3.5 transition-all hover:-translate-y-1 hover:shadow-[0_18px_45px_rgba(243,107,33,0.14)]">
                <div className="w-11 h-11 rounded-xl bg-[#FFF3EC] flex items-center justify-center text-[#F36B21] border border-[#FCE2D3] shrink-0">
                  <Zap className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-lg font-extrabold text-[#171717] tracking-tight">
                      {userRole === "client"
                        ? `${projectCompletionRate}%`
                        : freelancerReputationLabel}
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-[#F36B21] fill-[#FFF3EC]" />
                  </div>
                  <span className="text-xs text-[#777777] font-medium">
                    {userRole === "client"
                      ? "Projects Completed"
                      : currentUser?.job_success || "No ratings yet"}
                  </span>
                </div>
              </div>

              {/* Telemetry Card 2 */}
              <div className="absolute top-32 left-0 sm:left-4 backdrop-blur-xl bg-white/90 rounded-2xl p-4 shadow-[0_12px_36px_rgba(0,0,0,0.08)] border border-white/90 flex items-center gap-3.5 transition-all hover:-translate-y-1 hover:shadow-[0_18px_45px_rgba(243,107,33,0.14)]">
                <div className="w-11 h-11 rounded-xl bg-[#FFF3EC] flex items-center justify-center text-[#F36B21] border border-[#FCE2D3] shrink-0">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-lg font-extrabold text-[#171717] tracking-tight tabular-nums">
                    {userRole === "client"
                      ? `${formatUsd(clientEscrowHolding + pendingClearanceTotal, 0)} USD`
                      : `${formatUsd(escrowBalance, 0)} USD`}
                  </div>
                  <span className="text-xs text-[#777777] font-medium">
                    {userRole === "client"
                      ? "Tracked Escrow Funds"
                      : "Tracked Milestone Escrow"}
                  </span>
                </div>
              </div>

              {/* Telemetry Card 3 */}
              <div className="absolute bottom-4 right-0 sm:right-4 backdrop-blur-xl bg-white/90 rounded-2xl p-4 shadow-[0_12px_36px_rgba(0,0,0,0.08)] border border-white/90 flex items-center gap-3.5 transition-all hover:-translate-y-1 hover:shadow-[0_18px_45px_rgba(243,107,33,0.14)]">
                <div className="w-11 h-11 rounded-xl bg-[#FFF3EC] flex items-center justify-center text-[#F36B21] border border-[#FCE2D3] shrink-0">
                  {userRole === "client" ? (
                    <Users className="w-5 h-5" />
                  ) : (
                    <DollarSign className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-extrabold text-[#171717] tracking-tight tabular-nums">
                      {userRole === "client"
                        ? `${teamList.length} Members`
                        : `${formatUsd(freelancerTotalEarnings, 0)} USD`}
                    </span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {userRole === "client"
                        ? "Hired"
                        : "Total Recorded Earnings"}
                    </span>
                  </div>
                  <span className="text-xs text-[#777777] font-medium">
                    {userRole === "client"
                      ? "Active Freelance Squad"
                      : "Demo Ledger Entries"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Global Notification Toast for Download Simulation */}
      {downloadSuccessToast && (
        <div className="fixed top-20 right-6 z-50 bg-[#171717] text-white px-5 py-3 rounded-2xl shadow-xl flex items-center gap-3 border border-white/10 animate-in slide-in-from-top-4 duration-200">
          <Check className="w-4 h-4 text-emerald-400" />
          <span className="text-xs font-medium">
            Downloaded: {downloadSuccessToast}
          </span>
        </div>
      )}

      {/* ========================================================
          MAIN WORKSPACE DASHBOARD (EXPANSIVE WORKBENCH)
      ======================================================== */}
      <section
        className={`mx-auto px-4 sm:px-6 lg:px-8 pt-8 transition-all duration-300 ${activeSidebarNav === "kanban" ? "max-w-[1720px]" : "max-w-[1440px]"}`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 xl:gap-8 items-start">
          {/* 1. Left Sidebar Navigation */}
          <div className="lg:col-span-3 xl:col-span-2 min-w-0">
            <div className="bg-white rounded-3xl border border-[#EAE2DC] p-3 space-y-1 sticky top-28 shadow-xs">
              {(userRole === "client"
                ? [
                    {
                      id: "projects",
                      label: "My Projects",
                      icon: FolderKanban,
                      badge: String(projectList.length),
                    },
                    {
                      id: "insights",
                      label: "Smart Insights",
                      icon: Activity,
                    },
                    {
                      id: "productivity",
                      label: "Productivity Suite",
                      icon: Sparkles,
                    },
                    {
                      id: "kanban",
                      label: "Milestones Review",
                      icon: Activity,
                      badge: String(kanbanTasks.length),
                    },
                    {
                      id: "proposals",
                      label: "Candidate Bids",
                      icon: Send,
                      badge: String(proposals.length),
                    },
                    {
                      id: "messages",
                      label: "Messages",
                      icon: MessageSquare,
                      badge: String(messageThreads.length),
                    },
                    {
                      id: "files",
                      label: "Project Files",
                      icon: Folder,
                      badge: String(filesList.length),
                    },
                    { id: "team", label: "Hired Team", icon: Users },
                    {
                      id: "payments",
                      label: "Demo Payments",
                      icon: CreditCard,
                    },
                  ]
                : [
                    {
                      id: "contracts",
                      label: "My Contracts",
                      icon: Briefcase,
                      badge: String(freelancerContracts.length),
                    },
                    {
                      id: "insights",
                      label: "Smart Insights",
                      icon: Activity,
                    },
                    {
                      id: "productivity",
                      label: "Productivity Suite",
                      icon: Sparkles,
                    },
                    {
                      id: "kanban",
                      label: "Milestones & Timer",
                      icon: Clock,
                      badge: String(kanbanTasks.length),
                    },
                    {
                      id: "my_proposals",
                      label: "My Submitted Bids",
                      icon: Send,
                      badge: String(myProposalsList.length),
                    },
                    {
                      id: "earnings",
                      label: "Earnings & Wallet",
                      icon: Wallet,
                      badge:
                        freelancerBalance >= 1000
                          ? `$${(freelancerBalance / 1000).toFixed(1).replace(/\.0$/, "")}k`
                          : `$${Math.round(freelancerBalance)}`,
                    },
                    {
                      id: "messages",
                      label: "Client Messages",
                      icon: MessageSquare,
                      badge: String(messageThreads.length),
                    },
                    {
                      id: "files",
                      label: "Deliverables",
                      icon: Folder,
                      badge: String(filesList.length),
                    },
                    { id: "profile", label: "Public Profile", icon: User },
                  ]
              ).map((nav) => {
                const Icon = nav.icon;
                const isActive = activeSidebarNav === nav.id;
                return (
                  <button
                    key={nav.id}
                    onClick={() => setActiveSidebarNav(nav.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? "bg-[#171717] text-white shadow-xs"
                        : "text-[#666666] hover:bg-[#FFF9F5] hover:text-[#171717]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{nav.label}</span>
                    </div>
                    {nav.badge && (
                      <span
                        className={`min-w-[22px] h-5 px-1.5 rounded-full text-[10px] shrink-0 flex items-center justify-center font-bold tabular-nums ${
                          isActive
                            ? "bg-[#F36B21] text-white"
                            : "bg-[#FFF3EC] text-[#F36B21]"
                        }`}
                      >
                        {nav.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="pt-2 border-t border-[#F3ECE7]">
                <button
                  onClick={() => setActiveSidebarNav("settings")}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-2xl text-xs font-semibold transition-all cursor-pointer ${
                    activeSidebarNav === "settings"
                      ? "bg-[#171717] text-white shadow-xs"
                      : "text-[#666666] hover:bg-[#FFF9F5] hover:text-[#171717]"
                  }`}
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  <span className="truncate">Settings</span>
                </button>
              </div>
            </div>
          </div>

          {/* 2. Center Column: DYNAMICALLY SWITCHES BASED ON ACTIVE SIDEBAR NAV */}
          <div
            className={`${activeSidebarNav === "kanban" ? "lg:col-span-9 xl:col-span-10" : "lg:col-span-6 xl:col-span-7"} min-w-0 space-y-6 transition-all duration-300`}
          >
            {/* SMART PROJECT INSIGHTS */}
            {activeSidebarNav === "insights" && (
              <SmartProjectInsights
                projects={projectList}
                contracts={freelancerContracts}
                proposals={proposals}
                tasks={kanbanTasks}
                userRole={userRole}
              />
            )}

            {activeSidebarNav === "productivity" && (
              <ProductivityCenter userRole={userRole} />
            )}

            {/* VIEW 1: MY PROJECTS */}
            {activeSidebarNav === "projects" && (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                      My Projects
                    </h2>
                    <p className="text-xs text-[#888888] mt-0.5">
                      Showing {displayedProjects.length}{" "}
                      {displayedProjects.length === 1 ? "project" : "projects"}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Filter Pills */}
                    <div className="flex items-center gap-1 bg-white border border-[#EAE2DC] rounded-xl p-1 text-xs shadow-xs">
                      {[
                        { id: "All", label: "All" },
                        { id: "Active", label: "Active" },
                        { id: "Review", label: "Review" },
                        { id: "Completed", label: "Done" },
                      ].map((f) => (
                        <button
                          key={f.id}
                          onClick={() => setProjectStatusFilter(f.id)}
                          className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                            projectStatusFilter === f.id
                              ? "bg-[#FCE2D3] text-[#171717] font-semibold"
                              : "text-[#777777] hover:text-[#171717]"
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    {/* + New Project Button */}
                    <button
                      onClick={() => setIsNewProjectModalOpen(true)}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold shadow-md shadow-orange-500/20 shrink-0 transition-transform active:scale-95 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>New Project</span>
                    </button>
                  </div>
                </div>

                {/* Projects Horizontal Cards */}
                {displayedProjects.length === 0 && (
                  <EmptyState
                    icon={FolderKanban}
                    title="No projects yet"
                    message="Create your first project to get started."
                  />
                )}
                <div className="space-y-4">
                  {displayedProjects.map((p) => {
                    const getStatusColor = (st) => {
                      if (st === "In Progress")
                        return "bg-[#FFF3EC] text-[#F36B21] border-[#FCE2D3]";
                      if (st === "In Review")
                        return "bg-amber-50 text-amber-700 border-amber-200";
                      if (st === "Planning")
                        return "bg-slate-50 text-slate-700 border-slate-200";
                      return "bg-emerald-50 text-emerald-700 border-emerald-200";
                    };

                    return (
                      <div
                        key={p.id}
                        className="group bg-white rounded-3xl border border-[#EAE2DC] hover:border-[#F36B21]/60 p-5 flex flex-col md:flex-row md:items-center justify-between gap-5 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_16px_40px_rgba(243,107,33,0.1)] transition-all relative"
                      >
                        {/* Left: Thumbnail & Project Info */}
                        <div className="flex items-start sm:items-center gap-4 flex-1">
                          <div className="w-20 h-16 sm:w-24 sm:h-20 rounded-2xl overflow-hidden shrink-0 border border-[#EAE2DC] bg-[#FFF3EC]">
                            <img
                              src={p.thumbnail || FALLBACK_IMG}
                              alt={p.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          </div>

                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm sm:text-base font-bold text-[#171717] group-hover:text-[#F36B21] transition-colors">
                                {p.title}
                              </h3>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${getStatusColor(
                                  p.status,
                                )}`}
                              >
                                • {p.status}
                              </span>
                            </div>

                            <p className="text-xs text-[#777777] line-clamp-1 max-w-md">
                              {p.description}
                            </p>

                            {Array.isArray(p.milestones) && p.milestones.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 pt-1" aria-label="Project milestone phases">
                                {p.milestones.map((milestone, index) => (
                                  <span key={`${p.id}-milestone-${index}`} className="rounded-full bg-[#FFF3EC] px-2 py-0.5 text-[10px] font-medium text-[#9C4B21]">
                                    {milestone.name} · {milestone.percent}%
                                  </span>
                                ))}
                              </div>
                            )}

                            <div className="flex items-center gap-3 pt-1 text-[11px] text-[#888888]">
                              <span className="font-semibold text-[#171717]">
                                {p.budget}
                              </span>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-[#F36B21]" />
                                {p.deadline || "No deadline set"}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right: Team Avatars, Progress Bar */}
                        <div className="flex items-center justify-between md:justify-end gap-5 shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-[#F3ECE7]">
                          <div className="flex items-center -space-x-2">
                            {(p.team || []).map((m, idx) => (
                              <img
                                key={idx}
                                src={m.avatar || FALLBACK_IMG}
                                alt={m.name}
                                className="w-7 h-7 rounded-full object-cover border-2 border-white shadow-xs"
                              />
                            ))}
                            {p.teamExtra > 0 && (
                              <span className="w-7 h-7 rounded-full bg-[#FFF3EC] text-[#F36B21] border-2 border-white text-[10px] font-bold flex items-center justify-center">
                                +{p.teamExtra}
                              </span>
                            )}
                          </div>

                          <div className="w-28 space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-[#171717]">
                              <span>{p.progress}%</span>
                              <span className="text-[10px] text-[#888888] font-normal">
                                done
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-[#FFF3EC] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#F36B21] rounded-full transition-all duration-500"
                                style={{ width: `${p.progress}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* VIEW 1B: FREELANCER ACTIVE CONTRACTS */}
            {activeSidebarNav === "contracts" && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                      My Active Contracts
                    </h2>
                    <p className="text-xs text-[#888888] mt-0.5">
                      Showing {freelancerContracts.length} awarded contracts
                      with saved milestone records
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Status Filter Pills */}
                    <div className="flex items-center gap-1 bg-white border border-[#EAE2DC] rounded-xl p-1 text-xs shadow-xs">
                      {["All", "Hourly", "Fixed Price", "Completed"].map(
                        (f) => (
                          <button
                            key={f}
                            onClick={() => setContractsFilter(f)}
                            className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                              contractsFilter === f
                                ? "bg-[#FCE2D3] text-[#171717] font-semibold"
                                : "text-[#777777] hover:text-[#171717]"
                            }`}
                          >
                            {f}
                          </button>
                        ),
                      )}
                    </div>

                    {/* Find More Work */}
                    <button
                      onClick={() => setCurrentPage?.("work")}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold shadow-md shadow-orange-500/20 shrink-0 transition-transform active:scale-95 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Find More Gigs</span>
                    </button>
                  </div>
                </div>

                {/* Contracts List */}
                {freelancerContracts.length === 0 && (
                  <EmptyState
                    icon={Briefcase}
                    title="No contracts yet"
                    message="Accepted proposals will appear here as contracts."
                  />
                )}
                <div className="space-y-4">
                  {freelancerContracts
                    .filter((c) => {
                      if (contractsFilter === "All") return true;
                      if (contractsFilter === "Hourly")
                        return c.type === "Hourly";
                      if (contractsFilter === "Fixed Price")
                        return c.type === "Fixed Price";
                      if (contractsFilter === "Completed")
                        return c.status === "Completed";
                      return true;
                    })
                    .map((contract) => (
                      <div
                        key={contract.id}
                        className="group bg-white rounded-3xl border border-[#EAE2DC] hover:border-[#F36B21]/60 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-[0_4px_20px_rgba(0,0,0,0.03)] hover:shadow-[0_16px_40px_rgba(243,107,33,0.1)] transition-all relative"
                      >
                        {/* Left: Thumbnail & Contract Info */}
                        <div className="flex items-start sm:items-center gap-4 flex-1">
                          <div className="w-20 h-16 sm:w-24 sm:h-20 rounded-2xl overflow-hidden shrink-0 border border-[#EAE2DC] bg-[#FFF3EC]">
                            <img
                              src={contract.thumbnail || FALLBACK_IMG}
                              alt={contract.title}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          </div>

                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm sm:text-base font-bold text-[#171717] group-hover:text-[#F36B21] transition-colors">
                                {contract.title}
                              </h3>
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                                  contract.status === "Completed"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : "bg-[#FFF3EC] text-[#F36B21] border-[#FCE2D3]"
                                }`}
                              >
                                ● {contract.status}
                              </span>
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-bold">
                                {contract.type}
                              </span>
                              {contract.project_id && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                  Project Linked
                                </span>
                              )}
                            </div>

                            {/* Client Attribution */}
                            <div className="flex items-center gap-2 text-xs text-[#777777]">
                              <img
                                src={
                                  contract.client?.avatar ||
                                  contract.client_avatar ||
                                  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&q=80"
                                }
                                alt={
                                  contract.client?.name ||
                                  contract.client_name ||
                                  "Client"
                                }
                                className="w-4 h-4 rounded-full object-cover"
                              />
                              <span>
                                Client:{" "}
                                <strong className="text-[#171717]">
                                  {contract.client?.name ||
                                    contract.client_name ||
                                    "Client"}
                                </strong>{" "}
                                {contract.client?.company ||
                                contract.client_company
                                  ? `(${contract.client?.company || contract.client_company})`
                                  : ""}
                              </span>
                            </div>

                            {/* Current Milestone & Financials */}
                            <div className="flex flex-wrap items-center gap-2.5 pt-1 text-[11px] text-[#888888]">
                              <span className="font-semibold text-[#171717]">
                                {contract.rate}
                              </span>
                              <span>•</span>
                              <span className="text-emerald-600 font-semibold">
                                Earned:{" "}
                                {contract.totalEarned || contract.total_earned}
                              </span>
                              <span>•</span>
                              <span className="text-amber-700 font-medium">
                                Escrow:{" "}
                                {contract.escrowLocked ||
                                  contract.escrow_locked}
                              </span>
                              <span>•</span>
                              <span className="flex items-center gap-1">
                                <Calendar className="w-3 h-3 text-[#F36B21]" />
                                Due {contract.deadline}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Right: Milestone Progress & Tactile Action Buttons */}
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between md:justify-end gap-5 shrink-0 pt-3 md:pt-0 border-t md:border-t-0 border-[#F3ECE7]">
                          <div className="w-32 space-y-1">
                            <div className="flex items-center justify-between text-[11px] font-semibold text-[#171717]">
                              <span>{contract.progress}%</span>
                              <span className="text-[10px] text-[#888888] font-normal">
                                {contract.milestonesCount}
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-[#FFF3EC] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#F36B21] rounded-full transition-all duration-500"
                                style={{ width: `${contract.progress}%` }}
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => openContractModal(contract)}
                              className="px-3 py-2 rounded-xl bg-white border border-[#EAE2DC] hover:border-[#F36B21] text-[#171717] hover:text-[#F36B21] text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                              title="View Milestones & Details"
                            >
                              <FolderKanban className="w-3.5 h-3.5 text-[#F36B21]" />
                              <span>Milestones</span>
                            </button>
                            <button
                              onClick={() => {
                                setActiveSidebarNav("kanban");
                                triggerToast(
                                  "Stopwatch Ready",
                                  `Opened Milestones board for ${contract.title}`,
                                );
                              }}
                              className="px-3.5 py-2 rounded-xl bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-bold transition-all shadow-xs cursor-pointer flex items-center gap-1.5"
                            >
                              <Clock className="w-3.5 h-3.5" />
                              <span>Track Hours</span>
                            </button>
                            <button
                              onClick={() => setActiveSidebarNav("messages")}
                              className="p-2 rounded-xl border border-[#EAE2DC] hover:border-[#F36B21] hover:bg-[#FFF3EC] text-[#777777] hover:text-[#171717] transition-colors cursor-pointer"
                              title="Message Client"
                            >
                              <MessageSquare className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {/* VIEW 2: MILESTONES KANBAN BOARD & LIVE TIME TRACKER */}
            {activeSidebarNav === "kanban" && (
              <div className="space-y-6">
                {/* 1. Executive Stopwatch & Time Tracking Command Center */}
                {userRole === "freelancer" && (
                  <div className="bg-[#141414] border border-white/10 text-white rounded-3xl p-6 sm:p-8 shadow-2xl relative overflow-hidden">
                    {/* Ambient Radial Glows */}
                    <div className="absolute -right-16 -top-16 w-80 h-80 bg-[#F36B21]/20 rounded-full blur-3xl pointer-events-none" />
                    <div className="absolute left-1/3 -bottom-20 w-72 h-72 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

                    <div className="relative z-10 flex flex-col gap-6">
                      {/* Top Badges & Project Context Row */}
                      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
                        <div className="flex flex-wrap items-center gap-3">
                          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-[#FCE2D3]">
                            <span
                              className={`w-2.5 h-2.5 rounded-full ${isTimerRunning ? "bg-emerald-400 animate-pulse ring-4 ring-emerald-400/20" : "bg-amber-400"}`}
                            />
                            <span>
                              {isTimerRunning
                                ? "Stopwatch Active"
                                : "Session Ready"}
                            </span>
                          </div>
                          <span className="text-white/40">•</span>
                          <div className="flex items-center gap-2 text-xs text-white/80">
                            <span className="text-[#888888]">
                              Active Milestone:
                            </span>
                            <span className="font-semibold text-white bg-white/5 px-2.5 py-1 rounded-lg border border-white/10">
                              {activeTimerContract?.title ||
                                "No active contract"}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-xs">
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-semibold">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>
                              Demo milestone total: {formatUsd(escrowBalance)}
                            </span>
                          </span>
                        </div>
                      </div>

                      {/* Main Controls & Live Clock Row */}
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                        {/* Left: Active Contractor & Project Details */}
                        <div className="flex items-center gap-4">
                          <div className="relative">
                            <img
                              src={avatarSrc(
                                currentUser?.avatar,
                                currentUser?.name,
                              )}
                              alt={currentUser?.name || "Contractor"}
                              className="w-14 h-14 rounded-2xl object-cover border-2 border-[#F36B21] shadow-md"
                            />
                            <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-emerald-500 rounded-full border-2 border-[#141414]" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-lg font-bold text-white tracking-tight">
                                {projectList[0]?.title || "No active project"}
                              </h3>
                              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-[#F36B21]/20 text-[#F36B21] border border-[#F36B21]/30">
                                Active Sprint
                              </span>
                            </div>
                            <p className="text-xs text-white/70 mt-1 flex flex-wrap items-center gap-2">
                              <span>
                                Contractor:{" "}
                                <strong className="text-white">
                                  {userRole === "freelancer"
                                    ? currentUser?.name || "Current user"
                                    : activeContractorName}
                                </strong>
                              </span>
                              <span className="text-white/30">•</span>
                              <span>
                                Rate:{" "}
                                <strong className="text-[#F36B21] font-bold">
                                  ${Number(hourlyRate).toFixed(2)}/hr
                                </strong>
                              </span>
                              <span className="text-white/30">•</span>
                              <span>
                                Payment tracking:{" "}
                                <strong className="text-emerald-400">
                                  Demo only
                                </strong>
                              </span>
                            </p>
                          </div>
                        </div>

                        {/* Right: Digital LED Display & Tactile Controls */}
                        <div className="flex flex-wrap items-center gap-4 sm:gap-6 self-start lg:self-auto">
                          {/* LED Display Box */}
                          <div className="px-6 py-3.5 rounded-2xl bg-black/60 border border-white/15 backdrop-blur-xl shadow-inner flex flex-col items-center justify-center min-w-[190px]">
                            <span className="font-mono text-3xl sm:text-4xl lg:text-5xl font-black tracking-widest text-white drop-shadow-[0_0_12px_rgba(255,255,255,0.25)]">
                              {formatTimer(timerSeconds)}
                            </span>
                            <div className="flex items-center justify-between w-full mt-1 px-1 text-[10px] text-white/60">
                              <span className="uppercase tracking-widest font-mono">
                                Session Timer
                              </span>
                              <span className="font-mono text-emerald-400 font-bold">
                                +$
                                {((timerSeconds / 3600) * hourlyRate).toFixed(
                                  2,
                                )}
                              </span>
                            </div>
                          </div>

                          {/* Play/Pause & Reset Controls */}
                          <div className="flex items-center gap-2.5">
                            <button
                              onClick={() => setIsTimerRunning(!isTimerRunning)}
                              className={`h-12 px-5 rounded-2xl flex items-center gap-2.5 text-xs sm:text-sm font-bold transition-all active:scale-95 cursor-pointer shadow-lg ${
                                isTimerRunning
                                  ? "bg-amber-500 hover:bg-amber-600 text-white shadow-amber-500/25 ring-2 ring-amber-400/50"
                                  : "bg-[#F36B21] hover:bg-[#e05e16] text-white shadow-orange-500/30"
                              }`}
                              title={
                                isTimerRunning
                                  ? "Pause Session"
                                  : "Start Session"
                              }
                            >
                              {isTimerRunning ? (
                                <>
                                  <Pause className="w-5 h-5 fill-current" />
                                  <span>Pause</span>
                                </>
                              ) : (
                                <>
                                  <Play className="w-5 h-5 fill-current ml-0.5" />
                                  <span>Start Session</span>
                                </>
                              )}
                            </button>

                            <button
                              onClick={() => {
                                setIsTimerRunning(false);
                                setTimerSeconds(0);
                                triggerToast(
                                  "Timer Reset",
                                  "Stopwatch reset to 00:00:00",
                                );
                              }}
                              className="w-12 h-12 rounded-2xl bg-white/10 hover:bg-white/20 border border-white/15 text-white flex items-center justify-center transition-colors cursor-pointer"
                              title="Reset Stopwatch"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                          </div>

                          {/* Log Hours to Milestone CTA */}
                          <button
                            onClick={handleLogMilestoneTime}
                            disabled={isLoggingTime}
                            className="h-12 px-6 rounded-2xl bg-white hover:bg-[#FFF3EC] text-[#171717] font-bold text-xs sm:text-sm transition-all shadow-md hover:shadow-xl active:scale-95 flex items-center gap-2 cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            <DollarSign className="w-4 h-4 text-[#F36B21]" />
                            <span>
                              Log $
                              {((timerSeconds / 3600) * hourlyRate).toFixed(2)}{" "}
                              to Milestone
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. Live Sprint Status & Quick Metrics Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl border border-[#EAE2DC] p-4 flex items-center justify-between gap-3 shadow-xs min-w-0">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-[#888888] uppercase tracking-wider block">
                        Sprint Deliverables
                      </span>
                      <span className="text-xl font-bold text-[#171717] mt-0.5 block tabular-nums">
                        {kanbanTasks.length} Tasks
                      </span>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#FFF3EC] text-[#F36B21] flex items-center justify-center font-bold shrink-0">
                      <FolderKanban className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-[#EAE2DC] p-4 flex items-center justify-between gap-3 shadow-xs min-w-0">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-[#888888] uppercase tracking-wider block">
                        In Review Queue
                      </span>
                      <span className="text-xl font-bold text-[#171717] mt-0.5 block tabular-nums">
                        {
                          kanbanTasks.filter((t) => t.column === "review")
                            .length
                        }{" "}
                        Deliverables
                      </span>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center font-bold shrink-0">
                      <Clock className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-[#EAE2DC] p-4 flex items-center justify-between gap-3 shadow-xs min-w-0">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-[#888888] uppercase tracking-wider block">
                        Milestone Escrow
                      </span>
                      <span className="text-xl font-bold text-emerald-600 mt-0.5 block tabular-nums truncate">
                        {formatUsd(
                          userRole === "client"
                            ? clientEscrowHolding
                            : escrowBalance,
                        )}
                      </span>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                  </div>

                  <div className="bg-white rounded-2xl border border-[#EAE2DC] p-4 flex items-center justify-between gap-3 shadow-xs min-w-0">
                    <div className="min-w-0">
                      <span className="text-[11px] font-semibold text-[#888888] uppercase tracking-wider block">
                        Sprint Deadline
                      </span>
                      <span className="text-xl font-bold text-[#171717] mt-0.5 block truncate">
                        {projectList[0]?.deadline ||
                          projectList[0]?.dueDate ||
                          "Not set"}
                      </span>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
                      <Calendar className="w-5 h-5" />
                    </div>
                  </div>
                </div>

                {/* 3. Milestones Board Header, Search & Filter Controls */}
                <div className="bg-white rounded-3xl border border-[#EAE2DC] p-5 sm:p-6 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                        Milestones Delivery Board
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3EC] text-[#F36B21] text-xs font-bold border border-[#FCE2D3]">
                        Current Sprint
                      </span>
                    </div>
                    <p className="text-xs text-[#777777] mt-1">
                      Drag cards between stages to update their status.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {/* Search */}
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#888888] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={kanbanSearch}
                        onChange={(e) => setKanbanSearch(e.target.value)}
                        placeholder="Search deliverables..."
                        className="pl-9 pr-3.5 py-2 rounded-xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-medium focus:outline-none focus:border-[#F36B21] w-44 sm:w-56"
                      />
                    </div>

                    {/* Priority Filter */}
                    <div className="flex items-center gap-1 bg-[#FFF9F5] border border-[#EAE2DC] rounded-xl p-1 text-xs">
                      {["All", "Urgent", "High", "Medium"].map((pri) => (
                        <button
                          key={pri}
                          onClick={() => setKanbanPriorityFilter(pri)}
                          className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                            kanbanPriorityFilter === pri
                              ? "bg-[#171717] text-white font-semibold shadow-xs"
                              : "text-[#777777] hover:text-[#171717]"
                          }`}
                        >
                          {pri}
                        </button>
                      ))}
                    </div>

                    {/* Add Task CTA */}
                    <button
                      onClick={() => setIsNewTaskModalOpen(true)}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold shadow-md shadow-orange-500/20 transition-transform active:scale-95 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add Task Card</span>
                    </button>
                  </div>
                </div>

                {/* 4. Full-Width 4-Column Responsive Drag & Drop Kanban Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-4 gap-6 items-start">
                  {KANBAN_COLUMNS.map((col) => {
                    const colTasks = kanbanTasks.filter((t) => {
                      const matchesCol = t.column === col.id;
                      const matchesSearch =
                        !kanbanSearch ||
                        t.title
                          .toLowerCase()
                          .includes(kanbanSearch.toLowerCase()) ||
                        (t.project || "")
                          .toLowerCase()
                          .includes(kanbanSearch.toLowerCase());
                      const matchesPriority =
                        kanbanPriorityFilter === "All" ||
                        t.priority === kanbanPriorityFilter;
                      return matchesCol && matchesSearch && matchesPriority;
                    });
                    const isColumnHovered =
                      dragOverCol === col.id && draggedTaskId !== null;

                    return (
                      <div
                        key={col.id}
                        onDragOver={(e) =>
                          handleColumnDragOver(e, col.id, null)
                        }
                        onDragLeave={handleColumnDragLeave}
                        onDrop={(e) => handleDropTarget(e, col.id, null)}
                        className={`rounded-3xl p-5 space-y-4 min-h-[520px] flex flex-col justify-between transition-all duration-150 border ${
                          isColumnHovered
                            ? "bg-[#FFF3EC]/70 border-[#F36B21] ring-2 ring-[#F36B21]/20 shadow-[0_12px_32px_rgba(243,107,33,0.12)]"
                            : "bg-[#FFF9F5] border-[#EAE2DC] shadow-xs"
                        }`}
                      >
                        <div className="space-y-4">
                          {/* Column Header */}
                          <div className="flex items-center justify-between pb-3 border-b border-[#EAE2DC]">
                            <div className="flex items-center gap-2.5">
                              <span
                                className={`w-3 h-3 rounded-full ${col.accentColor}`}
                              />
                              <span className="text-sm font-bold text-[#171717]">
                                {col.title}
                              </span>
                            </div>
                            <span
                              className={`text-xs font-extrabold px-2.5 py-0.5 rounded-full border border-black/5 ${col.badgeBg}`}
                            >
                              {colTasks.length}
                            </span>
                          </div>

                          {/* Task Cards Container */}
                          <div className="space-y-3.5">
                            {colTasks.map((t) => {
                              const isDraggingThis = draggedTaskId === t.id;
                              const isDropIndicatorBefore =
                                draggedTaskId &&
                                draggedTaskId !== t.id &&
                                dragOverTaskId === t.id;

                              return (
                                <React.Fragment key={t.id}>
                                  {isDropIndicatorBefore && (
                                    <div className="h-1.5 rounded-full bg-[#F36B21] shadow-xs animate-pulse" />
                                  )}
                                  <div
                                    draggable
                                    onDragStart={(e) =>
                                      handleCardDragStart(e, t.id)
                                    }
                                    onDragEnd={handleCardDragEnd}
                                    onDragOver={(e) =>
                                      handleColumnDragOver(e, col.id, t.id)
                                    }
                                    onDrop={(e) =>
                                      handleDropTarget(e, col.id, t.id)
                                    }
                                    className={`bg-white rounded-2xl border p-4.5 space-y-3 transition-all group relative cursor-grab active:cursor-grabbing select-none ${
                                      isDraggingThis
                                        ? "opacity-45 scale-[0.97] border-[#F36B21] ring-2 ring-[#F36B21]/30 shadow-lg"
                                        : "border-[#EAE2DC] shadow-[0_2px_10px_rgba(0,0,0,0.02)] hover:border-[#F36B21]/60 hover:shadow-[0_12px_28px_rgba(243,107,33,0.08)]"
                                    }`}
                                  >
                                    {/* Top Row: Grab Handle + Priority Pill + Estimate */}
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-1.5">
                                        <GripVertical
                                          className="w-4 h-4 text-[#CCCCCC] group-hover:text-[#F36B21] transition-colors shrink-0"
                                          title="Drag to move card"
                                        />
                                        <span
                                          className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                                            t.priority === "Urgent"
                                              ? "bg-rose-100 text-rose-700 border border-rose-200"
                                              : t.priority === "High"
                                                ? "bg-amber-100 text-amber-800 border border-amber-200"
                                                : "bg-slate-100 text-slate-700 border border-slate-200"
                                          }`}
                                        >
                                          {t.priority}
                                        </span>
                                      </div>
                                      <span className="text-[11px] text-[#666666] font-semibold flex items-center gap-1 bg-[#FFF9F5] px-2.5 py-0.5 rounded-full border border-[#EAE2DC]">
                                        <Clock className="w-3 h-3 text-[#F36B21]" />
                                        {t.estimate}
                                      </span>
                                    </div>

                                    {/* Task Title */}
                                    <h4 className="text-sm font-bold text-[#171717] leading-snug group-hover:text-[#F36B21] transition-colors">
                                      {t.title}
                                    </h4>

                                    {/* Project Name & Subtasks / Progress Indicator */}
                                    <div className="space-y-1.5 pt-1">
                                      <p className="text-xs text-[#777777] font-medium flex items-center gap-1.5">
                                        <FolderKanban className="w-3.5 h-3.5 text-[#888888]" />
                                        <span className="truncate">
                                          {t.project}
                                        </span>
                                      </p>
                                      {t.subtasks && (
                                        <div className="text-[10px] text-[#888888] font-medium pt-1 border-t border-[#F7F2EE]">
                                          <span>Checklist: {t.subtasks}</span>
                                        </div>
                                      )}
                                    </div>

                                    {/* Footer: Contractor Profile & Move Action Controls */}
                                    <div className="flex items-center justify-between pt-3 border-t border-[#F3ECE7]">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <img
                                          src={avatarSrc(
                                            t.assignee,
                                            t.assigneeName || t.assignee_name,
                                          )}
                                          alt="Assignee"
                                          draggable={false}
                                          className="w-6 h-6 rounded-full object-cover border border-[#EAE2DC] shadow-xs shrink-0"
                                        />
                                        <span className="text-[11px] font-semibold text-[#171717] truncate max-w-[100px]">
                                          {t.assigneeName ||
                                            t.assignee_name ||
                                            "Assigned"}
                                        </span>
                                      </div>

                                      {/* Direction Shift & Delete Controls */}
                                      <div className="flex items-center gap-1 shrink-0">
                                        {col.id !== "backlog" && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              moveTask(t.id, "prev");
                                            }}
                                            className="px-2 py-1 rounded-lg bg-[#FFF9F5] hover:bg-[#FFF3EC] border border-[#EAE2DC] text-[#777777] hover:text-[#171717] text-[11px] font-medium flex items-center gap-0.5 transition-colors cursor-pointer"
                                            title="Move to previous stage"
                                          >
                                            <ChevronLeft className="w-3.5 h-3.5" />
                                            <span className="hidden sm:inline">
                                              Prev
                                            </span>
                                          </button>
                                        )}
                                        {col.id !== "done" && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              moveTask(t.id, "next");
                                            }}
                                            className="px-2.5 py-1 rounded-lg bg-[#FFF3EC] hover:bg-[#F36B21] text-[#F36B21] hover:text-white text-[11px] font-semibold flex items-center gap-0.5 transition-all shadow-xs cursor-pointer"
                                            title="Move to next stage"
                                          >
                                            <span>Next</span>
                                            <ChevronRight className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        {col.id === "done" && (
                                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-[11px] font-bold border border-emerald-200">
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            <span>Done</span>
                                          </span>
                                        )}
                                        <button
                                          type="button"
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            handleDeleteTask(t.id, t.title);
                                          }}
                                          className="p-1 rounded-lg text-[#BBBBBB] hover:text-red-500 hover:bg-red-50 transition-colors cursor-pointer"
                                          title="Delete task"
                                          aria-label="Delete task"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </React.Fragment>
                              );
                            })}

                            {colTasks.length === 0 && (
                              <div
                                className={`text-center py-12 px-4 border-2 border-dashed rounded-2xl space-y-2 transition-colors ${
                                  isColumnHovered
                                    ? "border-[#F36B21] bg-white text-[#F36B21]"
                                    : "border-[#EAE2DC] bg-white/50 text-[#888888]"
                                }`}
                              >
                                <span className="text-xs font-semibold block">
                                  {isColumnHovered
                                    ? `Drop to move into ${col.title}`
                                    : "No deliverables in this stage"}
                                </span>
                                <p className="text-[11px] opacity-80">
                                  {isColumnHovered
                                    ? "Release mouse button to sync status"
                                    : kanbanSearch ||
                                        kanbanPriorityFilter !== "All"
                                      ? "Try adjusting your filters"
                                      : "Drag a card here or add a new deliverable"}
                                </p>
                              </div>
                            )}

                            {isColumnHovered &&
                              colTasks.length > 0 &&
                              dragOverTaskId === null && (
                                <div className="py-3 px-4 rounded-2xl border-2 border-dashed border-[#F36B21]/60 bg-white/80 text-center text-xs font-semibold text-[#F36B21]">
                                  Drop here to move into {col.title}
                                </div>
                              )}
                          </div>
                        </div>

                        {/* Column Quick Add Task Footer */}
                        <button
                          onClick={() => {
                            setNewTaskCol(col.id);
                            setIsNewTaskModalOpen(true);
                          }}
                          className="w-full py-2.5 mt-4 rounded-xl border border-dashed border-[#EAE2DC] hover:border-[#F36B21] hover:bg-white text-xs font-semibold text-[#777777] hover:text-[#F36B21] flex items-center justify-center gap-1.5 transition-all cursor-pointer bg-white/60 shadow-xs"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add Deliverable</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* VIEW 3: PROPOSALS & PITCHES */}
            {activeSidebarNav === "proposals" && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                      Candidate Proposals
                    </h2>
                    <p className="text-xs text-[#888888] mt-0.5">
                      Review bids, pitch letters, and technical scope estimates
                      from verified applicants.
                    </p>
                  </div>

                  {/* Filter Pills */}
                  <div className="flex items-center gap-1 bg-white border border-[#EAE2DC] rounded-xl p-1 text-xs shadow-xs">
                    {[
                      "All",
                      "Accepted",
                      "In Review",
                      "Pending",
                      "Shortlisted",
                    ].map((status) => (
                      <button
                        key={status}
                        onClick={() => setProposalFilter(status)}
                        className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                          proposalFilter === status
                            ? "bg-[#FCE2D3] text-[#171717] font-semibold"
                            : "text-[#777777] hover:text-[#171717]"
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  {displayedProposals.length === 0 && (
                    <EmptyState
                      icon={Send}
                      title="No proposals found"
                      message="Bids from candidates will appear here."
                    />
                  )}
                  {displayedProposals.map((prop) => (
                    <div
                      key={prop.id}
                      className="bg-white rounded-3xl border border-[#EAE2DC] hover:border-[#F36B21]/50 p-6 shadow-xs space-y-4 transition-all"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          <img
                            src={
                              prop.candidate?.avatar ||
                              prop.candidate_avatar ||
                              FALLBACK_IMG
                            }
                            alt={
                              prop.candidate?.name ||
                              prop.candidate_name ||
                              "Candidate"
                            }
                            className="w-12 h-12 rounded-full object-cover border-2 border-[#FCE2D3]"
                          />
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="text-sm sm:text-base font-bold text-[#171717]">
                                {prop.candidate?.name || prop.candidate_name}
                              </h3>
                              <span className="flex items-center gap-1 text-xs font-semibold text-amber-500">
                                ★{" "}
                                {prop.candidate?.rating ||
                                  prop.candidate_rating ||
                                  5.0}
                              </span>
                            </div>
                            <p className="text-xs text-[#777777]">
                              {prop.candidate?.title ||
                                prop.candidate_title ||
                                "Specialist"}
                            </p>
                          </div>
                        </div>

                        <div className="text-left sm:text-right">
                          <span className="text-lg font-extrabold text-[#171717]">
                            {prop.bidAmount}
                          </span>
                          <span className="text-xs text-[#888888] block">
                            {prop.duration}
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 rounded-2xl bg-[#FFF9F5] border border-[#F3ECE7] space-y-1">
                        <span className="text-[11px] font-bold text-[#F36B21] uppercase tracking-wider block">
                          Project: {prop.projectTitle}
                        </span>
                        <p className="text-xs text-[#555555] leading-relaxed italic">
                          "{prop.pitch}"
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#F3ECE7]">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              prop.status === "Accepted"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : prop.status === "In Review"
                                  ? "bg-amber-50 text-amber-700 border border-amber-200"
                                  : "bg-slate-50 text-slate-700 border border-slate-200"
                            }`}
                          >
                            ● Status: {prop.status}
                          </span>
                          <span className="text-[11px] text-[#888888]">
                            {prop.submittedDate}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => {
                              setActiveSidebarNav("messages");
                            }}
                            className="px-4 py-2 rounded-full border border-[#EAE2DC] hover:border-[#F36B21] text-xs font-semibold text-[#171717] hover:text-[#F36B21] transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Message</span>
                          </button>
                          {prop.status !== "Accepted" && (
                            <button
                              onClick={() =>
                                handleUpdateProposalStatus(prop.id, "Accepted")
                              }
                              className="px-4 py-2 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold transition-all shadow-xs cursor-pointer"
                            >
                              Accept Proposal
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* VIEW 3B: FREELANCER SUBMITTED PROPOSALS */}
            {activeSidebarNav === "my_proposals" && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                      My Submitted Bids & Proposals
                    </h2>
                    <p className="text-xs text-[#888888] mt-0.5">
                      Track your pitches, client interview requests, and awarded
                      contracts
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => setCurrentPage?.("work")}
                      className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold shadow-md shadow-orange-500/20 shrink-0 transition-transform active:scale-95 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Submit New Proposal</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {myProposalsList.length === 0 && (
                    <EmptyState
                      icon={Send}
                      title="No bids submitted"
                      message="Find a gig and submit your first proposal."
                    />
                  )}
                  {myProposalsList.map((myProp) => (
                    <div
                      key={myProp.id}
                      className="bg-white rounded-3xl border border-[#EAE2DC] hover:border-[#F36B21]/50 p-5 sm:p-6 space-y-4 shadow-xs transition-all"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-[#F3ECE7]">
                        <div className="flex items-center gap-3.5">
                          <img
                            src={
                              myProp.clientAvatar ||
                              myProp.client_avatar ||
                              "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&q=80"
                            }
                            alt={
                              myProp.clientName ||
                              myProp.client_name ||
                              "Client"
                            }
                            className="w-12 h-12 rounded-2xl object-cover border border-[#EAE2DC]"
                          />
                          <div>
                            <h3 className="text-sm sm:text-base font-bold text-[#171717]">
                              {myProp.projectTitle || myProp.project_title}
                            </h3>
                            <p className="text-xs text-[#777777]">
                              Client: {myProp.clientName || myProp.client_name}
                            </p>
                          </div>
                        </div>

                        <div className="text-left sm:text-right">
                          <span className="text-base font-extrabold text-[#171717]">
                            {myProp.bidAmount}
                          </span>
                          <span className="block text-[10px] text-[#888888]">
                            Proposed Duration: {myProp.duration}
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <span className="text-[11px] font-bold text-[#777777] uppercase tracking-wider block">
                          Submitted Pitch:
                        </span>
                        <p className="text-xs text-[#555555] leading-relaxed italic bg-[#FFF9F5] p-3 rounded-2xl border border-[#F3ECE7]">
                          "{myProp.coverLetter}"
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${myProp.statusBadgeColor}`}
                          >
                            ● {myProp.status}
                          </span>
                          <span className="text-[11px] text-[#888888]">
                            Submitted: {myProp.submittedDate}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => setActiveSidebarNav("messages")}
                            className="px-4 py-2 rounded-full border border-[#EAE2DC] hover:border-[#F36B21] text-xs font-semibold text-[#171717] hover:text-[#F36B21] transition-colors flex items-center gap-1.5 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Message Client</span>
                          </button>
                          {(myProp.status.includes("Active") ||
                            myProp.status === "Accepted") && (
                            <button
                              onClick={() => setActiveSidebarNav("contracts")}
                              className="px-4 py-2 rounded-full bg-[#171717] hover:bg-[#F36B21] text-white text-xs font-semibold transition-all shadow-xs cursor-pointer"
                            >
                              View Contract
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* VIEW 4B: FREELANCER EARNINGS & WALLET */}
            {activeSidebarNav === "earnings" && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                      Demo Earnings Ledger
                    </h2>
                    <p className="text-xs text-[#888888] mt-0.5">
                      Simulated balances and milestone records. No real money is
                      held or paid out.
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <button
                      disabled
                      title="Payouts require a payment provider and are not configured"
                      className="flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-gray-400 text-white text-xs font-bold cursor-not-allowed"
                    >
                      <Wallet className="w-4 h-4" />
                      <span>Payouts not configured</span>
                    </button>
                  </div>
                </div>

                {/* 4 Financial Highlight Pods */}
                <div className="grid grid-cols-1 sm:grid-cols-2 2xl:grid-cols-4 gap-4">
                  <div className="bg-white rounded-3xl border border-emerald-200 p-5 space-y-1.5 shadow-xs bg-gradient-to-br from-white to-emerald-50/30 min-w-0 overflow-hidden">
                    <span className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider block">
                      Recorded Balance
                    </span>
                    <span
                      className="text-2xl font-black text-emerald-600 tabular-nums tracking-tight block truncate"
                      title={formatUsd(freelancerBalance)}
                    >
                      {formatUsd(freelancerBalance)}
                    </span>
                    <span className="text-[11px] text-emerald-700 font-medium block">
                      Demo ledger only
                    </span>
                  </div>

                  <div className="bg-white rounded-3xl border border-amber-200 p-5 space-y-1.5 shadow-xs bg-gradient-to-br from-white to-amber-50/30 min-w-0 overflow-hidden">
                    <span className="text-[11px] font-semibold text-amber-800 uppercase tracking-wider block">
                      In Milestone Escrow
                    </span>
                    <span
                      className="text-2xl font-black text-amber-600 tabular-nums tracking-tight block truncate"
                      title={formatUsd(escrowBalance)}
                    >
                      {formatUsd(escrowBalance)}
                    </span>
                    <span className="text-[11px] text-amber-700 font-medium block">
                      No funds are held
                    </span>
                  </div>

                  <div className="bg-white rounded-3xl border border-[#EAE2DC] p-5 space-y-1.5 shadow-xs min-w-0 overflow-hidden">
                    <span className="text-[11px] font-semibold text-[#888888] uppercase tracking-wider block">
                      Total Recorded Earnings
                    </span>
                    <span
                      className="text-2xl font-black text-[#171717] tabular-nums tracking-tight block truncate"
                      title={formatUsd(freelancerTotalEarnings)}
                    >
                      {formatUsd(freelancerTotalEarnings)}
                    </span>
                    <span className="text-[11px] text-emerald-600 font-medium block">
                      ▲ Available + Escrow + Paid
                    </span>
                  </div>

                  <div className="bg-white rounded-3xl border border-[#EAE2DC] p-5 space-y-1.5 shadow-xs min-w-0 overflow-hidden">
                    <span className="text-[11px] font-semibold text-[#888888] uppercase tracking-wider block">
                      Pending Clearance
                    </span>
                    <span
                      className="text-2xl font-black text-slate-700 tabular-nums tracking-tight block truncate"
                      title={formatUsd(pendingClearanceTotal)}
                    >
                      {formatUsd(pendingClearanceTotal)}
                    </span>
                    <span className="text-[11px] text-[#777777] font-medium block">
                      {pendingClearanceCount > 0
                        ? `${pendingClearanceCount} awaiting signoff`
                        : "Escrow review stage"}
                    </span>
                  </div>
                </div>

                {/* Payout History Ledger */}
                <div className="bg-white rounded-3xl border border-[#EAE2DC] p-6 shadow-xs space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#F3ECE7]">
                    <div>
                      <h3 className="text-sm font-bold text-[#171717]">
                        Recent Demo Ledger Entries
                      </h3>
                      <p className="text-xs text-[#888888]">
                        Saved milestone records; no real transfers
                      </p>
                    </div>

                    <button
                      onClick={() => {
                        if (paymentsList[0])
                          setActiveInvoicePayment(paymentsList[0]);
                      }}
                      disabled={paymentsList.length === 0}
                      className="px-4 py-2 rounded-full border border-[#EAE2DC] hover:border-[#F36B21] text-xs font-semibold text-[#171717] hover:text-[#F36B21] transition-colors flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>View Demo Receipt</span>
                    </button>
                  </div>

                  <div className="divide-y divide-[#F3ECE7] text-xs">
                    {[
                      ...walletTransactions.map((wt) => {
                        const isDebit = wt.type === "withdrawal";
                        const methodLabel = formatWalletMethodLabel(wt.method);
                        return {
                          id: wt.id,
                          client: methodLabel,
                          milestone: isDebit
                            ? `Withdrawal via ${methodLabel}`
                            : wt.note || `${wt.type} credit`,
                          project: "Workverse Wallet Ledger",
                          recipient: currentUser?.name || "Current user",
                          amount: `${isDebit ? "-" : "+"}${formatUsd(wt.amount)}`,
                          isDebit,
                          date: formatLedgerDate(wt.created_at),
                        };
                      }),
                      ...paymentsList
                        .filter((p) => p.status === "Released")
                        .map((p) => ({
                          id: p.id,
                          client: p.project,
                          milestone: p.milestone,
                          project: p.project,
                          recipient: p.recipient,
                          amount: p.amount,
                          isDebit: false,
                          date: p.date,
                        })),
                    ].map((tx) => (
                      <div
                        key={tx.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FFF9F5] px-2 rounded-xl transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold shrink-0 ${tx.isDebit ? "bg-amber-50 text-amber-600" : "bg-emerald-50 text-emerald-600"}`}
                          >
                            {tx.isDebit ? (
                              <ArrowUpRight className="w-4 h-4" />
                            ) : (
                              <Check className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <span className="font-bold text-[#171717] block truncate">
                              {tx.milestone}
                            </span>
                            <span className="text-[#777777] text-[11px] block truncate">
                              Source: {tx.client} • Ref: {tx.id}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                          <div className="text-left sm:text-right">
                            <span
                              className={`font-bold block tabular-nums ${tx.isDebit ? "text-amber-700" : "text-emerald-600"}`}
                            >
                              {tx.amount}
                            </span>
                            <span className="text-[10px] text-[#888888]">
                              {tx.date}
                            </span>
                          </div>

                          <button
                            onClick={() => {
                              setActiveInvoicePayment({
                                id: tx.id,
                                project: tx.project || tx.client,
                                recipient:
                                  tx.recipient ||
                                  currentUser?.name ||
                                  "Current user",
                                milestone: tx.milestone,
                                amount: tx.amount,
                                status: "Released",
                                date: tx.date,
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#EAE2DC] hover:border-[#F36B21] text-[11px] font-semibold text-[#777777] hover:text-[#171717] hover:bg-[#FFF3EC] transition-all flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <FileText className="w-3 h-3 text-[#F36B21]" />
                            <span>Invoice</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 5B: FREELANCER PUBLIC PROFILE SHORTCUT */}
            {activeSidebarNav === "profile" && (
              <div className="bg-white rounded-3xl border border-[#EAE2DC] p-6 sm:p-8 shadow-xs space-y-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                    My Public Profile & Reputation
                  </h2>
                  <p className="text-xs text-[#888888] mt-0.5">
                    This is how top clients and hiring managers discover you on
                    Workverse
                  </p>
                </div>

                <div className="p-6 rounded-3xl bg-[#FFF9F5] border border-[#EAE2DC] flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="flex items-center gap-4 min-w-0">
                    <img
                      src={avatarSrc(currentUser?.avatar, currentUser?.name)}
                      alt={currentUser?.name || "Freelancer"}
                      className="w-18 h-18 rounded-2xl object-cover border-2 border-[#F36B21] shadow-md"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-bold text-[#171717]">
                          {currentUser?.name || "Current user"}
                        </h3>
                        <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3EC] text-[#F36B21] text-[10px] font-bold border border-[#FCE2D3]">
                          {currentUser?.verified
                            ? "Verified Talent"
                            : "Profile In Review"}
                        </span>
                      </div>
                      <p className="text-xs text-[#777777] mt-0.5">
                        {currentUser?.title || "Freelancer"}
                      </p>
                      <div className="flex items-center gap-3 pt-1 text-xs text-[#888888]">
                        <span className="text-amber-500 font-bold">
                          ★{" "}
                          {currentUser?.reviews_count > 0
                            ? `${Number(currentUser.rating || 0).toFixed(1)} (${currentUser.reviews_count})`
                            : "No reviews"}
                        </span>
                        <span>•</span>
                        <span className="text-emerald-600 font-semibold">
                          {currentUser?.job_success || "No ratings yet"}
                        </span>
                        <span>•</span>
                        <span className="font-bold text-[#171717]">
                          $
                          {Number(
                            currentUser?.hourly_rate || hourlyRate,
                          ).toFixed(2)}
                          /hr
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-2 shrink-0">
                    <label
                      htmlFor="profile-card-photo-upload"
                      className="inline-flex cursor-pointer items-center gap-2 px-5 py-2.5 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-bold transition-all shadow-md shadow-orange-500/20"
                    >
                      <UploadCloud className="h-4 w-4" />
                      {profilePhotoUploading
                        ? "Uploading Photo…"
                        : "Upload Profile Photo"}
                    </label>
                    <input
                      id="profile-card-photo-upload"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleProfilePhotoSelected}
                      disabled={profilePhotoUploading}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={() => setActiveSidebarNav("settings")}
                      className="px-5 py-2 rounded-full border border-[#EAE2DC] bg-white text-[#171717] hover:border-[#F36B21] text-xs font-semibold transition-colors"
                    >
                      Edit Avatar Style & Profile
                    </button>
                    <p className="text-[11px] text-[#888888]">
                      Optional photo · default avatar stays until you upload
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 3: LIVE MESSAGING WORKSPACE */}
            {activeSidebarNav === "messages" && (
              <div className="bg-white rounded-3xl border border-[#EAE2DC] shadow-xs overflow-hidden flex flex-col md:flex-row h-[600px]">
                {/* Threads Left List */}
                <div className="w-full md:w-64 border-r border-[#EAE2DC] flex flex-col bg-[#FFF9F5]/50">
                  <div className="p-4 border-b border-[#EAE2DC] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-sm font-bold text-[#171717]">
                          Conversations
                        </h3>
                        <p className="text-[11px] text-[#888888]">
                          Team & client feedback threads
                        </p>
                      </div>
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    </div>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={chatThreadSearch}
                        onChange={(e) => setChatThreadSearch(e.target.value)}
                        placeholder="Filter conversations..."
                        className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-white border border-[#EAE2DC] text-[11px] font-medium focus:outline-none focus:border-[#F36B21]"
                      />
                    </div>
                  </div>
                  <div className="flex-1 overflow-y-auto divide-y divide-[#F3ECE7]">
  {messageThreads.length === 0 && (
    <p className="p-4 text-[11px] text-[#888888]">No conversations yet.</p>
  )}
                    {messageThreads
                      .filter(
                        (th) =>
                          !chatThreadSearch ||
                          th.user.name
                            .toLowerCase()
                            .includes(chatThreadSearch.toLowerCase()) ||
                          (th.lastMessage || "")
                            .toLowerCase()
                            .includes(chatThreadSearch.toLowerCase()),
                      )
                      .map((thread) => {
                        const isSelected = thread.id === activeThreadId;
                        return (
                          <button
                            key={thread.id}
                            onClick={() => setActiveThreadId(thread.id)}
                            className={`w-full p-3.5 text-left flex items-start gap-3 transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-white shadow-xs border-l-4 border-l-[#F36B21]"
                                : "hover:bg-white"
                            }`}
                          >
                            <div className="relative shrink-0">
                              <img
                                src={thread.user.avatar || FALLBACK_IMG}
                                alt={thread.user.name}
                                className="w-10 h-10 rounded-full object-cover border border-[#EAE2DC]"
                              />
                              {thread.user.online && (
                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white absolute bottom-0 right-0" />
                              )}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center justify-between">
                                <h4 className="text-xs font-bold text-[#171717] truncate">
                                  {thread.user.name}
                                </h4>
                                <span className="flex items-center gap-1.5 text-[10px] text-[#888888]">
                                  {thread.unread > 0 && (
                                    <span className="rounded-full bg-[#F36B21] px-1.5 py-0.5 font-bold text-white" aria-label={`${thread.unread} unread messages`}>
                                      {thread.unread > 99 ? "99+" : thread.unread}
                                    </span>
                                  )}
                                  {thread.time}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#777777] truncate">
                                {thread.lastMessage}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                  </div>
                </div>

                {/* Chat Right Pane */}
                <div className="flex-1 flex flex-col justify-between bg-white">
                  {/* Chat Top Header */}
                  <div className="p-4 border-b border-[#EAE2DC] flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <img
                        src={activeThread.user.avatar || FALLBACK_IMG}
                        alt={activeThread.user.name}
                        className="w-10 h-10 rounded-full object-cover border border-[#EAE2DC]"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm font-bold text-[#171717]">
                            {activeThread.user.name}
                          </h4>
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-semibold border border-emerald-200">
                            {activeThread.user.online ? "Online" : "Offline"}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#777777]">
                          Project: {activeThread.project}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Messages Bubble Stream */}
                  <div
                    ref={chatScrollRef}
                    className="flex-1 p-5 overflow-y-auto space-y-3.5 bg-[#FFF9F5]/30"
                  >
                    {(activeThread.messages || []).map((msg) => {
                      const isMe = msg.sender === "you";
                      return (
                        <div
                          key={msg.id}
                          className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={`max-w-md p-3.5 rounded-2xl text-xs leading-relaxed ${
                              isMe
                                ? "bg-[#171717] text-white shadow-xs rounded-br-none"
                                : "bg-white border border-[#EAE2DC] text-[#171717] shadow-xs rounded-bl-none"
                            }`}
                          >
                            <p>{msg.text}</p>
                            <span
                              className={`text-[9px] block text-right mt-1.5 ${
                                isMe ? "text-white/60" : "text-[#888888]"
                              }`}
                            >
                              {msg.time}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Quick Client Feedback Action Tags */}
                  <div className="px-4 py-2 border-t border-[#F3ECE7] flex items-center gap-1.5 overflow-x-auto scrollbar-none bg-[#FFF9F5]/40">
                    <span className="text-[10px] font-bold text-[#888888] uppercase tracking-wider shrink-0 mr-1">
                      Quick:
                    </span>
                    {[
                      "✓ Deliverables uploaded for review",
                      "⚡ Ready for QA validation",
                      "💬 Milestone review requested",
                      "💬 Need brief sync on architecture",
                    ].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleSendChatMessage(null, tag)}
                        className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white border border-[#EAE2DC] text-[#666666] hover:border-[#F36B21] hover:text-[#F36B21] whitespace-nowrap cursor-pointer transition-colors shrink-0 shadow-xs"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>

                  {/* Chat Input Bar */}
                  <form
                    onSubmit={handleSendChatMessage}
                    className="p-3 border-t border-[#EAE2DC] flex items-center gap-2"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        triggerToast(
                          "Attachment Selected",
                          "Choose deliverable files to link to this thread.",
                        )
                      }
                      className="w-9 h-9 rounded-full border border-[#EAE2DC] hover:border-[#F36B21] text-[#777777] hover:text-[#F36B21] flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      title="Attach deliverable file"
                      aria-label="Attach deliverable file"
                    >
                      <Paperclip className="w-4 h-4" />
                    </button>
                    <input
                      type="text"
                      value={chatInputText}
                      onChange={(e) => setChatInputText(e.target.value)}
                      placeholder={`Message ${activeThread.user.name.split(" ")[0]}...`}
disabled={messageThreads.length === 0}
                      className="flex-1 px-4 py-2.5 rounded-full bg-[#FFF9F5] border border-[#EAE2DC] text-xs text-[#171717] focus:outline-none focus:border-[#F36B21]"
                    />
                    <button
                      type="submit"
                      aria-label="Send message"
disabled={messageThreads.length === 0}
                      className="w-10 h-10 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white flex items-center justify-center transition-all shadow-md shadow-orange-500/20 active:scale-95 cursor-pointer shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              </div>
            )}

            {/* VIEW 4: FILES & DELIVERABLES */}
            {activeSidebarNav === "files" && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                        Project Deliverables & Files
                      </h2>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3EC] text-[#F36B21] text-xs font-bold border border-[#FCE2D3]">
                        {filesList.length} Files
                      </span>
                    </div>
                    <p className="text-xs text-[#888888] mt-0.5">
                      Project files, source archives, and demo receipts in one
                      place.
                    </p>
                  </div>
                  <button
                    onClick={() => {
  setNewFileName("");
  setNewFileSize("");
  setSelectedUploadFile(null);
  setIsUploadModalOpen(true);
}}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold shadow-md shadow-orange-500/20 shrink-0 transition-transform active:scale-95 cursor-pointer"
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>Upload Deliverable</span>
                  </button>
                </div>

                {/* File Category Filter Tabs */}
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {[
                    "All",
                    "PDF Documents",
                    "Figma & Design",
                    "Code Archives",
                    "Receipts",
                  ].map((cat) => {
                    const isSelected = fileCategoryFilter === cat;
                    return (
                      <button
                        key={cat}
                        onClick={() => setFileCategoryFilter(cat)}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-[#171717] text-white shadow-xs"
                            : "bg-white border border-[#EAE2DC] text-[#777777] hover:border-[#F36B21] hover:text-[#171717]"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                <div className="bg-white rounded-3xl border border-[#EAE2DC] shadow-xs overflow-hidden">
                  <div className="divide-y divide-[#F3ECE7]">
                    {filesList.length === 0 && (
                      <EmptyState
                        icon={Folder}
                        title="No files yet"
                        message="Upload a deliverable to see it here."
                      />
                    )}
                    {filesList
                      .filter((f) => {
                        if (fileCategoryFilter === "All") return true;
                        if (fileCategoryFilter === "PDF Documents")
                          return (
                            f.name.toLowerCase().endsWith(".pdf") ||
                            f.type === "pdf"
                          );
                        if (fileCategoryFilter === "Figma & Design")
                          return (
                            f.name.toLowerCase().endsWith(".fig") ||
                            f.type === "figma"
                          );
                        if (fileCategoryFilter === "Code Archives")
                          return (
                            f.name.toLowerCase().endsWith(".zip") ||
                            f.type === "archive"
                          );
                        if (fileCategoryFilter === "Receipts")
                          return (
                            f.name.toLowerCase().includes("receipt") ||
                            f.name.toLowerCase().includes("signoff")
                          );
                        return true;
                      })
                      .map((file) => (
                        <div
                          key={file.id}
                          className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFF9F5]/40 transition-colors"
                        >
                          <div className="flex items-center gap-3.5">
                            <div className="w-11 h-11 rounded-2xl bg-[#FFF3EC] border border-[#FCE2D3] flex items-center justify-center text-[#F36B21] shrink-0">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div>
                              <h4 className="text-xs sm:text-sm font-bold text-[#171717]">
                                {file.name}
                              </h4>
                              <div className="flex items-center gap-3 text-[11px] text-[#888888] pt-0.5">
                                <span>{file.project}</span>
                                <span>•</span>
                                <span>{file.size}</span>
                                <span>•</span>
                                <span>
                                  Uploaded by{" "}
                                  {file.uploadedBy ||
                                    file.uploaded_by ||
                                    "Workverse"}{" "}
                                  ({file.date})
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 self-start sm:self-auto">
                            <button
                              onClick={() => handleDownloadStoredFile(file)}
                              className="px-4 py-2 rounded-full border border-[#EAE2DC] hover:border-[#F36B21] hover:text-[#F36B21] bg-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Download</span>
                            </button>
                            <button
                              onClick={() =>
                                handleDeleteFile(file.id, file.name)
                              }
                              className="p-2 rounded-full border border-[#EAE2DC] hover:border-red-300 hover:bg-red-50 text-[#888888] hover:text-red-600 transition-colors cursor-pointer"
                              title="Delete file"
                              aria-label="Delete file"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 5: TEAM & COLLABORATORS */}
            {activeSidebarNav === "team" && (
              <div className="space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                      Squad Members & Team
                    </h2>
                    <p className="text-xs text-[#888888] mt-0.5">
                      Manage project assignments, member access levels, and
                      billing authorizations.
                    </p>
                  </div>
                  <button
                    onClick={() => setIsInviteModalOpen(true)}
                    className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold shadow-md shadow-orange-500/20 shrink-0 transition-transform active:scale-95 cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Invite Contributor</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {teamList.length === 0 && (
                    <div className="md:col-span-2">
                      <EmptyState
                        icon={Users}
                        title="No team members yet"
                        message="Invite a contributor to build your squad."
                      />
                    </div>
                  )}
                  {teamList.map((member) => (
                    <div
                      key={member.id}
                      className="bg-white rounded-3xl border border-[#EAE2DC] hover:border-[#F36B21]/50 p-5 shadow-xs flex items-center justify-between gap-4 transition-all"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={member.avatar || FALLBACK_IMG}
                          alt={member.name}
                          className="w-12 h-12 rounded-full object-cover border-2 border-[#FCE2D3]"
                        />
                        <div>
                          <h4 className="text-sm font-bold text-[#171717]">
                            {member.name}
                          </h4>
                          <p className="text-xs text-[#777777]">
                            {member.role}
                          </p>
                          <span className="text-[10px] text-[#F36B21] font-semibold block mt-0.5">
                            {member.project}
                          </span>
                        </div>
                      </div>

                      <div className="text-right space-y-1">
                        <span className="text-xs font-extrabold text-[#171717]">
                          {member.hourly}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#FFF3EC] text-[#F36B21] border border-[#FCE2D3] block font-semibold">
                          {member.permission}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* VIEW 6: ESCROW & PAYMENTS */}
            {activeSidebarNav === "payments" && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
                  <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                      Demo Payments
                    </h2>
                    <p className="text-xs text-[#888888] mt-0.5">
                      Simulated milestone states and downloadable demo records.
                      No real funds move.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleExportFinancials}
                      disabled={isExportingCsv}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#EAE2DC] bg-white hover:bg-[#FFF9F5] hover:border-[#F36B21] text-xs font-semibold text-[#171717] shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                      title="Download CSV Statement"
                    >
                      <Download
                        className={`w-3.5 h-3.5 text-[#F36B21] ${isExportingCsv ? "animate-bounce" : ""}`}
                      />
                      <span>
                        {isExportingCsv ? "Exporting..." : "Export CSV"}
                      </span>
                    </button>

                    <div className="flex items-center gap-1 bg-white border border-[#EAE2DC] rounded-xl p-1 text-xs shadow-xs">
                      {["All", "Released", "In Escrow", "Pending Approval"].map(
                        (st) => (
                          <button
                            key={st}
                            onClick={() => setPaymentFilter(st)}
                            className={`px-3 py-1 rounded-lg font-medium transition-colors cursor-pointer ${
                              paymentFilter === st
                                ? "bg-[#FCE2D3] text-[#171717] font-semibold"
                                : "text-[#777777] hover:text-[#171717]"
                            }`}
                          >
                            {st}
                          </button>
                        ),
                      )}
                    </div>
                  </div>
                </div>

                {/* Top Balances Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-5 rounded-3xl bg-white border border-[#EAE2DC] shadow-xs space-y-1 min-w-0 overflow-hidden">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#888888] block">
                      Escrow Holding
                    </span>
                    <div className="text-2xl font-extrabold text-[#171717] tabular-nums truncate">
                      {formatUsd(clientEscrowHolding)}
                    </div>
                    <span className="text-[10px] text-amber-700 font-semibold">
                      Demo records only · no funds held
                    </span>
                  </div>
                  <div className="p-5 rounded-3xl bg-white border border-[#EAE2DC] shadow-xs space-y-1 min-w-0 overflow-hidden">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#888888] block">
                      Released to Date
                    </span>
                    <div className="text-2xl font-extrabold text-[#171717] tabular-nums truncate">
                      {formatUsd(clientReleasedTotal)}
                    </div>
                    <span className="text-[10px] text-[#777777]">
                      {clientReleasedCount} Completed Milestone
                      {clientReleasedCount === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="p-5 rounded-3xl bg-white border border-[#EAE2DC] shadow-xs space-y-1 min-w-0 overflow-hidden">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#888888] block">
                      Pending Approval
                    </span>
                    <div className="text-2xl font-extrabold text-[#F36B21] tabular-nums truncate">
                      {formatUsd(pendingClearanceTotal)}
                    </div>
                    <span className="text-[10px] text-amber-600 font-semibold">
                      {pendingClearanceCount} Awaiting Signoff
                    </span>
                  </div>
                </div>

                {/* Payments Ledger */}
                <div className="bg-white rounded-3xl border border-[#EAE2DC] shadow-xs overflow-hidden">
                  <div className="divide-y divide-[#F3ECE7]">
                    {displayedPayments.length === 0 && (
                      <EmptyState
                        icon={CreditCard}
                        title="No payment records"
                        message="Milestone payment records will appear here."
                      />
                    )}
                    {displayedPayments.map((pay) => (
                      <div
                        key={pay.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FFF9F5]/40 transition-colors"
                      >
                        <div className="space-y-1">
                          <h4 className="text-xs sm:text-sm font-bold text-[#171717]">
                            {pay.milestone}
                          </h4>
                          <div className="flex items-center gap-3 text-[11px] text-[#777777]">
                            <span className="font-semibold text-[#171717]">
                              Recipient: {pay.recipient}
                            </span>
                            <span>•</span>
                            <span>{pay.project}</span>
                            <span>•</span>
                            <span>{pay.date}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-4">
                          <div className="text-right">
                            <span className="text-base font-extrabold text-[#171717]">
                              {pay.amount}
                            </span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full block font-semibold border ${
                                pay.status === "Released"
                                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                  : pay.status === "In Escrow"
                                    ? "bg-[#FFF3EC] text-[#F36B21] border-[#FCE2D3]"
                                    : "bg-amber-50 text-amber-700 border-amber-200"
                              }`}
                            >
                              {pay.status}
                            </span>
                          </div>

                          {pay.status === "In Escrow" ||
                          pay.status === "Pending Approval" ? (
                            <button
                              onClick={() => setReleaseConfirmPayment(pay)}
                              className="px-4 py-2 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Record Demo Release</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => setActiveInvoicePayment(pay)}
                              className="px-3.5 py-1.5 rounded-full border border-[#EAE2DC] hover:border-[#F36B21] text-xs font-semibold text-[#777777] hover:text-[#171717] flex items-center gap-1.5 cursor-pointer hover:bg-[#FFF3EC] transition-all"
                            >
                              <FileText className="w-3.5 h-3.5 text-[#F36B21]" />
                              <span>View Demo Record</span>
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* VIEW 7: WORKSPACE SETTINGS */}
            {activeSidebarNav === "settings" && (
              <div className="bg-white rounded-3xl border border-[#EAE2DC] p-6 sm:p-8 shadow-xs space-y-6">
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-[#171717]">
                    Workspace Settings
                  </h2>
                  <p className="text-xs text-[#888888] mt-0.5">
                    Manage your profile and workspace defaults.
                  </p>
                </div>

                {settingsSuccess && (
                  <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center gap-2.5 text-xs font-medium text-emerald-800">
                    <Check className="w-4 h-4 text-emerald-600" />
                    <span>Workspace configuration saved successfully.</span>
                  </div>
                )}

                <form onSubmit={handleSaveSettings} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                        Your Name
                      </label>
                      <input
                        type="text"
                        required
                        value={profileName}
                        onChange={(e) => {
                          const nextName = e.target.value;
                          setProfileName(nextName);
                          setProfileAvatar((current) => {
                            const style = avatarStyleFromUrl(current);
                            return style ? avatarUrl(nextName, style) : current;
                          });
                        }}
                        className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                        Professional Title
                      </label>
                      <input
                        type="text"
                        value={profileTitle}
                        onChange={(e) => setProfileTitle(e.target.value)}
                        className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#171717]">
                      Your Avatar
                    </label>
                    <p className="text-xs text-[#777777]">
                      A face is suggested from familiar first names. Choose the
                      look you prefer, or add your own photo.
                    </p>
                    <div className="flex flex-wrap items-center gap-4">
                      <img
                        src={avatarSrc(profileAvatar, profileName)}
                        alt="Current avatar preview"
                        className="h-20 w-20 rounded-2xl border-2 border-[#F36B21] bg-[#FFF3EC] object-cover"
                      />
                      <div className="space-y-1.5">
                        <label
                          htmlFor="profile-photo-upload"
                          className="inline-flex cursor-pointer items-center rounded-full bg-[#171717] px-4 py-2 text-xs font-semibold text-white hover:bg-[#F36B21]"
                        >
                          {profilePhotoUploading
                            ? "Uploading…"
                            : "Choose Photo"}
                        </label>
                        <input
                          id="profile-photo-upload"
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleProfilePhotoSelected}
                          disabled={profilePhotoUploading}
                          className="sr-only"
                        />
                        <p className="text-[11px] text-[#888888]">
                          JPEG, PNG, or WebP · 2 MB max
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {[
                        { style: "masculine", label: "Masculine" },
                        { style: "feminine", label: "Feminine" },
                        { style: "neutral", label: "Neutral" },
                      ].map(({ style, label }) => (
                        <button
                          key={style}
                          type="button"
                          onClick={() =>
                            setProfileAvatar(avatarUrl(profileName, style))
                          }
                          aria-pressed={selectedAvatarStyle === style}
                          className={`flex items-center gap-2 rounded-2xl border px-3 py-2 text-xs font-semibold transition-colors ${selectedAvatarStyle === style ? "border-[#F36B21] bg-[#FFF3EC] text-[#C94C0C]" : "border-[#EAE2DC] text-[#555555] hover:border-[#F36B21]"}`}
                        >
                          <img
                            src={avatarUrl(profileName, style)}
                            alt=""
                            className="h-9 w-9 rounded-xl"
                          />
                          {label}
                        </button>
                      ))}
                    </div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#171717]">
                      Or use a photo URL
                    </label>
                    <input
                      type="url"
                      value={selectedAvatarStyle ? "" : profileAvatar}
                      onChange={(e) =>
                        setProfileAvatar(
                          e.target.value || avatarUrl(profileName, "neutral"),
                        )
                      }
                      placeholder="https://example.com/profile.jpg"
                      className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                    />
                  </div>

                  {userRole === "freelancer" && (
                    <div>
                      <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                        Hourly Rate (USD)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={hourlyRate}
                        onChange={(e) => setHourlyRate(Number(e.target.value))}
                        className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                      Workspace Name
                    </label>
                    <input
                      type="text"
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                      Billing & Invoicing Email
                    </label>
                    <input
                      type="email"
                      value={billingEmail}
                      onChange={(e) => setBillingEmail(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                      Email Digest
                    </label>
                    <select
                      value={emailDigest}
                      onChange={(e) => setEmailDigest(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                    >
                      <option value="Daily">Daily</option>
                      <option value="Weekly">Weekly</option>
                      <option value="Never">Never</option>
                    </select>
                  </div>

                  <p className="pt-4 border-t border-[#F3ECE7] text-xs text-[#777777]">
                    Payments and milestone releases here are simulated. This
                    workspace does not hold funds or enforce payout
                    authentication.
                  </p>

                  {/* Escrow Dispute & Mediation Resolution Card */}
                  <div className="pt-4 border-t border-[#F3ECE7]">
                    <div className="p-4 rounded-2xl bg-[#FFF3EC]/60 border border-[#FCE2D3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h4 className="text-xs font-bold text-[#171717] flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4 text-[#F36B21]" />
                          <span>Dispute Center</span>
                        </h4>
                        <p className="text-[11px] text-[#777777] mt-0.5">
                          Record a contract concern for review in this demo
                          workspace.
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={disputeOptions.length === 0}
                        onClick={() => setIsDisputeModalOpen(true)}
                        className="px-4 py-2 rounded-full border border-[#F36B21] text-[#F36B21] hover:bg-[#F36B21] hover:text-white disabled:opacity-50 disabled:cursor-not-allowed text-xs font-bold transition-all whitespace-nowrap cursor-pointer shadow-xs self-start sm:self-auto"
                      >
                        File Mediation Claim
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={profilePhotoUploading || isSavingSettings}
                      className="px-6 py-2.5 rounded-full bg-[#171717] hover:bg-[#F36B21] text-white text-xs font-semibold transition-all shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isSavingSettings ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* 3. Right Sidebar: Role-Specific Telemetry (Client vs Freelancer) */}
          {activeSidebarNav !== "kanban" && (
            <div className="lg:col-span-3 min-w-0 space-y-5 animate-in fade-in duration-200">
              {userRole === "client" ? (
                <>
                  {/* Client Card 1: Project Overview (Donut Chart & Legend) */}
                  <div className="bg-white rounded-3xl border border-[#EAE2DC] p-5 space-y-4 shadow-xs">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#171717] flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-[#F36B21]" />
                      <span>Project Overview</span>
                    </h3>

                    {/* Ring / Donut Chart Visualization */}
                    <div className="flex items-center justify-center py-2">
                      <div className="relative w-32 h-32 flex items-center justify-center">
                        <svg
                          className="w-full h-full -rotate-90"
                          viewBox="0 0 100 100"
                        >
                          <circle
                            cx="50"
                            cy="50"
                            r="40"
                            stroke="#F36B21"
                            strokeWidth="10"
                            strokeDasharray={`${inProgressLength} ${circumference}`}
                            strokeDashoffset="0"
                            strokeLinecap="round"
                            fill="none"
                          />

                          <circle
                            cx="50"
                            cy="50"
                            r="40"
                            stroke="#FBBF24"
                            strokeWidth="10"
                            strokeDasharray={`${inReviewLength} ${circumference}`}
                            strokeDashoffset={-inProgressLength}
                            strokeLinecap="round"
                            fill="none"
                          />

                          <circle
                            cx="50"
                            cy="50"
                            r="40"
                            stroke="#94A3B8"
                            strokeWidth="10"
                            strokeDasharray={`${completedLength} ${circumference}`}
                            strokeDashoffset={
                              -(inProgressLength + inReviewLength)
                            }
                            strokeLinecap="round"
                            fill="none"
                          />
                        </svg>
                        <div className="absolute text-center">
                          <span className="text-2xl font-extrabold text-[#171717]">
                            {projectList.length}
                          </span>
                          <p className="text-[10px] text-[#777777] font-medium">
                            Projects
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Donut Legend */}
                    <div className="space-y-2 pt-2 border-t border-[#F3ECE7] text-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-[#F36B21]" />
                          <span className="text-[#777777]">In Progress</span>
                        </div>
                        <span className="font-bold text-[#171717]">
                          {
                            projectList.filter(
                              (p) => p.status === "In Progress",
                            ).length
                          }
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                          <span className="text-[#777777]">In Review</span>
                        </div>
                        <span className="font-bold text-[#171717]">
                          {
                            projectList.filter((p) => p.status === "In Review")
                              .length
                          }
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
                          <span className="text-[#777777]">Completed</span>
                        </div>
                        <span className="font-bold text-[#171717]">
                          {
                            projectList.filter((p) => p.status === "Completed")
                              .length
                          }
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Client Card 2: Upcoming Deadlines */}
                  <div className="bg-white rounded-3xl border border-[#EAE2DC] p-5 space-y-3 shadow-xs">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#171717] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#F36B21]" />
                      <span>Upcoming Deadlines</span>
                    </h3>

                    <div className="space-y-2.5 pt-1 text-xs">
                      {projectList
                        .filter((p) => p.status !== "Completed")
                        .slice(0, 3)
                        .map((p, idx) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC]"
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-2">
                              <span
                                className={`w-2.5 h-2.5 rounded-full shrink-0 ${idx === 0 ? "bg-[#F36B21]" : "bg-amber-500"}`}
                              />
                              <span className="font-semibold text-[#171717] truncate">
                                {p.title}
                              </span>
                            </div>
                            <span className="text-[10px] font-medium text-[#777777] shrink-0">
                              {p.deadline}
                            </span>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* Client Card 3: Quick Workflow Boost */}
                  <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#FFF3EC] to-[#FCE2D3] border border-[#FCE2D3] p-5 shadow-xs">
                    <div className="space-y-2 relative z-10">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#F36B21]">
                        <Zap className="w-4 h-4" />
                        <span>Boost Your Workflow</span>
                      </div>
                      <p className="text-xs text-[#666666] leading-relaxed">
                        Use collaboration tools, track milestones, and review
                        demo payment records.
                      </p>
                      <button
                        onClick={() => setIsNewProjectModalOpen(true)}
                        className="px-4 py-1.5 rounded-full bg-[#F36B21] text-white text-xs font-semibold hover:bg-[#e05e16] transition-colors shadow-xs mt-2 flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>Start a Project</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Freelancer Card 1: Escrow & Available Funds Widget */}
                  <div className="bg-white rounded-3xl border border-[#EAE2DC] p-5 space-y-4 shadow-xs min-w-0 overflow-hidden">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#171717] flex items-center gap-1.5 min-w-0">
                      <Wallet className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span className="truncate">Wallet & Escrow Balance</span>
                    </h3>

                    {/* Live Proportional Ring Visualization */}
                    <div className="flex items-center justify-center py-2">
                      <div className="relative w-32 h-32 flex items-center justify-center">
                        <svg
                          className="w-full h-full -rotate-90"
                          viewBox="0 0 100 100"
                        >
                          <circle
                            cx="50"
                            cy="50"
                            r="40"
                            stroke="#FFF3EC"
                            strokeWidth="10"
                            fill="none"
                          />
                          {escrowArc > 0 && (
                            <circle
                              cx="50"
                              cy="50"
                              r="40"
                              stroke="#F59E0B"
                              strokeWidth="10"
                              strokeDasharray={`${escrowArc.toFixed(2)} ${donutCircumference}`}
                              strokeDashoffset={(-availableArc).toFixed(2)}
                              strokeLinecap="round"
                              fill="none"
                            />
                          )}
                          {availableArc > 0 && (
                            <circle
                              cx="50"
                              cy="50"
                              r="40"
                              stroke="#10B981"
                              strokeWidth="10"
                              strokeDasharray={`${Math.max(availableArc, 6).toFixed(2)} ${donutCircumference}`}
                              strokeDashoffset="0"
                              strokeLinecap="round"
                              fill="none"
                            />
                          )}
                        </svg>
                        <div className="absolute text-center px-2 max-w-[92px]">
                          <span className="text-sm font-black text-emerald-600 tabular-nums block truncate">
                            {formatUsd(freelancerBalance)}
                          </span>
                          <p className="text-[9px] text-[#777777] font-semibold uppercase tracking-wide">
                            Available
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[#F3ECE7] text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
                          <span className="text-[#777777] truncate">
                            Recorded Balance
                          </span>
                        </div>
                        <span className="font-bold text-emerald-600 tabular-nums shrink-0">
                          {formatUsd(freelancerBalance)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0" />
                          <span className="text-[#777777] truncate">
                            Tracked Milestones
                          </span>
                        </div>
                        <span className="font-bold text-amber-600 tabular-nums shrink-0">
                          {formatUsd(escrowBalance)}
                        </span>
                      </div>
                    </div>

                    <button
                      disabled
                      title="Payouts require a separate provider integration"
                      className="w-full py-2.5 px-3 rounded-xl bg-gray-400 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-not-allowed"
                    >
                      <Wallet className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Payouts not configured</span>
                    </button>
                  </div>

                  {/* Freelancer Card 2: Upcoming Contract Deadlines */}
                  <div className="bg-white rounded-3xl border border-[#EAE2DC] p-5 space-y-3 shadow-xs">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#171717] flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#F36B21]" />
                      <span>Contract Milestones Due</span>
                    </h3>

                    <div className="space-y-2.5 pt-1 text-xs">
                      {freelancerContracts.slice(0, 3).map((c, idx) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between p-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC]"
                        >
                          <div className="flex items-center gap-2 min-w-0 pr-2">
                            <span
                              className={`w-2.5 h-2.5 rounded-full shrink-0 ${idx === 0 ? "bg-[#F36B21]" : "bg-slate-400"}`}
                            />
                            <span className="font-semibold text-[#171717] truncate">
                              {c.title}
                            </span>
                          </div>
                          <span className="text-[10px] font-bold text-amber-600 shrink-0">
                            {c.deadline}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Freelancer Card 3: Reputation & Badges */}
                  <div className="relative rounded-3xl overflow-hidden bg-gradient-to-br from-[#171717] to-[#262626] text-white p-5 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="px-2.5 py-0.5 rounded-full bg-white/10 text-[#FCE2D3] text-[10px] font-bold border border-white/15">
                        {currentUser?.verified
                          ? "Verified Talent"
                          : "Profile In Review"}
                      </span>
                      <span className="text-amber-400 font-bold text-xs">
                        ★{" "}
                        {currentUser?.reviews_count > 0
                          ? Number(currentUser.rating || 0).toFixed(1)
                          : "New"}
                      </span>
                    </div>

                    <div>
                      <h4 className="text-sm font-bold text-white">
                        {freelancerReputationLabel}
                      </h4>
                      <p className="text-[11px] text-white/70 mt-0.5">
                        {currentUser?.reviews_count > 0
                          ? `${currentUser.reviews_count} verified review${currentUser.reviews_count === 1 ? "" : "s"} and ${currentUser.completed_projects || 0} completed project${currentUser.completed_projects === 1 ? "" : "s"}.`
                          : "Complete projects and collect verified client reviews to build your reputation."}
                      </p>
                    </div>

                    <button
                      onClick={openMyPublicProfile}
                      className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Public Profile</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ========================================================
          MODAL 1: CREATE NEW PROJECT (3-STEP WIZARD)
      ======================================================== */}
      {isNewProjectModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => {
            setIsNewProjectModalOpen(false);
            setWizardStep(1);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div
            className="relative w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-[#EAE2DC] p-6 sm:p-8 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header & Step Tracker */}
            <div className="flex items-start justify-between border-b border-[#F3ECE7] pb-4">
              <div className="space-y-1">
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3EC] text-[#F36B21] text-xs font-semibold border border-[#FCE2D3]">
                  Project Setup Wizard
                </span>
                <h3 className="text-xl font-bold text-[#171717]">
                  {wizardStep === 1 && "Step 1: Scope & Role Identity"}
                  {wizardStep === 2 && "Step 2: Milestone Schedule"}
                  {wizardStep === 3 && "Step 3: Budget Review"}
                </h3>
              </div>
              <button
                onClick={() => {
                  setIsNewProjectModalOpen(false);
                  setWizardStep(1);
                }}
                aria-label="Close dialog"
                className="p-1.5 rounded-full text-[#777777] hover:text-[#171717] hover:bg-[#FFF3EC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Step Indicators */}
            <div className="flex items-center justify-between gap-2 px-1">
              {[
                { s: 1, label: "Scope" },
                { s: 2, label: "Milestones" },
                { s: 3, label: "Budget" },
              ].map((st) => (
                <div key={st.s} className="flex items-center gap-2 flex-1">
                  <div
                    className={`w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                      wizardStep === st.s
                        ? "bg-[#F36B21] text-white shadow-xs"
                        : wizardStep > st.s
                          ? "bg-emerald-500 text-white"
                          : "bg-[#FFF3EC] text-[#888888]"
                    }`}
                  >
                    {wizardStep > st.s ? "✓" : st.s}
                  </div>
                  <span className="text-xs font-semibold text-[#171717] hidden sm:inline">
                    {st.label}
                  </span>
                  {st.s < 3 && (
                    <div className="flex-1 h-0.5 bg-[#EAE2DC] mx-1" />
                  )}
                </div>
              ))}
            </div>

            {/* STEP 1: Basic Scope */}
            {wizardStep === 1 && (
              <div className="space-y-4 animate-in fade-in duration-150">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                    Project Initiative Title
                  </label>
                  <input
                    type="text"
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Next.js SaaS Analytics Platform"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-sm font-semibold focus:outline-none focus:border-[#F36B21]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                      Domain Category
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                    >
                      <option value="Web Development">Web Development</option>
                      <option value="UI/UX Design">UI/UX Design</option>
                      <option value="Data & AI">Data & AI</option>
                      <option value="Marketing">Marketing</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                      Target Completion Date
                    </label>
                    <input
                      type="text"
                      value={newDeadline}
                      onChange={(e) => setNewDeadline(e.target.value)}
placeholder="e.g. Jan 31, 2027"
                      className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                    Technical Scope & Deliverables
                  </label>
                  <textarea
                    rows={3}
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="Provide overview, tech stack requirements, and key architectural criteria..."
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs focus:outline-none focus:border-[#F36B21] leading-relaxed"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setIsNewProjectModalOpen(false)}
                    className="px-4 py-2 rounded-full text-xs font-semibold text-[#777777] hover:text-[#171717] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!newTitle.trim()}
                    onClick={() => setWizardStep(2)}
                    className="flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#171717] hover:bg-[#F36B21] disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                  >
                    <span>Next: Milestones</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: Milestones Breakdown */}
            {wizardStep === 2 && (
              <div className="space-y-4 animate-in fade-in duration-150">
                <p className="text-xs text-[#777777]">
                  Define the milestone phases for this project.
                </p>

                <div className="space-y-3">
                  {[
                    {
                      n: 1,
                      name: m1Name,
                      setName: setM1Name,
                      pct: m1Pct,
                      setPct: setM1Pct,
                    },
                    {
                      n: 2,
                      name: m2Name,
                      setName: setM2Name,
                      pct: m2Pct,
                      setPct: setM2Pct,
                    },
                    {
                      n: 3,
                      name: m3Name,
                      setName: setM3Name,
                      pct: m3Pct,
                      setPct: setM3Pct,
                    },
                  ].map((m) => (
                    <div
                      key={m.n}
                      className="p-3.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs font-bold text-[#171717]">
                        <span>Milestone {m.n}</span>
                        <label className="flex items-center gap-1 text-[#F36B21]">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={m.pct}
                            onChange={(e) => m.setPct(e.target.value)}
                            aria-label={`Milestone ${m.n} percentage`}
                            className="w-16 px-2 py-1 rounded-lg bg-white border border-[#EAE2DC] text-xs font-bold text-right focus:outline-none focus:border-[#F36B21]"
                          />
                          <span>%</span>
                        </label>
                      </div>
                      <input
                        type="text"
                        value={m.name}
                        onChange={(e) => m.setName(e.target.value)}
                        className="w-full px-3 py-1.5 rounded-xl bg-white border border-[#EAE2DC] text-xs font-semibold"
                      />
                    </div>
                  ))}
                </div>

                <div className="p-3 rounded-xl bg-[#FFF3EC] border border-[#FCE2D3] space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#171717]">
                    <span>Total Milestone Allocation</span>
                    <span className="text-[#F36B21]">{milestoneTotal}%</span>
                  </div>

                  <div className="w-full h-2 rounded-full bg-white overflow-hidden flex">
                    <div
                      className="bg-[#F36B21] transition-all"
                      style={{ width: `${Number(m1Pct)}%` }}
                    />
                    <div
                      className="bg-amber-400 transition-all"
                      style={{ width: `${Number(m2Pct)}%` }}
                    />
                    <div
                      className="bg-emerald-500 transition-all"
                      style={{ width: `${Number(m3Pct)}%` }}
                    />
                  </div>

                  <p
                    className={`text-[11px] font-semibold text-center ${
                      milestoneTotal === 100
                        ? "text-emerald-700"
                        : "text-red-600"
                    }`}
                  >
                    {milestoneTotal === 100
                      ? "✓ Milestone allocation is balanced"
                      : "⚠ Total allocation must equal 100%"}
                  </p>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(1)}
                    className="px-4 py-2 rounded-full text-xs font-semibold text-[#777777] hover:text-[#171717] cursor-pointer"
                  >
                    ← Back
                  </button>
                  <button
                    type="button"
                    disabled={milestoneTotal !== 100}
                    onClick={() => setWizardStep(3)}
                    className="flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#171717] hover:bg-[#F36B21] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-xs transition-all cursor-pointer"
                  >
                    <span>Next: Budget Review</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: Budget & Escrow Confirmation */}
            {wizardStep === 3 && (
              <form
                onSubmit={handleCreateProject}
                className="space-y-4 animate-in fade-in duration-150"
              >
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                    Total Contract Budget (USD)
                  </label>
                  <input
                    type="text"
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value)}
                    placeholder="$2,500"
                    className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-base font-extrabold text-[#171717] focus:outline-none focus:border-[#F36B21]"
                  />
                </div>

                <div className="p-4 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#171717]">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Demo Budget Tracking</span>
                  </div>
                  <p className="text-[11px] text-[#777777] leading-relaxed">
                    Creating a project records its budget and milestones. No
                    funds are collected or held.
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={() => setWizardStep(2)}
                    className="px-4 py-2 rounded-full text-xs font-semibold text-[#777777] hover:text-[#171717] cursor-pointer"
                  >
                    ← Back
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingProject}
                    className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-bold shadow-md shadow-orange-500/25 active:scale-95 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <span>
                      {isCreatingProject ? "Creating..." : "Create Project"}
                    </span>
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 2: UPLOAD DELIVERABLE FILE
      ======================================================== */}
      {isUploadModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsUploadModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#EAE2DC] p-6 sm:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3EC] text-[#F36B21] text-xs font-semibold border border-[#FCE2D3]">
                  Deliverable Upload
                </span>
                <h3 className="text-lg font-bold text-[#171717] mt-1.5">
                  Upload Project Asset
                </h3>
                <p className="text-xs text-[#777777]">
                  Add Figma exports, PR bundles, or signed receipts.
                </p>
              </div>
              <button
                onClick={() => setIsUploadModalOpen(false)}
                aria-label="Close dialog"
                className="p-1 rounded-full text-[#777777] hover:text-[#171717] hover:bg-[#FFF3EC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUploadFileSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  File Name
                </label>
                <input
                  type="text"
                  required
                  value={newFileName}
                  onChange={(e) => setNewFileName(e.target.value)}
                  placeholder="e.g. Nextjs_Sprint_2_Milestone_Signoff.pdf"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Assigned Project
                </label>
                <select
                  value={newFileProject}
                  onChange={(e) => setNewFileProject(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                >
                  {uploadProjectOptions.map((item) => (
                    <option key={item.id} value={item.title}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Selected File Size
                </label>
                <input
                  type="text"
                  readOnly
                  value={
                    selectedUploadFile ? newFileSize : "Choose a file below"
                  }
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold text-[#777777]"
                />
              </div>

              <div className="border-2 border-dashed border-[#FCE2D3] rounded-2xl p-5 text-center bg-[#FFF9F5] transition-colors hover:bg-[#FFF3EC]/40">
                <UploadCloud className="w-8 h-8 text-[#F36B21] mx-auto mb-2" />
                <p className="text-xs font-semibold text-[#171717]">
                  {newFileName
                    ? `Ready: ${newFileName} (${newFileSize})`
                    : "Choose a file below"}
                </p>
                <label className="mt-3 inline-flex cursor-pointer items-center rounded-full bg-white px-4 py-2 text-[11px] font-bold text-[#F36B21] border border-[#FCE2D3] hover:bg-[#FFF3EC]">
                  Choose file
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0] || null;
                      if (file && file.size > 10 * 1024 * 1024) {
                        triggerToast(
                          "File Too Large",
                          "Local uploads are limited to 10 MB.",
                          "error",
                        );
                        e.target.value = "";
                        return;
                      }
                      const allowedExt = [
                        "pdf",
                        "fig",
                        "zip",
                        "png",
                        "jpg",
                        "jpeg",
                        "webp",
                        "txt",
                        "doc",
                        "docx",
                        "xlsx",
                        "csv",
                      ];
                      const ext = file
                        ? file.name.split(".").pop().toLowerCase()
                        : "";
                      if (file && !allowedExt.includes(ext)) {
                        triggerToast(
                          "Unsupported File Type",
                          "Upload a PDF, Figma, ZIP, image, document or spreadsheet file.",
                          "error",
                        );
                        e.target.value = "";
                        return;
                      }
                      setSelectedUploadFile(file);
                      if (file) {
                        setNewFileName(file.name);
                        setNewFileSize(
                          `${(file.size / 1024 / 1024).toFixed(2)} MB`,
                        );
                      }
                    }}
                  />
                </label>
                <p className="text-[10px] text-[#888888] mt-2">
                  Files are stored in the workspace database. Maximum 10 MB.
                </p>
                {isUploadingFile && (
                  <div className="mt-3 w-full bg-[#EAE2DC] rounded-full h-1.5 overflow-hidden">
                    <div className="bg-[#F36B21] h-1.5 rounded-full animate-pulse w-3/4" />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[#777777] hover:text-[#171717] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploadingFile}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span>
                    {isUploadingFile ? "Uploading..." : "Upload File"}
                  </span>
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 3: INVITE CONTRIBUTOR
      ======================================================== */}
      {isInviteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setIsInviteModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-150"
        >
          <div
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#EAE2DC] p-6 sm:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3EC] text-[#F36B21] text-xs font-semibold border border-[#FCE2D3]">
                  Squad Invite
                </span>
                <h3 className="text-lg font-bold text-[#171717] mt-1.5">
                  Invite Team Contributor
                </h3>
                <p className="text-xs text-[#777777]">
                  Grant workspace access and assign deliverables.
                </p>
              </div>
              <button
                onClick={() => setIsInviteModalOpen(false)}
                aria-label="Close dialog"
                className="p-1 rounded-full text-[#777777] hover:text-[#171717] hover:bg-[#FFF3EC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleInviteSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Contributor Email
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="e.g. dev@company.com"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Role Title
                </label>
                <input
                  type="text"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  placeholder="e.g. Senior Frontend Architect"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Assign to Project
                </label>
                <select
                  value={inviteProject}
                  onChange={(e) => setInviteProject(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                >
                  {projectList.map((project) => (
                    <option key={project.id} value={project.title}>
                      {project.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsInviteModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[#777777] hover:text-[#171717] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isInviting}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold shadow-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span>{isInviting ? "Sending..." : "Send Invitation"}</span>
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          ESCROW MILESTONE RELEASE & APPROVAL DIALOG
      ======================================================== */}

      {releaseConfirmPayment && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setReleaseConfirmPayment(null)}
        >
          <div
            className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-[#EAE2DC] p-6 sm:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200">
                  Demo Milestone Release
                </span>
                <h3 className="text-lg font-bold text-[#171717] mt-1.5">
                  Approve Deliverable & Record Release
                </h3>
                <p className="text-xs text-[#777777]">
                  This updates a demo payment record. No funds move.
                </p>
              </div>
              <button
                onClick={() => setReleaseConfirmPayment(null)}
                aria-label="Close dialog"
                className="p-1 rounded-full text-[#777777] hover:text-[#171717] hover:bg-[#FFF3EC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#777777]">Deliverable Item</span>
                <span className="text-xs font-bold text-[#171717]">
                  {releaseConfirmPayment.project}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-[#777777]">
                  Beneficiary Contractor
                </span>
                <span className="text-xs font-bold text-[#171717]">
                  {releaseConfirmPayment.recipient}
                </span>
              </div>
              <div className="border-t border-[#F3ECE7] pt-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#171717]">
                  Recorded Milestone Amount
                </span>
                <span className="text-base font-black text-[#171717] tabular-nums">
                  {releaseConfirmPayment.amount}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#777777]">
                <span>Money transferred</span>
                <span className="font-semibold text-emerald-600">
                  $0.00 (Demo only)
                </span>
              </div>
              <div className="border-t border-[#F3ECE7] pt-2 flex items-center justify-between">
                <span className="text-xs font-bold text-[#171717]">
                  Demo Release Amount
                </span>
                <span className="text-lg font-black text-[#F36B21] tabular-nums">
                  {releaseConfirmPayment.amount}
                </span>
              </div>
            </div>

            <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-[#FFF3EC]/60 border border-[#FCE2D3] cursor-pointer">
              <input
                type="checkbox"
                checked={generateReceiptOnRelease}
                onChange={(e) => setGenerateReceiptOnRelease(e.target.checked)}
                className="w-4 h-4 rounded text-[#F36B21] accent-[#F36B21]"
              />
              <span className="text-xs font-semibold text-[#171717]">
                Download a demo milestone record after release
              </span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setReleaseConfirmPayment(null)}
                className="px-4 py-2 rounded-full text-xs font-semibold text-[#777777] hover:text-[#171717] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isReleasingMilestone}
                onClick={async () => {
                  setIsReleasingMilestone(true);
                  const released = await handleReleaseEscrow(
                    releaseConfirmPayment.id,
                  );
                  if (released && generateReceiptOnRelease) {
                    handleSimulateDownload(
                      `Escrow_Release_Receipt_${releaseConfirmPayment.id}.txt`,
                      `WORKVERSE DEMO RELEASE RECORD\nPayment ID: ${releaseConfirmPayment.id}\nRecipient: ${releaseConfirmPayment.recipient}\nAmount: ${releaseConfirmPayment.amount}\nStatus: RELEASED (demo)\nTimestamp: ${new Date().toISOString()}\nNo real funds were collected or transferred.`,
                    );
                  }
                  setIsReleasingMilestone(false);
                  if (released) setReleaseConfirmPayment(null);
                }}
                className="px-6 py-2.5 rounded-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all cursor-pointer flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>
                  {isReleasingMilestone ? "Saving..." : "Confirm Demo Release"}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 4: DEMO PAYMENT RECORD
      ======================================================== */}
      {activeInvoicePayment && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setActiveInvoicePayment(null)}
        >
          <div
            className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-[#EAE2DC] p-6 sm:p-8 space-y-6 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Invoice Top Strip */}
            <div className="flex items-start justify-between border-b border-[#F3ECE7] pb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#F36B21] to-[#E0560E] flex items-center justify-center text-white shadow-md">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[#171717]">
                    Workverse Demo Payment Record
                  </h3>
                  <p className="text-xs text-[#777777]">
                    For workspace tracking only; not a tax invoice or proof of
                    payment.
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="text-xs font-mono font-bold text-[#F36B21] block">
                  {activeInvoicePayment.id}
                </span>
                <span className="text-[10px] text-[#888888]">
                  Recorded: {activeInvoicePayment.date}
                </span>
              </div>
            </div>

            {/* Client / Contractor Dossier */}
            <div className="grid grid-cols-2 gap-4 p-4 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs">
              <div>
                <span className="text-[10px] uppercase font-bold text-[#888888]">
                  Project
                </span>
                <p className="font-bold text-[#171717] mt-0.5">
                  {activeInvoicePayment.project}
                </p>
                <p className="text-[#777777]">Demo workspace record</p>
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold text-[#888888]">
                  Recorded Recipient
                </span>
                <p className="font-bold text-[#171717] mt-0.5">
                  {activeInvoicePayment.recipient}
                </p>
                <p className="text-[#777777]">No payment transferred</p>
              </div>
            </div>

            {/* Financial Ledger Table */}
            <div className="border border-[#EAE2DC] rounded-2xl overflow-hidden text-xs">
              <div className="bg-[#FFF9F5] px-4 py-2.5 font-bold text-[#171717] grid grid-cols-12 gap-2 border-b border-[#EAE2DC]">
                <span className="col-span-6">Milestone Deliverable</span>
                <span className="col-span-3 text-center">Status</span>
                <span className="col-span-3 text-right">Net Amount</span>
              </div>
              <div className="p-4 grid grid-cols-12 gap-2 items-center">
                <div className="col-span-6 space-y-0.5">
                  <span className="font-bold text-[#171717]">
                    {activeInvoicePayment.milestone}
                  </span>
                  <p className="text-[10px] text-[#777777]">
                    {activeInvoicePayment.project}
                  </p>
                </div>
                <div className="col-span-3 text-center">
                  <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold border border-emerald-200">
                    {activeInvoicePayment.status}
                  </span>
                </div>
                <div className="col-span-3 text-right font-extrabold text-[#171717] text-sm">
                  {activeInvoicePayment.amount}
                </div>
              </div>
            </div>

            {/* Demo record identifier */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-[#666666] flex items-center justify-between">
              <span className="flex items-center gap-1.5 font-mono">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>Record ID: {activeInvoicePayment.id}</span>
              </span>
              <span className="text-emerald-700 font-semibold">Demo only</span>
            </div>

            {/* Actions */}
            <div className="flex items-center justify-between pt-2">
              <button
                onClick={() => setActiveInvoicePayment(null)}
                className="px-4 py-2 rounded-full text-xs font-semibold text-[#777777] hover:text-[#171717] cursor-pointer"
              >
                Close
              </button>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    handleSimulateDownload(
                      `Demo_Payment_${activeInvoicePayment.id}.txt`,
                      `WORKVERSE DEMO PAYMENT RECORD\nPayment ID: ${activeInvoicePayment.id}\nProject: ${activeInvoicePayment.project}\nMilestone: ${activeInvoicePayment.milestone}\nRecipient: ${activeInvoicePayment.recipient}\nRecorded amount: ${activeInvoicePayment.amount}\nStatus: ${activeInvoicePayment.status}\nNo real funds were collected or transferred. This is not a tax invoice.`,
                    );
                    setActiveInvoicePayment(null);
                  }}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#171717] hover:bg-[#F36B21] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download TXT</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================
          MODAL 5: ADD TASK TO KANBAN BOARD
      ======================================================== */}
      {isNewTaskModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setIsNewTaskModalOpen(false)}
        >
          <div
            className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#EAE2DC] p-6 sm:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FFF3EC] text-[#F36B21] text-xs font-semibold border border-[#FCE2D3]">
                  Sprint Task
                </span>
                <h3 className="text-lg font-bold text-[#171717] mt-1.5">
                  Add Task to Board
                </h3>
              </div>
              <button
                onClick={() => setIsNewTaskModalOpen(false)}
                aria-label="Close dialog"
                className="p-1 rounded-full text-[#777777] hover:text-[#171717] hover:bg-[#FFF3EC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Task Title
                </label>
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="e.g. Optimize Lighthouse score to 95+"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Associated Project
                </label>
                <select
                  value={newTaskProject}
                  onChange={(e) => setNewTaskProject(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                >
                  {projectList.map((p) => (
                    <option key={p.id} value={p.title}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Assign Team Member
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {workspaceMembers.map((member, idx) => (
                    <button
                      key={`${member.name}-${idx}`}
                      type="button"
                      onClick={() => setNewTaskAssigneeIndex(idx)}
                      className={`flex items-center gap-2 p-2 rounded-xl border text-left transition-all cursor-pointer ${
                        newTaskAssigneeIndex === idx
                          ? "border-[#F36B21] bg-[#FFF3EC]/60 ring-1 ring-[#F36B21]"
                          : "border-[#EAE2DC] bg-[#FFF9F5] hover:border-[#FCE2D3]"
                      }`}
                    >
                      <img
                        src={member.avatar || FALLBACK_IMG}
                        alt={member.name}
                        className="w-7 h-7 rounded-full object-cover shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#171717] truncate">
                          {member.name}
                        </p>
                        <p className="text-[10px] text-[#777777] truncate">
                          {member.role}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                    Target Column
                  </label>
                  <select
                    value={newTaskCol}
                    onChange={(e) => setNewTaskCol(e.target.value)}
                    className="w-full px-3 py-2 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold"
                  >
                    <option value="backlog">Backlog</option>
                    <option value="progress">In Development</option>
                    <option value="review">Milestone Review</option>
                    <option value="done">Approved & Released</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                    Priority Tier
                  </label>
                  <select
                    value={newTaskPriority}
                    onChange={(e) => setNewTaskPriority(e.target.value)}
                    className="w-full px-3 py-2 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold"
                  >
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#171717]">
                    Task Checklist ({newTaskSubtasksList.length})
                  </label>
                  <span className="text-[11px] text-[#777777]">
                    Optional milestone subtasks
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={subtaskInput}
                    onChange={(e) => setSubtaskInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        if (subtaskInput.trim()) {
                          setNewTaskSubtasksList((prev) => [
                            ...prev,
                            subtaskInput.trim(),
                          ]);
                          setSubtaskInput("");
                        }
                      }
                    }}
                    placeholder="Add subtask (e.g. Implement unit tests)"
                    className="flex-1 px-3.5 py-2 rounded-xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-medium focus:outline-none focus:border-[#F36B21]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (subtaskInput.trim()) {
                        setNewTaskSubtasksList((prev) => [
                          ...prev,
                          subtaskInput.trim(),
                        ]);
                        setSubtaskInput("");
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-[#171717] text-white text-xs font-bold hover:bg-[#333333] cursor-pointer shrink-0"
                  >
                    + Add
                  </button>
                </div>
                {newTaskSubtasksList.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {newTaskSubtasksList.map((item, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFF3EC] text-[#F36B21] border border-[#FCE2D3] text-[11px] font-semibold"
                      >
                        <span>✓ {item}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setNewTaskSubtasksList((prev) =>
                              prev.filter((_, i) => i !== idx),
                            )
                          }
                          className="text-[#F36B21] hover:text-[#171717] cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Estimated Effort (Hours)
                </label>
                <input
                  type="text"
                  value={newTaskEstimate}
                  onChange={(e) => setNewTaskEstimate(e.target.value)}
                  placeholder="e.g. 6 hrs"
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsNewTaskModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[#777777] hover:text-[#171717] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreatingTask}
                  className="px-6 py-2.5 rounded-full bg-[#F36B21] hover:bg-[#e05e16] text-white text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isCreatingTask ? "Adding..." : "Add Card"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================
          ESCROW DISPUTE RESOLUTION MODAL
      ======================================================== */}
      {isDisputeModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={() => setIsDisputeModalOpen(false)}
        >
          <div
            className="relative w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-[#EAE2DC] p-6 sm:p-8 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 text-xs font-semibold border border-red-200">
                  Demo Dispute Record
                </span>
                <h3 className="text-lg font-bold text-[#171717] mt-1.5">
                  File Mediation Claim
                </h3>
                <p className="text-xs text-[#777777]">
                  Record a concern about this contract for review.
                </p>
              </div>
              <button
                onClick={() => setIsDisputeModalOpen(false)}
                aria-label="Close dialog"
                className="p-1 rounded-full text-[#777777] hover:text-[#171717] hover:bg-[#FFF3EC] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitDispute} className="space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Select Project / Contract Under Dispute
                </label>
                <select
                  value={selectedDisputeTitle}
                  onChange={(e) => setDisputeContract(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                >
                  {disputeOptions.map((o) => (
                    <option key={o.id} value={o.title}>
                      {o.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Dispute Category
                </label>
                <select
                  value={disputeReason}
                  onChange={(e) => setDisputeReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-semibold focus:outline-none focus:border-[#F36B21]"
                >
                  <option value="Deliverable Specs Discrepancy">
                    Deliverable Specs Discrepancy
                  </option>
                  <option value="Milestone Deadline Default">
                    Milestone Deadline Default
                  </option>
                  <option value="Quality Defects / Unresolved Bugs">
                    Quality Defects / Unresolved Bugs
                  </option>
                  <option value="Communication Breakdown">
                    Communication Breakdown
                  </option>
                  <option value="Contractual Scope Creep">
                    Contractual Scope Creep
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-[#171717] mb-1.5">
                  Claim Summary & Evidence
                </label>
                <textarea
                  required
                  rows={4}
                  value={disputeNotes}
                  onChange={(e) => setDisputeNotes(e.target.value)}
                  placeholder="Detail the deliverable discrepancy, expected milestone criteria, and references to project files..."
                  className="w-full px-4 py-2.5 rounded-2xl bg-[#FFF9F5] border border-[#EAE2DC] text-xs font-medium focus:outline-none focus:border-[#F36B21]"
                />
              </div>

              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  This claim is saved in this demo workspace.
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsDisputeModalOpen(false)}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-[#777777] hover:text-[#171717] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingDispute}
                  className="px-6 py-2.5 rounded-full bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-red-600/20 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  <ShieldAlert className="w-4 h-4" />
                  <span>
                    {isSubmittingDispute
                      ? "Registering Claim..."
                      : "Submit Mediation Claim"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CONTRACT MILESTONES & PROGRESS DRAWER */}
      {selectedContractModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
          onClick={closeContractModal}
        >
          <div
            className="relative w-full max-w-xl bg-white rounded-3xl border border-[#EAE2DC] shadow-2xl p-6 sm:p-7 space-y-6 max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-4 border-b border-[#F3ECE7] pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#FFF3EC] text-[#F36B21] border border-[#FCE2D3] uppercase tracking-wide mb-1.5">
                  <FolderKanban className="w-3 h-3" />
                  <span>Contract Terms & Milestone</span>
                </div>
                <h3 className="text-lg sm:text-xl font-bold text-[#171717]">
                  {selectedContractModal.title}
                </h3>
                <p className="text-xs text-[#777777] mt-0.5">
                  Client:{" "}
                  <strong className="text-[#171717]">
                    {selectedContractModal.client?.name ||
                      selectedContractModal.client_name}
                  </strong>{" "}
                  {selectedContractModal.client?.company
                    ? `(${selectedContractModal.client.company})`
                    : ""}
                </p>
              </div>
              <button
                onClick={closeContractModal}
                aria-label="Close contract modal"
                className="w-8 h-8 rounded-full border border-[#EAE2DC] hover:border-[#F36B21] flex items-center justify-center text-[#777777] hover:text-[#171717] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Financial Overview Cards */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3.5 rounded-2xl bg-[#FFF9F5] border border-[#FCE2D3] text-center">
                <div className="text-[10px] uppercase font-bold text-[#888888]">
                  Rate / Budget
                </div>
                <div className="text-sm sm:text-base font-extrabold text-[#171717] mt-0.5">
                  {selectedContractModal.rate}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-center">
                <div className="text-[10px] uppercase font-bold text-emerald-700">
                  Total Earned
                </div>
                <div className="text-sm sm:text-base font-extrabold text-emerald-800 mt-0.5">
                  {selectedContractModal.totalEarned ||
                    selectedContractModal.total_earned ||
                    "$0.00"}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-center">
                <div className="text-[10px] uppercase font-bold text-amber-700">
                  Escrow Locked
                </div>
                <div className="text-sm sm:text-base font-extrabold text-amber-800 mt-0.5">
                  {selectedContractModal.escrowLocked ||
                    selectedContractModal.escrow_locked ||
                    "$0.00"}
                </div>
              </div>
            </div>

            {/* Current Milestone Detail */}
            <div className="p-4 rounded-2xl bg-[#FFF9F5]/80 border border-[#EAE2DC] space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#171717] flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-[#F36B21]" />
                  Active Deliverable Phase
                </span>
                <span className="text-xs font-semibold text-[#F36B21]">
                  Due: {selectedContractModal.deadline}
                </span>
              </div>
              <p className="text-xs text-[#555555]">
                {selectedContractModal.currentMilestone ||
                  selectedContractModal.current_milestone ||
                  "Phase 1 Milestone Deliverables"}
              </p>
              <div className="text-[11px] text-[#888888]">
                Milestones Status:{" "}
                <strong className="text-[#171717]">
                  {selectedContractModal.milestonesCount || "1 of 3 approved"}
                </strong>
              </div>
            </div>

            <div className="space-y-4 border-t border-[#F3ECE7] pt-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-[#171717]">Milestone Delivery & Review</h4>
                <span className="text-[11px] text-[#777777]">{milestoneSubmissions.length} submission(s)</span>
              </div>

              {isMilestoneLoading ? (
                <div className="rounded-2xl border border-[#EAE2DC] p-4 text-xs text-[#777777]">Loading submission history...</div>
              ) : (
                <>
                  {userRole === "freelancer" && (
                    <div className="rounded-2xl border border-[#EAE2DC] p-4 space-y-3">
                      <label className="block text-xs font-bold text-[#171717]" htmlFor="milestone-description">Work description</label>
                      <textarea
                        id="milestone-description"
                        value={milestoneDescription}
                        onChange={(e) => setMilestoneDescription(e.target.value)}
                        maxLength={5000}
                        rows={4}
                        placeholder="Describe completed work, key results, and instructions..."
                        className="w-full rounded-xl border border-[#E3DDD8] px-3 py-2.5 text-xs outline-none focus:border-[#F36B21]"
                      />
                      <div>
                        <div className="text-[11px] font-bold text-[#555555] mb-2">Attach project files</div>
                        <div className="max-h-28 overflow-y-auto space-y-1">
                          {milestoneProjectFiles.length === 0 ? (
                            <p className="text-[11px] text-[#888888]">No files available for this contract project.</p>
                          ) : milestoneProjectFiles.map((file) => (
                            <label key={file.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-[#FFF9F5] text-xs">
                              <input
                                type="checkbox"
                                checked={milestoneFileIds.includes(file.id)}
                                onChange={(e) => setMilestoneFileIds((ids) => e.target.checked ? [...ids, file.id] : ids.filter((id) => id !== file.id))}
                                className="accent-[#F36B21]"
                              />
                              <Paperclip className="w-3 h-3 text-[#F36B21]" />
                              <span className="truncate">{file.name}</span>
                            </label>
                          ))}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isMilestoneSubmitting}
                        onClick={handleSubmitMilestone}
                        className="w-full rounded-xl bg-[#F36B21] hover:bg-[#D95616] disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-white"
                      >
                        {isMilestoneSubmitting ? "Submitting..." : "Submit Milestone"}
                      </button>
                    </div>
                  )}

                  {userRole === "client" && milestoneSubmissions[0]?.status === "Submitted" && (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                      <div className="text-xs font-bold text-amber-900">Version {milestoneSubmissions[0].version} awaiting review</div>
                      <p className="text-xs whitespace-pre-wrap text-[#555555]">{milestoneSubmissions[0].description}</p>
                      {milestoneSubmissions[0].attachments?.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {milestoneSubmissions[0].attachments.map((file) => (
                            <button
                              key={file.id}
                              type="button"
                              onClick={() => handleDownloadStoredFile(file)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3DDD8] bg-white px-2.5 py-1.5 text-[11px] font-semibold"
                            >
                              <Download className="w-3 h-3" /> {file.name}
                            </button>
                          ))}
                        </div>
                      )}
                      <textarea
                        value={milestoneReviewComment}
                        onChange={(e) => setMilestoneReviewComment(e.target.value)}
                        maxLength={5000}
                        rows={3}
                        placeholder="Revision instructions (required when requesting changes)"
                        className="w-full rounded-xl border border-amber-200 px-3 py-2 text-xs outline-none"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button type="button" disabled={isMilestoneSubmitting} onClick={() => handleReviewMilestone(milestoneSubmissions[0].id, "Approved")} className="rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 px-3 py-2.5 text-xs font-bold text-white">Approve</button>
                        <button type="button" disabled={isMilestoneSubmitting} onClick={() => handleReviewMilestone(milestoneSubmissions[0].id, "Revision Requested")} className="rounded-xl border border-amber-300 bg-white hover:bg-amber-100 disabled:opacity-50 px-3 py-2.5 text-xs font-bold text-amber-900">Request Revision</button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    {milestoneSubmissions.length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-[#DDD3CC] p-4 text-center text-xs text-[#888888]">No submissions for this milestone yet.</div>
                    ) : milestoneSubmissions.map((submission) => (
                      <div key={submission.id} className="rounded-2xl border border-[#EAE2DC] p-3.5 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#171717]">Version {submission.version}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${submission.status === "Approved" ? "bg-emerald-100 text-emerald-700" : submission.status === "Revision Requested" ? "bg-amber-100 text-amber-800" : "bg-[#FFF3EC] text-[#C45418]"}`}>{submission.status}</span>
                        </div>
                        <p className="text-[11px] text-[#666666] whitespace-pre-wrap">{submission.description}</p>
                        <p className="text-[10px] text-[#999999]">Submitted {new Date(submission.created_at).toLocaleString()}</p>
                        {submission.attachments?.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {submission.attachments.map((file) => (
                              <button key={file.id} type="button" onClick={() => handleDownloadStoredFile(file)} className="inline-flex items-center gap-1 rounded-lg border border-[#EAE2DC] px-2 py-1 text-[10px] text-[#555555]">
                                <Download className="w-3 h-3" /> {file.name}
                              </button>
                            ))}
                          </div>
                        )}
                        {submission.review && (
                          <div className="rounded-xl bg-[#F8F5F2] p-2.5 text-[11px] text-[#555555]">
                            <strong>{submission.review.decision}</strong>
                            {submission.review.comment ? ` — ${submission.review.comment}` : ""}
                            <div className="mt-1 text-[10px] text-[#999999]">{submission.review.reviewer_name} · {new Date(submission.review.created_at).toLocaleString()}</div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Progress Percentage & Status Updater */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-[#171717]">
                <span>Milestone Completion Progress</span>
                <span className="text-[#F36B21]">
                  {selectedContractModal.progress}%
                </span>
              </div>
              <div className="w-full h-2 bg-[#FFF3EC] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#F36B21] rounded-full transition-all duration-300"
                  style={{ width: `${selectedContractModal.progress}%` }}
                />
              </div>

              {/* Progress Presets */}
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] text-[#777777] font-medium mr-1">
                  Quick Set:
                </span>
                {[25, 50, 75, 100].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    disabled={isUpdatingContract}
                    onClick={() =>
                      handleUpdateContractProgress(
                        selectedContractModal.id,
                        pct,
                        pct === 100 ? "Completed" : "In Progress",
                      )
                    }
                    className={`px-3 py-1 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      selectedContractModal.progress === pct
                        ? "bg-[#171717] text-white border-[#171717]"
                        : "bg-white border-[#EAE2DC] text-[#666666] hover:border-[#F36B21] hover:text-[#171717]"
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>

            {/* Status Actions */}
            <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#F3ECE7]">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isUpdatingContract}
                  onClick={() =>
                    handleUpdateContractProgress(
                      selectedContractModal.id,
                      selectedContractModal.progress,
                      "In Review",
                    )
                  }
                  className="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold transition-colors cursor-pointer"
                >
                  Submit for Review
                </button>
                <button
                  type="button"
                  disabled={isUpdatingContract}
                  onClick={() =>
                    handleUpdateContractProgress(
                      selectedContractModal.id,
                      100,
                      "Completed",
                    )
                  }
                  className="px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold transition-colors cursor-pointer"
                >
                  Mark Completed
                </button>
              </div>

              <button
                type="button"
                onClick={closeContractModal}
                className="px-4 py-2 rounded-xl bg-[#171717] text-white text-xs font-semibold hover:bg-[#333333] transition-colors cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Animated Toast Notification */}
      {toast && (
        <div className="fixed top-20 right-6 z-50 bg-[#171717] text-white px-5 py-3.5 rounded-2xl shadow-2xl flex items-center gap-3 border border-white/10 animate-in slide-in-from-top-4 duration-200">
          <div
            className={`w-6 h-6 rounded-full flex items-center justify-center text-white shrink-0 ${toast.type === "error" ? "bg-red-500" : "bg-[#F36B21]"}`}
          >
            {toast.type === "error" ? (
              <AlertCircle className="w-3.5 h-3.5 stroke-[2.5]" />
            ) : (
              <Check className="w-3.5 h-3.5 stroke-[3]" />
            )}
          </div>
          <div>
            <h5 className="text-xs font-bold text-white">{toast.title}</h5>
            <p className="text-[11px] text-white/80">{toast.message}</p>
          </div>
        </div>
      )}
    </div>
  );
}
