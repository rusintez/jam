import type {
  IOnboarding,
  IOnboardingPatch,
  ISetupHelp,
  ISetupPreferencesPatch,
  ISetupSuggestion,
  IWorkspaceSetup,
  IThreadStyleGuideResponse,
  IWorkspaceStyleGuideBuildResponse,
  IWorkspaceStyleGuideInput,
  IWorkspaceStyleGuideResponse,
  IWorkspaceStyleGuideUrlInput,
} from "@uikit/shell-api/contracts";
import {
  zAccountEvent,
  zThreadEvent,
  zWorkspaceEvent,
  type IAccountEvent,
  type IApprovalPolicy,
  type IAuditList,
  type IAuthProviders,
  type IInviteAcceptResult,
  type IInviteInput,
  type IInvitePreview,
  type IInviteSummary,
  type IMcpToken,
  type IMcpTokenCreated,
  type IMcpTokenRevoked,
  type IMeResponse,
  type IPushConfig,
  type IPushSubscribeInput,
  type IPushSubscribeResult,
  type IPushTestResult,
  type ISandboxSummary,
  type IShellTab,
  type ISendMessageInput,
  type ISendMessageResult,
  type IThreadEvent,
  type IThreadMessagePage,
  type IThreadModeInput,
  type IThreadModelInput,
  type IThreadSnapshot,
  type IThreadSuggestions,
  type IThreadSummary,
  type IUpdateResourceInput,
  type IUpdateThreadInput,
  type IUploadFileResult,
  type IUserSessions,
  type IWorkspaceDesktopSession,
  type IWorkspaceDesktopState,
  type IWorkspaceEvent,
  type IWorkspaceFileContent,
  type IWorkspaceFiles,
  type IWorkspaceModelInput,
  type IArtifactComment,
  type IArtifactCommentInput,
  type IArtifactCommentUpdate,
  type IArtifactDetail,
  type IArtifactList,
  type IArtifactRenameInput,
  type IFileArtifactResult,
  type IProject,
  type IProjectCreateInput,
  type IProjectReorderInput,
  type IGoogleConnectStatus,
  type IMicrosoftConnectStatus,
  type IProjectStyleGuideInput,
  type IProjectStyleGuideList,
  type IProjectUpdateInput,
  type IProjectStyleGuideResponse,
  type IRemoveThreadMemberResult,
  type IResource,
  type IResourceDetail,
  type IResourceLinkAccess,
  type ISite,
  type ISiteInput,
  type ISiteList,
  type ISiteUpdateInput,
  type IScheduleList,
  type ISkill,
  type ISkillInput,
  type ISkills,
  type ISpeechConfig,
  type ISpeechLanguage,
  type ISpeechTranscription,
  type IWorkspaceSchedules,
  type IWorkspaceRuntime,
  type IWorkspaceSummary,
  type IWorkspaceTeam,
  type IWorkspaceHome,
} from "@uikit/shell-api/contracts";
import { createBoardTransport } from "./boards";
import type { IShellTransport } from "./types";

const jsonHeaders = { "content-type": "application/json" };

type IShellHttpError = Error & { status?: number };

const responseJson = async <T>(response: Response): Promise<T> => {
  const data = (await response.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!response.ok) {
    const error = new Error(
      data?.error ?? `Request failed (${response.status})`,
    ) as IShellHttpError;
    error.status = response.status;
    throw error;
  }
  if (data === null) throw new Error("Empty response");
  return data;
};

export const authStatusOf = (error: unknown) =>
  error instanceof Error ? (error as IShellHttpError).status : undefined;

const wsUrl = (path: string) =>
  `${globalThis.location.protocol === "https:" ? "wss:" : "ws:"}//${globalThis.location.host}${path}`;

const reconnectable = <T>(
  url: string,
  parse: (value: unknown) => T | null,
  onEvent: (event: T) => void,
  after: () => number,
) => {
  let closed = false;
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const connect = () => {
    if (closed) return;
    const target = `${url}${url.includes("?") ? "&" : "?"}after=${after()}`;
    socket = new WebSocket(target);
    socket.addEventListener("message", event => {
      try {
        const parsed = parse(JSON.parse(String(event.data)));
        if (parsed) onEvent(parsed);
      } catch {
        // Ignore malformed frames.
      }
    });
    socket.addEventListener("close", () => {
      if (closed) return;
      timer = setTimeout(connect, 900);
    });
  };
  connect();
  return () => {
    closed = true;
    if (timer) clearTimeout(timer);
    socket?.close();
  };
};

const makeRequester = (baseUrl: string) => {
  const api = (path: string, init?: RequestInit) =>
    fetch(`${baseUrl}${path}`, { credentials: "include", ...init });
  return <T>(path: string, init?: RequestInit): Promise<T> =>
    api(path, init).then(responseJson<T>);
};

const createHttpAuth = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    getAuthProviders: () => requestJson<IAuthProviders>("/api/auth/providers"),
    devSignIn: () =>
      requestJson<void>("/api/auth/dev-login", { method: "POST" }),
    signOut: async () => {
      await requestJson("/api/auth/logout", { method: "POST" });
    },
    getInvitePreview: (token: string) =>
      requestJson<IInvitePreview>(`/api/invites/${encodeURIComponent(token)}`),
    acceptInvite: (token: string) =>
      requestJson<IInviteAcceptResult>(
        `/api/invites/${encodeURIComponent(token)}/accept`,
        { method: "POST" },
      ),
  };
};

const markInboxReadRequest = (
  requestJson: <T>(path: string, init?: RequestInit) => Promise<T>,
  threadId: string,
  readThrough: number,
) =>
  requestJson<void>(`/api/shell/threads/${encodeURIComponent(threadId)}/read`, {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ readThrough }),
  });

const createHttpSession = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    getMe: () => requestJson<IMeResponse>("/api/shell/me"),
    listSessions: () => requestJson<IUserSessions>("/api/shell/sessions"),
    revokeSession: async (sessionId: string) => {
      await requestJson(
        `/api/shell/sessions/${encodeURIComponent(sessionId)}`,
        { method: "DELETE" },
      );
    },
    revokeOtherSessions: () =>
      requestJson<{ revoked: number }>("/api/shell/sessions/revoke-others", {
        method: "POST",
      }),
    listWorkspace: (workspaceId: string) =>
      requestJson<IWorkspaceHome>(
        `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/home`,
      ),
    markInboxRead: (threadId: string, readThrough: number) =>
      markInboxReadRequest(requestJson, threadId, readThrough),
    getThreadSnapshot: (threadId: string) =>
      requestJson<IThreadSnapshot>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/snapshot`,
      ),
    getThreadSuggestions: (threadId: string) =>
      requestJson<IThreadSuggestions>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/suggestions`,
      ),
    getThreadMessages: (
      threadId: string,
      options?: { before?: number; limit?: number },
    ) => {
      const params = new URLSearchParams();
      if (options?.before !== undefined) {
        params.set("before", String(options.before));
      }
      if (options?.limit !== undefined) {
        params.set("limit", String(options.limit));
      }
      const query = params.toString();
      return requestJson<IThreadMessagePage>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/messages${query ? `?${query}` : ""}`,
      );
    },
  };
};

const createHttpOnboarding = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    assistSetup: (id: string, input: ISetupHelp) =>
      requestJson<{ suggestion: ISetupSuggestion | null }>(
        `/api/shell/workspaces/${encodeURIComponent(id)}/onboarding/assist`,
        { method: "POST", headers: jsonHeaders, body: JSON.stringify(input) },
      ).then(result => result.suggestion),
    getOnboarding: (id: string) =>
      requestJson<IOnboarding>(
        `/api/shell/workspaces/${encodeURIComponent(id)}/onboarding`,
      ),
    saveOnboarding: (id: string, input: IOnboardingPatch) =>
      requestJson<IOnboarding>(
        `/api/shell/workspaces/${encodeURIComponent(id)}/onboarding`,
        { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(input) },
      ),
  };
};

const createHttpSetup = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    getWorkspaceSetup: (id: string) =>
      requestJson<IWorkspaceSetup>(
        `/api/shell/workspaces/${encodeURIComponent(id)}/setup`,
      ),
    saveWorkspaceSetup: (id: string, input: ISetupPreferencesPatch) =>
      requestJson<IWorkspaceSetup>(
        `/api/shell/workspaces/${encodeURIComponent(id)}/setup`,
        { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(input) },
      ),
  };
};

const createHttpWorkspaceAdmin = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    createWorkspace: (input: { name: string }) =>
      requestJson<IWorkspaceSummary>("/api/shell/workspaces", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      }),
    renameWorkspace: (workspaceId: string, input: { name: string }) =>
      requestJson<IWorkspaceSummary>(
        `/api/shell/workspaces/${encodeURIComponent(workspaceId)}`,
        {
          method: "PATCH",
          headers: jsonHeaders,
          body: JSON.stringify(input),
        },
      ),
    setWorkspaceApprovalPolicy: (
      workspaceId: string,
      approvalPolicy: IApprovalPolicy,
    ) =>
      requestJson<IWorkspaceSummary>(
        `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/approval-policy`,
        {
          method: "PATCH",
          headers: jsonHeaders,
          body: JSON.stringify({ approvalPolicy }),
        },
      ),
    setWorkspaceModel: (workspaceId: string, input: IWorkspaceModelInput) =>
      requestJson<IWorkspaceSummary>(
        `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/model`,
        {
          method: "PATCH",
          headers: jsonHeaders,
          body: JSON.stringify(input),
        },
      ),
    deleteWorkspace: async (workspaceId: string) => {
      await requestJson(
        `/api/shell/workspaces/${encodeURIComponent(workspaceId)}`,
        { method: "DELETE" },
      );
    },
  };
};

const createHttpWorkspaceImages = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    uploadWorkspaceImage: async (workspaceId: string, file: File) => {
      const form = new FormData();
      form.append("file", file);
      const response = await fetch(
        `${baseUrl}/api/shell/workspaces/${encodeURIComponent(workspaceId)}/image`,
        { method: "PUT", credentials: "include", body: form },
      );
      return responseJson<IWorkspaceSummary>(response);
    },
    removeWorkspaceImage: (workspaceId: string) =>
      requestJson<IWorkspaceSummary>(
        `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/image`,
        { method: "DELETE" },
      ),
  };
};

const createHttpMemberMutations = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    inviteToThread: (input: IInviteInput) =>
      requestJson<IInviteSummary>(
        `/api/shell/threads/${encodeURIComponent(input.threadId)}/members/invite`,
        { method: "POST", headers: jsonHeaders, body: JSON.stringify(input) },
      ),
    revokeInvite: async (inviteId: string) => {
      await requestJson(`/api/shell/invites/${encodeURIComponent(inviteId)}`, {
        method: "DELETE",
      });
    },
    addThreadMember: (threadId: string, userId: string) =>
      requestJson<{ added: boolean; threadId: string; userId: string }>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/members`,
        {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ userId }),
        },
      ),
    removeThreadMember: (threadId: string, userId: string) =>
      requestJson<IRemoveThreadMemberResult>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/members/${encodeURIComponent(userId)}`,
        { method: "DELETE" },
      ),
  };
};

const createHttpMutations = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    sendMessage: (threadId: string, input: ISendMessageInput) =>
      requestJson<ISendMessageResult>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/messages`,
        { method: "POST", headers: jsonHeaders, body: JSON.stringify(input) },
      ),
    createThread: (input: {
      workspaceId: string;
      projectId?: string | null;
      title: string;
      readOnly?: boolean;
      sandboxIds?: string[];
    }) =>
      requestJson<IThreadSummary>("/api/shell/threads", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      }),
    ...createHttpMemberMutations(baseUrl),
    cancelRun: async (threadId: string, runId: string) => {
      await requestJson(
        `/api/shell/threads/${encodeURIComponent(threadId)}/runs/${encodeURIComponent(runId)}/cancel`,
        { method: "POST" },
      );
    },
  };
};

const workspaceProjectsPath = (workspaceId: string) =>
  `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/projects`;

const createHttpProjectMutations = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    createProject: (workspaceId: string, input: IProjectCreateInput) =>
      requestJson<IProject>(workspaceProjectsPath(workspaceId), {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      }),
    updateProject: (
      workspaceId: string,
      projectId: string,
      input: IProjectUpdateInput,
    ) =>
      requestJson<IProject>(
        `${workspaceProjectsPath(workspaceId)}/${encodeURIComponent(projectId)}`,
        { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(input) },
      ),
    archiveProject: (workspaceId: string, projectId: string) =>
      requestJson<IProject>(
        `${workspaceProjectsPath(workspaceId)}/${encodeURIComponent(projectId)}/archive`,
        { method: "POST" },
      ),
    reorderProjects: (workspaceId: string, input: IProjectReorderInput) =>
      requestJson<IProject[]>(`${workspaceProjectsPath(workspaceId)}/reorder`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      }),
  };
};

const createHttpThreadMutations = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    updateThread: (threadId: string, input: IUpdateThreadInput) =>
      requestJson<IThreadSummary>(
        `/api/shell/threads/${encodeURIComponent(threadId)}`,
        { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(input) },
      ),
    setThreadModel: (threadId: string, input: IThreadModelInput) =>
      requestJson<IThreadSummary>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/model`,
        { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(input) },
      ),
    setThreadMode: (threadId: string, input: IThreadModeInput) =>
      requestJson<IThreadSummary>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/mode`,
        { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(input) },
      ),
    archiveThread: (threadId: string) =>
      requestJson<IThreadSummary>(
        `/api/shell/threads/${encodeURIComponent(threadId)}/archive`,
        { method: "POST" },
      ),
    resolveApproval: async (
      threadId: string,
      approvalId: string,
      decision: "approved" | "denied",
      reason?: string,
    ) => {
      await requestJson(
        `/api/shell/threads/${encodeURIComponent(threadId)}/approvals/${encodeURIComponent(approvalId)}`,
        {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ decision, ...(reason ? { reason } : {}) }),
        },
      );
    },
  };
};

const createHttpSandboxMutations = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    createSandbox: (workspaceId: string, name: string) =>
      requestJson<ISandboxSummary>(
        `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/sandboxes`,
        {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ name }),
        },
      ),
    linkSandboxToThread: async (threadId: string, sandboxId: string) => {
      await requestJson(
        `/api/shell/threads/${encodeURIComponent(threadId)}/sandboxes`,
        {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ sandboxId }),
        },
      );
    },
  };
};

const sandboxPath = (workspaceId: string, sandboxId: string, suffix = "") =>
  `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/sandboxes/${encodeURIComponent(sandboxId)}${suffix}`;

type Requester = ReturnType<typeof makeRequester>;

const createHttpSchedules = (requestJson: Requester) => ({
  listWorkspaceSchedules: (workspaceId: string) =>
    requestJson<IWorkspaceSchedules>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/schedules`,
    ),
  cancelWorkspaceSchedule: async (
    workspaceId: string,
    scheduleId: string,
    threadId: string,
  ) => {
    await requestJson(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/schedules/${encodeURIComponent(scheduleId)}?threadId=${encodeURIComponent(threadId)}`,
      { method: "DELETE" },
    );
  },
  listThreadSchedules: (threadId: string) =>
    requestJson<IScheduleList>(
      `/api/shell/threads/${encodeURIComponent(threadId)}/schedules`,
    ),
  cancelThreadSchedule: async (threadId: string, scheduleId: string) => {
    await requestJson(
      `/api/shell/threads/${encodeURIComponent(threadId)}/schedules/${encodeURIComponent(scheduleId)}`,
      { method: "DELETE" },
    );
  },
});

const createHttpSkills = (requestJson: Requester) => ({
  listWorkspaceSkills: (workspaceId: string) =>
    requestJson<ISkills>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/skills`,
    ),
  createWorkspaceSkill: (workspaceId: string, input: ISkillInput) =>
    requestJson<ISkill>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/skills`,
      {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      },
    ),
  updateWorkspaceSkill: (
    workspaceId: string,
    skillId: string,
    input: ISkillInput,
  ) =>
    requestJson<ISkill>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/skills/${encodeURIComponent(skillId)}`,
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      },
    ),
  archiveWorkspaceSkill: async (workspaceId: string, skillId: string) => {
    await requestJson(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/skills/${encodeURIComponent(skillId)}/archive`,
      { method: "POST" },
    );
  },
});

const createHttpArtifactReads = (requestJson: Requester) => ({
  listWorkspaceArtifacts: (
    workspaceId: string,
    query?: {
      q?: string;
      kind?: string;
      projectId?: string;
      threadId?: string;
    },
  ) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query ?? {})) {
      if (value) params.set(key, value);
    }
    const suffix = params.toString() ? `?${params.toString()}` : "";
    return requestJson<IArtifactList>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/artifacts${suffix}`,
    );
  },
  listThreadArtifacts: (threadId: string) =>
    requestJson<IArtifactList>(
      `/api/shell/threads/${encodeURIComponent(threadId)}/artifacts`,
    ),
  getArtifact: (artifactId: string) =>
    requestJson<IArtifactDetail>(
      `/api/shell/artifacts/${encodeURIComponent(artifactId)}`,
    ),
});

const createHttpArtifactComments = (requestJson: Requester) => ({
  createArtifactComment: (artifactId: string, input: IArtifactCommentInput) =>
    requestJson<IArtifactComment>(
      `/api/shell/artifacts/${encodeURIComponent(artifactId)}/comments`,
      { method: "POST", headers: jsonHeaders, body: JSON.stringify(input) },
    ),
  updateArtifactComment: (
    artifactId: string,
    commentId: string,
    input: IArtifactCommentUpdate,
  ) =>
    requestJson<IArtifactComment>(
      `/api/shell/artifacts/${encodeURIComponent(artifactId)}/comments/${encodeURIComponent(commentId)}`,
      { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(input) },
    ),
  renameArtifact: (artifactId: string, input: IArtifactRenameInput) =>
    requestJson<IArtifactDetail>(
      `/api/shell/artifacts/${encodeURIComponent(artifactId)}`,
      { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(input) },
    ),
  archiveArtifact: async (artifactId: string) => {
    await requestJson(
      `/api/shell/artifacts/${encodeURIComponent(artifactId)}/archive`,
      { method: "POST" },
    );
  },
});

const createHttpProjectStyleGuide = (requestJson: Requester) => ({
  getProjectStyleGuide: (workspaceId: string, projectId: string) =>
    requestJson<IProjectStyleGuideResponse>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/style-guide`,
    ),
  listProjectStyleGuides: (workspaceId: string) =>
    requestJson<IProjectStyleGuideList>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/style-guides`,
    ),
  setProjectStyleGuide: (
    workspaceId: string,
    projectId: string,
    input: IProjectStyleGuideInput,
  ) =>
    requestJson<IProjectStyleGuideResponse>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/style-guide`,
      { method: "PUT", headers: jsonHeaders, body: JSON.stringify(input) },
    ),
  deleteProjectStyleGuide: (workspaceId: string, projectId: string) =>
    requestJson<IProjectStyleGuideResponse>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/projects/${encodeURIComponent(projectId)}/style-guide`,
      { method: "DELETE" },
    ),
});

const createHttpWorkspaceStyleGuide = (requestJson: Requester) => ({
  getWorkspaceStyleGuide: (workspaceId: string) =>
    requestJson<IWorkspaceStyleGuideResponse>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/style-guide`,
    ),
  buildWorkspaceStyleGuideFromUrl: (
    workspaceId: string,
    input: IWorkspaceStyleGuideUrlInput,
  ) =>
    requestJson<IWorkspaceStyleGuideBuildResponse>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/style-guide/from-url`,
      { method: "POST", headers: jsonHeaders, body: JSON.stringify(input) },
    ),
  setWorkspaceStyleGuide: (
    workspaceId: string,
    input: IWorkspaceStyleGuideInput,
  ) =>
    requestJson<IWorkspaceStyleGuideResponse>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/style-guide`,
      { method: "PUT", headers: jsonHeaders, body: JSON.stringify(input) },
    ),
  deleteWorkspaceStyleGuide: (workspaceId: string) =>
    requestJson<IWorkspaceStyleGuideResponse>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/style-guide`,
      { method: "DELETE" },
    ),
  getThreadStyleGuide: (threadId: string) =>
    requestJson<IThreadStyleGuideResponse>(
      `/api/shell/threads/${encodeURIComponent(threadId)}/style-guide`,
    ),
});

const createHttpSites = (requestJson: Requester) => ({
  listWorkspaceSites: (workspaceId: string) =>
    requestJson<ISiteList>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/sites`,
    ),
  listThreadSites: (threadId: string) =>
    requestJson<ISiteList>(
      `/api/shell/threads/${encodeURIComponent(threadId)}/sites`,
    ),
  createSite: (workspaceId: string, input: ISiteInput) =>
    requestJson<{ site: ISite }>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/sites`,
      { method: "POST", headers: jsonHeaders, body: JSON.stringify(input) },
    ),
  updateSite: (siteId: string, input: ISiteUpdateInput) =>
    requestJson<{ site: ISite }>(
      `/api/shell/sites/${encodeURIComponent(siteId)}`,
      { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(input) },
    ),
  archiveSite: async (siteId: string) => {
    await requestJson(
      `/api/shell/sites/${encodeURIComponent(siteId)}/archive`,
      {
        method: "POST",
      },
    );
  },
});

const createHttpResourceLinks = (requestJson: Requester) => ({
  getResourceDetail: (workspaceId: string, resourceId: string) =>
    requestJson<IResourceDetail>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/resources/${encodeURIComponent(resourceId)}`,
    ),
  updateWorkspaceResource: (
    workspaceId: string,
    resourceId: string,
    input: IUpdateResourceInput,
  ) =>
    requestJson<IResource>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/resources/${encodeURIComponent(resourceId)}`,
      { method: "PATCH", headers: jsonHeaders, body: JSON.stringify(input) },
    ),
  archiveWorkspaceResource: (
    workspaceId: string,
    resourceId: string,
  ): Promise<IResource> =>
    requestJson<IResource>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/resources/${encodeURIComponent(resourceId)}/archive`,
      { method: "POST" },
    ),
  linkThreadResource: async (
    threadId: string,
    resourceId: string,
    access?: Partial<IResourceLinkAccess>,
  ) => {
    await requestJson(
      `/api/shell/threads/${encodeURIComponent(threadId)}/resources`,
      {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ resourceId, ...(access ? { access } : {}) }),
      },
    );
  },
  unlinkThreadResource: async (threadId: string, resourceId: string) => {
    await requestJson(
      `/api/shell/threads/${encodeURIComponent(threadId)}/resources/${encodeURIComponent(resourceId)}`,
      { method: "DELETE" },
    );
  },
});

const auditQueryString = (
  query?: Record<string, string | number | undefined>,
) => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const suffix = params.toString();
  return suffix ? `?${suffix}` : "";
};

const createHttpGoogleConnect = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    getGoogleConnection: (workspaceId: string) =>
      requestJson<IGoogleConnectStatus>(
        `/api/shell/connect/google/status?workspaceId=${encodeURIComponent(workspaceId)}`,
      ),
    disconnectGoogle: (workspaceId: string) =>
      requestJson<IGoogleConnectStatus>(
        "/api/shell/connect/google/disconnect",
        {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ workspaceId }),
        },
      ),
    getMicrosoftConnection: (workspaceId: string) =>
      requestJson<IMicrosoftConnectStatus>(
        `/api/shell/connect/microsoft/status?workspaceId=${encodeURIComponent(workspaceId)}`,
      ),
    disconnectMicrosoft: (workspaceId: string) =>
      requestJson<IMicrosoftConnectStatus>(
        "/api/shell/connect/microsoft/disconnect",
        {
          method: "POST",
          headers: jsonHeaders,
          body: JSON.stringify({ workspaceId }),
        },
      ),
  };
};

const createHttpTeam = (requestJson: Requester) => ({
  getWorkspaceTeam: (workspaceId: string) =>
    requestJson<IWorkspaceTeam>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/team`,
    ),
  listWorkspaceAudit: (
    workspaceId: string,
    query?: {
      limit?: number;
      before?: string;
      kind?: string;
      actor?: string;
      threadId?: string;
    },
  ) =>
    requestJson<IAuditList>(
      `/api/shell/workspaces/${encodeURIComponent(workspaceId)}/audit${auditQueryString(query)}`,
    ),
});

const createHttpShellTabs = (requestJson: Requester) => ({
  listShellTabs: async (workspaceId: string, sandboxId: string) => {
    const result = await requestJson<{ tabs: IShellTab[] }>(
      sandboxPath(workspaceId, sandboxId, "/shell/tabs"),
    );
    return result.tabs;
  },
  createShellTab: async (workspaceId: string, sandboxId: string) => {
    const result = await requestJson<{ tab: IShellTab }>(
      sandboxPath(workspaceId, sandboxId, "/shell/tabs"),
      { method: "POST" },
    );
    return result.tab;
  },
  closeShellTab: async (
    workspaceId: string,
    sandboxId: string,
    tabId: string,
  ) => {
    await requestJson(
      sandboxPath(
        workspaceId,
        sandboxId,
        `/shell/tabs/${encodeURIComponent(tabId)}`,
      ),
      { method: "DELETE" },
    );
  },
});

const createHttpWorkspaceRuntime = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    ...createHttpSchedules(requestJson),
    ...createHttpSkills(requestJson),
    ...createHttpArtifactReads(requestJson),
    ...createHttpArtifactComments(requestJson),
    ...createHttpProjectStyleGuide(requestJson),
    ...createHttpWorkspaceStyleGuide(requestJson),
    ...createHttpSites(requestJson),
    ...createHttpResourceLinks(requestJson),
    ...createHttpTeam(requestJson),
    ...createHttpSandboxRuntime(requestJson),
    ...createHttpShellTabs(requestJson),
  };
};

const createHttpSandboxRuntime = (requestJson: Requester) => ({
  getWorkspaceFiles: (workspaceId: string, sandboxId: string) =>
    requestJson<IWorkspaceFiles>(sandboxPath(workspaceId, sandboxId, "/files")),
  readWorkspaceFile: (workspaceId: string, sandboxId: string, path: string) =>
    requestJson<IWorkspaceFileContent>(
      `${sandboxPath(workspaceId, sandboxId, "/file")}?path=${encodeURIComponent(path)}`,
    ),
  getWorkspaceRuntime: (workspaceId: string, sandboxId: string) =>
    requestJson<IWorkspaceRuntime>(
      sandboxPath(workspaceId, sandboxId, "/runtime"),
    ),
  ensureWorkspaceDesktop: (
    workspaceId: string,
    sandboxId: string,
    retry = false,
  ) =>
    requestJson<IWorkspaceDesktopState>(
      sandboxPath(workspaceId, sandboxId, "/desktop"),
      {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ retry }),
      },
    ),
  createWorkspaceDesktopSession: (workspaceId: string, sandboxId: string) =>
    requestJson<IWorkspaceDesktopSession>(
      sandboxPath(workspaceId, sandboxId, "/desktop/session"),
      { method: "POST" },
    ),
  renameSandbox: (workspaceId: string, sandboxId: string, name: string) =>
    requestJson<import("@uikit/shell-api/contracts").ISandboxSummary>(
      sandboxPath(workspaceId, sandboxId),
      {
        method: "PATCH",
        headers: jsonHeaders,
        body: JSON.stringify({ name }),
      },
    ),
  deleteSandbox: async (workspaceId: string, sandboxId: string) => {
    await requestJson(sandboxPath(workspaceId, sandboxId), {
      method: "DELETE",
    });
  },
});

const createHttpFiles = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    uploadFile: async (threadId: string, file: File, text?: string) => {
      const form = new FormData();
      form.append("file", file);
      if (text?.trim()) form.append("text", text.trim());
      const response = await fetch(
        `${baseUrl}/api/shell/threads/${encodeURIComponent(threadId)}/files`,
        { method: "POST", credentials: "include", body: form },
      );
      return responseJson<IUploadFileResult>(response);
    },
    openFileArtifact: (fileId: string) =>
      requestJson<IFileArtifactResult>(
        `/api/shell/files/${encodeURIComponent(fileId)}/artifact`,
        { method: "POST" },
      ),
  };
};

const createHttpPush = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    getPushConfig: () => requestJson<IPushConfig>("/api/shell/push/config"),
    subscribePush: (input: IPushSubscribeInput) =>
      requestJson<IPushSubscribeResult>("/api/shell/push/subscribe", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      }),
    unsubscribePush: async (endpoint: string) => {
      await requestJson("/api/shell/push/unsubscribe", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ endpoint }),
      });
    },
    testPush: (workspaceId?: string) =>
      requestJson<IPushTestResult>("/api/shell/push/test", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(workspaceId ? { workspaceId } : {}),
      }),
  };
};

const createHttpSpeech = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    getSpeechConfig: () =>
      requestJson<ISpeechConfig>("/api/shell/speech/config"),
    transcribeSpeech: async (audio: Blob, language: ISpeechLanguage) => {
      const form = new FormData();
      form.append("audio", audio, "dictation.webm");
      form.append("language", language);
      const response = await fetch(`${baseUrl}/api/shell/speech/transcribe`, {
        method: "POST",
        credentials: "include",
        body: form,
      });
      return responseJson<ISpeechTranscription>(response);
    },
  };
};

const createHttpMcpTokens = (baseUrl: string) => {
  const requestJson = makeRequester(baseUrl);
  return {
    listMcpTokens: () => requestJson<IMcpToken[]>("/api/shell/mcp-tokens"),
    createMcpToken: (input: { name?: string } = {}) =>
      requestJson<IMcpTokenCreated>("/api/shell/mcp-tokens", {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify(input),
      }),
    revokeMcpToken: (tokenId: string) =>
      requestJson<IMcpTokenRevoked>(
        `/api/shell/mcp-tokens/${encodeURIComponent(tokenId)}`,
        { method: "DELETE" },
      ),
  };
};

const subscribeWorkspace = (
  workspaceId: string,
  onEvent: (event: IWorkspaceEvent) => void,
) =>
  reconnectable(
    wsUrl(`/api/shell/workspaces/${encodeURIComponent(workspaceId)}/ws`),
    value => {
      const parsed = zWorkspaceEvent.safeParse(value);
      return parsed.success ? parsed.data : null;
    },
    onEvent,
    () => Date.now(),
  );

const subscribeAccount = (onEvent: (event: IAccountEvent) => void) =>
  reconnectable(
    wsUrl("/api/shell/account/ws"),
    value => {
      const parsed = zAccountEvent.safeParse(value);
      return parsed.success ? parsed.data : null;
    },
    onEvent,
    () => Date.now(),
  );

const subscribeThread = (
  threadId: string,
  after: number,
  onEvent: (event: IThreadEvent) => void,
) => {
  let lastSeq = after;
  return reconnectable(
    wsUrl(`/api/shell/threads/${encodeURIComponent(threadId)}/ws`),
    value => {
      const parsed = zThreadEvent.safeParse(value);
      return parsed.success ? parsed.data : null;
    },
    event => {
      lastSeq = Math.max(lastSeq, event.seq);
      onEvent(event);
    },
    () => lastSeq,
  );
};

export const createHttpTransport = (baseUrl = ""): IShellTransport => ({
  ...createHttpAuth(baseUrl),
  ...createHttpSession(baseUrl),
  ...createHttpOnboarding(baseUrl),
  ...createHttpSetup(baseUrl),
  ...createHttpWorkspaceAdmin(baseUrl),
  ...createHttpWorkspaceImages(baseUrl),
  ...createHttpMutations(baseUrl),
  ...createHttpProjectMutations(baseUrl),
  ...createHttpThreadMutations(baseUrl),
  ...createHttpSandboxMutations(baseUrl),
  ...createHttpFiles(baseUrl),
  ...createHttpWorkspaceRuntime(baseUrl),
  ...createHttpPush(baseUrl),
  ...createHttpSpeech(baseUrl),
  ...createHttpMcpTokens(baseUrl),
  ...createBoardTransport(baseUrl),
  ...createHttpGoogleConnect(baseUrl),
  subscribeWorkspace,
  subscribeAccount,
  subscribeThread,
});
