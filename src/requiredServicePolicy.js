/**
 * Express middleware: only allows requests that present the configured
 * internal service credential (required service policy for internal APIs).
 *
 * Header: `x-service-key` must equal `process.env.JOURNEY_INTERNAL_SERVICE_KEY`
 * when that env var is set. If unset, denies all requests (fail closed).
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} next
 */
export function requiredServicePolicy(req, res, next) {
  const expected = process.env.JOURNEY_INTERNAL_SERVICE_KEY;
  if (!expected) {
    res.status(503).json({
      error: 'Service policy misconfigured: JOURNEY_INTERNAL_SERVICE_KEY is not set',
    });
    return;
  }

  const provided = req.get('x-service-key');
  if (provided !== expected) {
    res.status(403).json({ error: 'Forbidden: invalid or missing service credential' });
    return;
  }

  next();
}
