import { Router } from 'express';
import { computeJourneyStepChanges } from './journeyStepChanges.js';
import { requiredServicePolicy } from './requiredServicePolicy.js';

/**
 * @typedef {object} JourneyStore
 * @property {(journeyId: string) => Promise<import('./journeyTypes.js').Journey | null>} getJourneyById
 * @property {(journeyId: string) => Promise<import('./journeyTypes.js').Journey | null>} getLatestPublishedJourneyForJourney
 */

/**
 * Registers `GET /journey/:journeyId/journeyStepChanges`.
 * Compares the journey from the path with the latest published journey for
 * that lineage and returns JourneyStepItem-level change flags per step.
 *
 * @param {JourneyStore} store
 */
export function createJourneyRouter(store) {
  const router = Router();

  router.get(
    '/journey/:journeyId/journeyStepChanges',
    requiredServicePolicy,
    async (req, res) => {
      const { journeyId } = req.params;

      const requestedJourney = await store.getJourneyById(journeyId);
      if (!requestedJourney) {
        res.status(404).json({ error: 'Journey not found' });
        return;
      }

      const latestPublishedJourney = await store.getLatestPublishedJourneyForJourney(
        journeyId
      );

      const steps = computeJourneyStepChanges({
        requestedJourney,
        latestPublishedJourney,
      });

      res.status(200).json({
        journeyId: requestedJourney.id,
        latestPublishedJourneyId: latestPublishedJourney?.id ?? null,
        steps,
      });
    }
  );

  return router;
}
