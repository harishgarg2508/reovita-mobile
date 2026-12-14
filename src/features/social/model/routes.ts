import type { Href } from 'expo-router';

// The Move home: where Journeys, Pods and Quests return to.
export const MOVE_HOME = '/move' as Href;

// Journeys and Pods are Move screens. Their back buttons go to their own list.
export const moveRoute = (path: '/move/journeys' | '/move/pods'): Href => path as Href;

export function socialPodHref(id: string): Href {
  return { pathname: '/(app)/move/pods/[id]', params: { id } } as Href;
}

export function socialJourneyHref(id: string): Href {
  return { pathname: '/(app)/move/journeys/[id]', params: { id } } as Href;
}
