import type { Job, JobSpec } from "./types";

export interface JobsState {
  jobs: Job[];
  online: boolean;
}

export type JobsAction =
  | { type: "enqueue"; id: string; spec: JobSpec; at: number }
  | { type: "start"; id: string; at: number }
  | { type: "upload"; id: string; records: number; size: number; filename: string }
  | { type: "progress"; id: string; progress: number }
  | { type: "complete"; id: string; at: number }
  | { type: "fail"; id: string; error: string; at: number }
  | { type: "retry"; id: string }
  | { type: "online"; online: boolean }
  | { type: "dismiss"; id: string }
  | { type: "clearFinished" };

export const MAX_TRACKED_JOBS = 30;

export const isActive = (j: Job) => j.status === "queued" || j.status === "preparing" || j.status === "uploading";
export const isRunning = (j: Job) => j.status === "preparing" || j.status === "uploading";

function patch(state: JobsState, id: string, allowed: Job["status"][], fn: (j: Job) => Partial<Job>): JobsState {
  let changed = false;
  const jobs = state.jobs.map((j) => {
    if (j.id !== id || !allowed.includes(j.status)) return j;
    changed = true;
    return { ...j, ...fn(j) };
  });
  return changed ? { ...state, jobs } : state;
}

/**
 * Job lifecycle: queued → preparing → uploading (progress) → completed | failed.
 * Failed jobs can be retried (back to queued). Going offline returns running jobs
 * to the queue, where they wait until the connection is back.
 */
export function jobsReducer(state: JobsState, action: JobsAction): JobsState {
  switch (action.type) {
    case "enqueue": {
      const job: Job = { ...action.spec, id: action.id, status: "queued", progress: 0, attempts: 0, createdAt: action.at };
      // Keep every active job; trim the oldest finished ones.
      const jobs = [job, ...state.jobs];
      const finished = jobs.filter((j) => !isActive(j));
      const excess = jobs.length - MAX_TRACKED_JOBS;
      const drop = new Set(excess > 0 ? finished.slice(-excess).map((j) => j.id) : []);
      return { ...state, jobs: jobs.filter((j) => !drop.has(j.id)) };
    }
    case "start":
      if (!state.online) return state;
      return patch(state, action.id, ["queued"], (j) => ({ status: "preparing", startedAt: action.at, attempts: j.attempts + 1, error: undefined, progress: 0 }));
    case "upload":
      return patch(state, action.id, ["preparing"], () => ({ status: "uploading", records: action.records, size: action.size, filename: action.filename, progress: 0 }));
    case "progress":
      return patch(state, action.id, ["uploading"], (j) => ({ progress: Math.max(j.progress, Math.min(100, Math.round(action.progress))) }));
    case "complete":
      return patch(state, action.id, ["uploading"], () => ({ status: "completed", progress: 100, finishedAt: action.at }));
    case "fail":
      return patch(state, action.id, ["preparing", "uploading"], () => ({ status: "failed", error: action.error, finishedAt: action.at }));
    case "retry":
      return patch(state, action.id, ["failed"], () => ({ status: "queued", progress: 0, error: undefined, finishedAt: undefined }));
    case "online": {
      if (action.online === state.online) return state;
      if (action.online) return { ...state, online: true };
      return {
        online: false,
        jobs: state.jobs.map((j) => (isRunning(j) ? { ...j, status: "queued", progress: 0 } : j)),
      };
    }
    case "dismiss":
      return { ...state, jobs: state.jobs.filter((j) => j.id !== action.id || isActive(j)) };
    case "clearFinished":
      return { ...state, jobs: state.jobs.filter(isActive) };
  }
}

export function jobStatusLabel(j: Job, online: boolean): string {
  switch (j.status) {
    case "queued":
      return online ? "Queued" : "Waiting for connection";
    case "preparing":
      return "Preparing…";
    case "uploading":
      return `Uploading ${j.progress}%`;
    case "completed":
      return j.destination === "email" ? "Delivered (simulated)" : j.destination === "download" ? "Downloaded" : "Completed";
    case "failed":
      return "Failed";
  }
}
