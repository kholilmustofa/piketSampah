export interface Member {
  id: string;
  name: string;
}

export type LogAction = 'done' | 'skipped';

export interface QueueLog {
  id: string;
  member_name: string;
  actor_name: string | null;
  action: LogAction;
  photo_url: string | null;
  created_at: string;
}

export interface UndoSnapshot {
  previousMembers: Member[];
  logId: string;
  message: string;
}
