export type SubmissionLock = {
  active: boolean;
};

export function tryAcquireSubmissionLock(lock: SubmissionLock): boolean {
  if (lock.active) {
    return false;
  }
  lock.active = true;
  return true;
}

export function releaseSubmissionLock(lock: SubmissionLock): void {
  lock.active = false;
}
