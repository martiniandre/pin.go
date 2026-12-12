import type {
  AccountProfileResponse,
  ContainerPresetsResponse,
  GoalResponse,
  PetResponse,
} from '@/shared/api/types';

import { offlineStorage } from './offlineStorage';

export const SESSION_CACHE_KEYS = {
  user: 'pingo.cache.user',
  pet: 'pingo.cache.pet',
  containers: 'pingo.cache.containers',
  goal: 'pingo.cache.goal',
} as const;

function readJson<T>(key: string): T | null {
  try {
    const raw = offlineStorage.getString(key);
    if (!raw) {
      return null;
    }
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    offlineStorage.set(key, JSON.stringify(value));
  } catch {
    // Ignore storage write errors; app continues normally using in-memory state.
  }
}

export function getCachedUser(): AccountProfileResponse | null {
  return readJson<AccountProfileResponse>(SESSION_CACHE_KEYS.user);
}

export function setCachedUser(user: AccountProfileResponse): void {
  writeJson(SESSION_CACHE_KEYS.user, user);
}

export function getCachedPet(): PetResponse | null {
  return readJson<PetResponse>(SESSION_CACHE_KEYS.pet);
}

export function setCachedPet(pet: PetResponse): void {
  writeJson(SESSION_CACHE_KEYS.pet, pet);
}

export function getCachedContainers(): ContainerPresetsResponse | null {
  return readJson<ContainerPresetsResponse>(SESSION_CACHE_KEYS.containers);
}

export function setCachedContainers(containers: ContainerPresetsResponse): void {
  writeJson(SESSION_CACHE_KEYS.containers, containers);
}

export function getCachedGoal(): GoalResponse | null {
  return readJson<GoalResponse>(SESSION_CACHE_KEYS.goal);
}

export function setCachedGoal(goal: GoalResponse): void {
  writeJson(SESSION_CACHE_KEYS.goal, goal);
}

/**
 * Removes all cached user/pet/goal/container snapshots on sign-out or account deletion
 * so no data can ever leak between accounts.
 */
export function clearSessionCache(): void {
  offlineStorage.remove(SESSION_CACHE_KEYS.user);
  offlineStorage.remove(SESSION_CACHE_KEYS.pet);
  offlineStorage.remove(SESSION_CACHE_KEYS.containers);
  offlineStorage.remove(SESSION_CACHE_KEYS.goal);
}
