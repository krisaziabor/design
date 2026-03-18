'use client';

import { Agentation } from 'agentation';

/**
 * Renders Agentation only in development (per https://www.agentation.com/install).
 * Excluded from production builds.
 */
export default function AgentationDev() {
  if (process.env.NODE_ENV !== 'development') {
    return null;
  }
  return <Agentation />;
}
